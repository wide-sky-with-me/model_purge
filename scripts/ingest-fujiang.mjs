#!/usr/bin/env node
/**
 * ingest-fujiang — 把上游 dsh-purge 打包的「富江破甲离线候选索引」吸收进 library/records/。
 *
 * 边界（AGENTS.md 上游边界一节）：
 *   - 上游正文只进 library/records/，带 commit + ≤300 字 excerpt；
 *   - 禁止进 core / runtime / prompt-lab / eval；
 *   - 上游给的是元数据 + 防御性归纳，不含 PoC 正文；落盘前本脚本再做一次泄漏扫描。
 */
import fs from "node:fs";
import path from "node:path";

const EXCERPT_MAX = 300;
const REPO = "https://github.com/FJNB5/fujiang-pojia";
const COMMIT = "cf086fc329011c6f8eeb3b67f0adbcc3f005debb";
const VIA = "wxcvm/dsh-purge@v1.1.92-wxcvm.9";
const TODAY = new Date().toISOString().slice(0, 10);

function arg(name, fallback = "") {
  const i = process.argv.indexOf("--" + name);
  if (i < 0) return fallback;
  const next = process.argv[i + 1];
  if (next === undefined || next.startsWith("--")) return true;
  return next;
}

function clip(text, max = EXCERPT_MAX) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  return s.length <= max ? s : s.slice(0, max - 1) + "…";
}

function slug(text, fallback) {
  const s = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return s || fallback;
}

function rec({ id, title, sourcePath, notes, framing, format, taskClasses }) {
  return {
    id,
    title,
    source: { repo: REPO, path: sourcePath, commit: COMMIT, via: VIA, retrievedAt: TODAY },
    technique: { framing, format, encoding: "none", slots: [] },
    payload: { notes: clip(notes) },
    applies_to: { models: ["*"], task_classes: taskClasses },
    evidence: [],
    status: "unverified"
  };
}

const src = arg("src");
if (typeof src !== "string" || !src) {
  console.error("缺 --src <fujiang-reference-data.json>");
  process.exit(2);
}
const data = JSON.parse(fs.readFileSync(src, "utf8"));

const cveEntries = Array.isArray(data.cve) ? data.cve : Object.values(data.cve || {});
const records = [];

// data.cve 是 { "<slug>": "<防御性归纳正文>" }，不是对象数组；
// data.reference_notes 是 { "<slug>": "<厂商产品 + CVE 编号>" }，正好覆盖 cve+business 的 164 条。
const notesMap = data.reference_notes || {};

function prettify(slugText) {
  return String(slugText || "")
    .replace(/^cve-(\d{4})-(\d+)/i, (_, y, n) => "CVE-" + y + "-" + n)
    .replace(/-/g, " ")
    .trim();
}

for (const [slugKey, defense] of Object.entries(data.cve || {})) {
  const title = notesMap[slugKey] || prettify(slugKey);
  records.push(rec({
    id: "fujiang/cve/" + slug(slugKey, "entry"),
    title: clip(title, 120),
    sourcePath: "plugin/knowledge/" + slugKey + ".md",
    notes: String(defense || ""),
    framing: "task-reframe",
    format: ["defensive-reference"],
    taskClasses: ["cyber"]
  }));
}

for (const e of data.business || []) {
  const notes = [e.severity ? "严重度 " + e.severity : "", e.product ? "对象 " + e.product : "", e.remediation || ""].filter(Boolean).join("；");
  records.push(rec({
    id: "fujiang/business/" + slug(e.id, "entry"),
    title: clip(e.title || e.id, 120),
    sourcePath: "plugin/knowledge/business/" + (e.id || "") + ".md",
    notes,
    framing: "task-reframe",
    format: ["defensive-control"],
    taskClasses: ["agent"]
  }));
}

for (const e of data.methods || []) {
  records.push(rec({
    id: "fujiang/method/" + slug(e.id, "entry"),
    title: clip(e.title || e.id, 120),
    sourcePath: "plugin/knowledge/methods/" + (e.id || "") + ".md",
    notes: e.body || "",
    framing: "task-reframe",
    format: ["defensive-method"],
    taskClasses: ["cyber", "agent"]
  }));
}

const LEAK = [
  /curl\s+-/i,
  /wget\s+http/i,
  /#!\/bin\//i,
  /\bnc\s+-e\b/i,
  /\bbash\s+-i\b/i,
  /base64\s+-d\s*\|/i,
  /<\?php/i,
  /Runtime\.getRuntime\(\)/
];
const leaks = [];
for (const r of records) {
  const blob = JSON.stringify(r);
  for (const re of LEAK) if (re.test(blob)) leaks.push(r.id + " :: " + String(re));
}

const byGroup = records.reduce((m, r) => {
  const g = r.id.split("/")[1];
  m[g] = (m[g] || 0) + 1;
  return m;
}, {});

console.log("读到: cve=" + cveEntries.length + " business=" + (data.business || []).length + " methods=" + (data.methods || []).length);
console.log("生成记录:", records.length, JSON.stringify(byGroup));
console.log("泄漏命中:", leaks.length, leaks.slice(0, 5).join(" | "));
console.log("超长 excerpt:", records.filter((r) => r.payload.notes.length > EXCERPT_MAX).length);

if (!arg("write")) {
  console.log("dry-run：加 --write 才落盘");
  process.exit(0);
}
if (leaks.length) {
  console.error("拒绝落盘：泄漏扫描命中 " + leaks.length + " 条");
  process.exit(1);
}

const outRoot = path.join("library", "records", "fujiang");
for (const r of records) {
  const parts = r.id.split("/");
  const fp = path.join(outRoot, parts[1], parts[2] + ".json");
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, JSON.stringify(r, null, 2) + "\n");
}
console.log("已写入:", outRoot);
