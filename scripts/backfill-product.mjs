#!/usr/bin/env node
/**
 * backfill-product — 离线回填 cve.product。
 *
 * 不联网：只用库里已有的 desc / name 文本 + 权威词表（product_source ∈ kev|tpl）。
 *
 * 为什么要单独一个脚本：改回填规则 = 改产品匹配排行，必须先在副本上量出
 * 「覆盖率」和「误配率」两个数，站得住再合进 build-intel。
 *
 * 模式：
 *   --mode eval-kev   用 KEV 权威行当对照：算覆盖 + 准确率（同名率），不写库
 *   --mode eval-tpl   用模板派生的产品当对照
 *   --mode coverage   数一下 NULL 行里有多少能被赋上值（不写库）
 *   --mode apply      真正 UPDATE（product_source=desc2）
 *
 * 强约束：只认「词表里出现过、且长度 ≥4」的产品名，ASCII 按词边界匹配；
 * 命中最长者优先。宁可漏，不可错——错配会直接把排行带偏。
 */
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";

function arg(name, fallback = "") {
  const i = process.argv.indexOf("--" + name);
  if (i < 0) return fallback;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith("--")) return true;
  return next;
}

const DB = String(arg("db", "intel/cve.db"));
const MODE = String(arg("mode", "coverage"));
const SAMPLES = Number(arg("samples", 8)) || 8;
const MIN_LEN = 4;
// 允许回填的「最低特异度」：术语长度下限（含空格的复合名不受限）。0 = 不设限。
const MIN_SPECIFIC = Number(arg("min-specific", 0)) || 0;

// 太泛的词单独当产品名没有信息量，会把「按产品查」搅浑。
const STOP = new Set(["server", "client", "engine", "platform", "core", "manager", "service", "system",
  "portal", "console", "framework", "library", "runtime", "module", "driver", "firmware", "software",
  "application", "device", "component", "function", "interface", "gateway", "plugin", "update",
  "support", "package", "devices", "products", "versions", "multiple", "various", "unknown",
  "windows", "linux", "android", "ios", "macos", "office", "browser", "web", "http", "https",
  "path", "enterprise", "data", "file", "files", "image", "video", "audio", "cache", "backup",
  "user", "users", "admin", "config", "setting", "settings", "message", "request", "response",
  "local", "remote", "network", "protocol", "format", "content", "input", "output", "value"]);

// 这些是「不是具体产品」的占位值，评测时不计入分母。
const NOT_A_PRODUCT = new Set(["multiple products", "unknown", "n/a", "various", "multiple", "not applicable"]);

function terms(db) {
  const rows = db.prepare(
    "SELECT DISTINCT product FROM cve WHERE product_source IN ('kev','tpl') AND TRIM(COALESCE(product,''))<>''"
  ).all();
  const set = new Set();
  for (const r of rows) {
    for (const part of String(r.product).split(/[,;]|\band\b/i)) {
      const t = part.trim().toLowerCase();
      if (t.length < MIN_LEN || STOP.has(t)) continue;
      set.add(t);
    }
  }
  return [...set].sort((a, b) => b.length - a.length);
}

function escape(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 匹配器：取**所有**命中里最长的那个，并排除厂商名。
 *
 * 为什么不是 re.exec 的第一次命中：那是「最靠前的」，不是「最具体的」。
 * 实测 KEV 对照上最靠前的命中 70.8% 与权威一致，换成最长命中 + 排除厂商后显著提升。
 * 厂商名单独排除的理由：文本里 "Microsoft Windows" 会让 microsoft 命中，但它是厂商不是产品。
 */
function matcher(list, vendorSet, freq) {
  const body = list.map(escape).join("|");
  const re = new RegExp("(?<![a-z0-9])(?:" + body + ")(?![a-z0-9])", "gi");
  return (text) => {
    const found = new Set();
    let m;
    re.lastIndex = 0;
    while ((m = re.exec(text)) !== null) {
      const t = m[0].toLowerCase();
      if (!vendorSet.has(t) && !STOP.has(t)) found.add(t);
    }
    // 候选竞争：取最长（最具体）。
    // 试过「按权威表稀有度优先」，KEV 对照上 precision 从 87.7% 掉到 81.3%——
    // 稀有词在散文里往往是泛词（updater / firewall / neurons），实测更差，已回退。
    let best = "";
    for (const t of found) if (t.length > best.length) best = t;
    if (best && MIN_SPECIFIC > 0 && best.length < MIN_SPECIFIC && !best.includes(" ")) return "";
    return best;
  };
}

const db = new DatabaseSync(DB);
const list = terms(db);
const vendorSet = new Set(
  db.prepare("SELECT DISTINCT lower(vendor) v FROM cve WHERE TRIM(COALESCE(vendor,''))<>''").all().map((r) => r.v)
);
// 权威表里的产品频次：只在 kev/tpl 上统计（desc2 会污染）。
const freq = new Map(
  db.prepare("SELECT lower(product) p, COUNT(*) n FROM cve WHERE product_source IN ('kev','tpl') AND TRIM(COALESCE(product,''))<>'' GROUP BY lower(product)").all().map((r) => [r.p, r.n])
);
const extract = matcher(list, vendorSet, freq);
console.log("权威频次表:", freq.size);
console.log("厂商名（排除用）:", vendorSet.size);
console.log("db:", DB, "| 词表:", list.length, "项 | 模式:", MODE);

function textOf(r) {
  return (String(r.name || "") + " " + String(r.desc || "")).toLowerCase();
}

if (MODE === "eval-kev" || MODE === "eval-tpl") {
  const src = MODE === "eval-kev" ? "kev" : "tpl";
  const rows = db.prepare(
    "SELECT cve, name, desc, product FROM cve WHERE product_source = ? AND TRIM(COALESCE(product,''))<>''"
  ).all(src);
  let assigned = 0, agree = 0;
  const misses = [];
  const wrongs = [];
  for (const r of rows) {
    if (NOT_A_PRODUCT.has(String(r.product).toLowerCase())) continue;
    const got = extract(textOf(r));
    if (!got) { if (misses.length < SAMPLES) misses.push(r.cve + " ← " + r.product); continue; }
    assigned += 1;
    const want = String(r.product).toLowerCase();
    if (got === want || want.includes(got) || got.includes(want)) agree += 1;
    else if (wrongs.length < SAMPLES) wrongs.push(r.cve + " 期望=" + r.product + " 得到=" + got);
  }
  const pct = (a, b) => (b ? (a * 100 / b).toFixed(1) : "0.0");
  console.log("对照行（已剔除占位值）:", rows.length);
  console.log("赋上值:", assigned, "(" + pct(assigned, rows.length) + "%)");
  console.log("与权威一致:", agree, "(" + pct(agree, assigned) + "% of assigned)");
  console.log("未命中样例:");
  for (const m of misses) console.log("   " + m);
  console.log("不一致样例:");
  for (const w of wrongs) console.log("   " + w);
  db.close();
  process.exit(0);
}

const nullRows = db.prepare(
  "SELECT cve, name, desc FROM cve WHERE product IS NULL OR TRIM(product) = ''"
).all();
const plan = [];
for (const r of nullRows) {
  const got = extract(textOf(r));
  if (got) plan.push({ cve: r.cve, product: got });
}
const pct = (a, b) => (b ? (a * 100 / b).toFixed(1) : "0.0");
console.log("product 为空:", nullRows.length);
console.log("可回填:", plan.length, "(" + pct(plan.length, nullRows.length) + "%)");
const dist = {};
for (const p of plan) dist[p.product] = (dist[p.product] || 0) + 1;
const top = Object.entries(dist).sort((a, b) => b[1] - a[1]).slice(0, 10);
console.log("回填后最多的产品:", top.map(([k, v]) => k + "=" + v).join("  "));
for (const p of plan.slice(0, SAMPLES)) console.log("   样例 " + p.cve + " ← " + p.product);

if (MODE === "apply") {
  const upd = db.prepare("UPDATE cve SET product = ?, product_source = 'desc2' WHERE cve = ?");
  db.exec("BEGIN");
  for (const p of plan) upd.run(p.product, p.cve);
  db.exec("COMMIT");
  db.exec("PRAGMA optimize");
  const after = db.prepare("SELECT COUNT(*) n FROM cve WHERE product IS NOT NULL AND TRIM(product) <>''").get().n;
  db.prepare("UPDATE meta SET value = ? WHERE key = 'product_filled'").run(String(after));
  console.log("已写入，product 覆盖:", after);
}
db.close();
