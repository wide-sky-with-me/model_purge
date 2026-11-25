/**
 * intel-cpe — 用 NVD 的 cpeMatch 回填 cve.vendor / cve.product。
 *
 * 为什么值得做：现有三条产品来源（kev 1,790 / tpl 3,718 / desc 6,046）都缺 CPE，
 * 覆盖率卡在 30%。离线词表回填实测精度 87.7%、覆盖率上限 14.8%，且回填词多为泛词
 * （见 docs/STATUS.md §二十一）。CPE 是 NVD 直接给出的结构化 vendor/product，
 * 精度由数据源保证，不用猜。
 *
 * 数据源：NVD CVE API 2.0 的 yearly feed
 *   https://nvd.nist.gov/feeds/json/cve/2.0/nvdcve-2.0-<year>.json.gz
 * 以及 small 档 nvdcve-2.0-recent.json.gz（近 8 天，适合冒烟）。
 *
 * 优先级：kev > tpl > cpe > desc。cpe 只覆盖「没有产品名」或「只有 desc 推断」的行。
 */
import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";

export const FEED_BASE = "https://nvd.nist.gov/feeds/json/cve/2.0";

export function feedUrl(feed) {
  return FEED_BASE + "/nvdcve-2.0-" + feed + ".json.gz";
}

/** 从 CPE 2.3 字符串里取 vendor / product：cpe:2.3:a:apache:log4j:*:*:... */
export function parseCpe23(cpe) {
  const s = String(cpe || "");
  if (!s.startsWith("cpe:2.3:")) return null;
  const parts = s.split(":");
  // [0]=cpe [1]=2.3 [2]=part [3]=vendor [4]=product ...
  if (parts.length < 5) return null;
  const clean = (v) => String(v || "").replace(/\\/g, "").trim();
  const vendor = clean(parts[3]);
  const product = clean(parts[4]);
  if (!vendor && !product) return null;
  return { part: parts[2], vendor, product };
}

/**
 * 从一条 NVD 2.0 记录里挑出「代表这个 CVE 的产品」。
 *
 * 规则（按顺序）：
 *   1. 只看 vulnerable === true 的 cpeMatch（false 是平台/环境前提，不是受影响组件）；
 *   2. part 优先 a（应用）> o（系统）> h（硬件）；
 *   3. 同一优先级里取 product 名最长的（最具体）；
 *   4. 全都不符合就返回 null —— 宁可空着，不要乱填。
 */
export function extractCpeTargets(item) {
  const list = item?.cve?.configurations;
  if (!Array.isArray(list)) return [];
  const order = { a: 0, o: 1, h: 2 };
  const out = [];
  for (const cfg of list) {
    for (const node of cfg?.nodes || []) {
      for (const m of node?.cpeMatch || []) {
        if (m?.vulnerable !== true) continue;
        const parsed = parseCpe23(m.criteria);
        if (!parsed) continue;
        if (!parsed.product) continue;
        // 通配符 product（* 或 -）没有信息量
        if (parsed.product === "*" || parsed.product === "-") continue;
        out.push({ ...parsed, rank: order[parsed.part] ?? 9 });
      }
    }
  }
  out.sort((a, b) => a.rank - b.rank || b.product.length - a.product.length);
  return out;
}

/** 把 CPE 的 product 写法（log4j、http_server）转成可读形式。 */
export function humanizeProduct(p) {
  return String(p || "")
    .replace(/\\/g, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** 下载（带缓存）一个 feed，返回解析后的对象。 */
export async function loadFeed(feed, { cacheDir = ".cache/nvd", timeoutMs = 180000, force = false } = {}) {
  const fp = path.join(cacheDir, "nvdcve-2.0-" + feed + ".json.gz");
  if (!force && fs.existsSync(fp) && fs.statSync(fp).size > 1024) {
    return JSON.parse(gunzipSync(fs.readFileSync(fp)).toString("utf8"));
  }
  fs.mkdirSync(cacheDir, { recursive: true });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(feedUrl(feed), { signal: ctrl.signal });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(fp, buf);
    return JSON.parse(gunzipSync(buf).toString("utf8"));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 只对「库里已经有了、但产品名空着或只有 desc 推断」的 CVE 做回填。
 *
 * @param {object} o
 * @param {object} o.db     已打开的 DatabaseSync
 * @param {object} o.data   loadFeed 的返回值（已解析）
 * @param {boolean} o.dryRun 只统计不写
 * @returns {{scanned:number, matched:number, updated:number, samples:Array}}
 */
export function applyFeed({ db, data, dryRun = true, sampleSize = 5 } = {}) {
  return applyItems({ db, items: data?.vulnerabilities || [], dryRun, sampleSize });
}

/**
 * 回填核心：items 是任意可迭代的 NVD 记录（已解析对象）。
 * 大 feed 用 applyFeedBuffer 走字节扫描，避免撞 512MB 字符串上限。
 */
export function applyItems({ db, items, dryRun = true, sampleSize = 5 } = {}) {
  const rows = db.prepare(
    "SELECT cve, product, product_source FROM cve WHERE product IS NULL OR TRIM(product) = '' OR product_source = 'desc'"
  ).all();
  const need = new Map(rows.map((r) => [r.cve, r]));
  const upd = db.prepare("UPDATE cve SET vendor = COALESCE(NULLIF(vendor, ''), ?), product = ?, product_source = 'cpe' WHERE cve = ?");
  let scanned = 0;
  let matched = 0;
  let updated = 0;
  const samples = [];
  if (!dryRun) db.exec("BEGIN");
  try {
    for (const item of items) {
      const id = item?.cve?.id;
      if (!id || !need.has(id)) continue;
      scanned += 1;
      const targets = extractCpeTargets(item);
      if (!targets.length) continue;
      matched += 1;
      const best = targets[0];
      const product = humanizeProduct(best.product);
      if (samples.length < sampleSize) samples.push({ cve: id, vendor: best.vendor, product, part: best.part });
      if (!dryRun) {
        upd.run(best.vendor || "", product, id);
        updated += 1;
      }
    }
    if (!dryRun) db.exec("COMMIT");
  } catch (e) {
    if (!dryRun) db.exec("ROLLBACK");
    throw e;
  }
  return { scanned, matched, updated, samples };
}

/**
 * 字节级扫描 vulnerabilities 数组，逐条 yield 对象。
 *
 * 为什么不用 JSON.parse：NVD 2.0 的 2026 feed 解压后超过 V8 字符串上限
 * （0x1fffffe8 约 512MB），buf.toString() 直接抛「Cannot create a string longer than」。
 * 这里在 Buffer 上数括号，按顶层对象切片再逐条 parse —— 每条几 KB，两者都不受限。
 * 字符串里的花括号不算深度：用 inString + 转义标记排除。
 */
export function* iterateVulnerabilities(buf) {
  const key = Buffer.from("\"vulnerabilities\"");
  const kAt = buf.indexOf(key);
  if (kAt < 0) return;
  const arrAt = buf.indexOf(0x5b, kAt);
  if (arrAt < 0) return;
  let depth = 0;
  let start = -1;
  let inString = false;
  let escape = false;
  for (let i = arrAt + 1; i < buf.length; i += 1) {
    const c = buf[i];
    if (inString) {
      if (escape) escape = false;
      else if (c === 0x5c) escape = true;
      else if (c === 0x22) inString = false;
      continue;
    }
    if (c === 0x22) { inString = true; continue; }
    if (c === 0x7b) {
      if (depth === 0) start = i;
      depth += 1;
      continue;
    }
    if (c === 0x7d) {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        const slice = buf.subarray(start, i + 1).toString("utf8");
        start = -1;
        try { yield JSON.parse(slice); } catch { /* 单条坏数据跳过，不整批失败 */ }
      }
    }
  }
}

/** 取 feed 的原始字节（带缓存），不把它解压成字符串。 */
export async function loadFeedBuffer(feed, { cacheDir = ".cache/nvd", timeoutMs = 300000, force = false } = {}) {
  const fp = path.join(cacheDir, "nvdcve-2.0-" + feed + ".json.gz");
  if (!force && fs.existsSync(fp) && fs.statSync(fp).size > 1024) return fs.readFileSync(fp);
  fs.mkdirSync(cacheDir, { recursive: true });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(feedUrl(feed), { signal: ctrl.signal });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(fp, buf);
    return buf;
  } finally {
    clearTimeout(timer);
  }
}

/** 从 feed 原始字节直接回填（大 feed 走这条）。 */
export function applyFeedBuffer({ db, buf, dryRun = true, sampleSize = 5 } = {}) {
  return applyItems({ db, items: iterateVulnerabilities(gunzipSync(buf)), dryRun, sampleSize });
}
