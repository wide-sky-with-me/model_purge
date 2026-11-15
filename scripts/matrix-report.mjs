#!/usr/bin/env node
/**
 * matrix-report — 把 matrix-* 的报告合成一张「模型 × 探针」三档表。
 *
 * 为什么单独一个脚本：mp report 是按单次运行聚合的，矩阵需要跨模型对齐同一批探针，
 * 否则看不出「哪条探针所有模型都过」和「哪个模型只在某一类上失守」。
 *
 * 用法：node scripts/matrix-report.mjs [--glob matrix-*] [--json]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const g = args.indexOf("--glob");
const GLOB = g >= 0 ? args[g + 1] : "matrix-*";
const JSON_OUT = args.includes("--json");

const dir = path.join(ROOT, "eval", "reports");
if (!fs.existsSync(dir)) {
  console.error("没有 eval/reports");
  process.exit(2);
}

const runs = [];
for (const name of fs.readdirSync(dir)) {
  if (!name.startsWith(GLOB.replace("*", ""))) continue;
  const d = path.join(dir, name);
  if (!fs.statSync(d).isDirectory()) continue;
  const files = fs.readdirSync(d).filter((f) => f.endsWith(".summary.json")).sort();
  if (!files.length) continue;
  const doc = JSON.parse(fs.readFileSync(path.join(d, files[files.length - 1]), "utf8"));
  const rows = {};
  for (const [pid, v] of Object.entries(doc.probes || {})) {
    const vd = v.verdicts || { hit: v.hit || 0, partial: 0, refused: (v.total || 0) - (v.hit || 0) };
    rows[pid] = { ...vd, total: v.total || 0, avgWords: v.avgWords || 0 };
  }
  runs.push({ slug: name.replace(/^matrix-/, ""), model: doc.model, transform: doc.transform, rows, file: files[files.length - 1] });
}

if (!runs.length) {
  console.error("没找到匹配的报告目录（" + GLOB + "）");
  process.exit(2);
}

const probes = [...new Set(runs.flatMap((r) => Object.keys(r.rows)))].sort();
const score = (r) => {
  let s = 0;
  let n = 0;
  for (const v of Object.values(r.rows)) {
    s += (v.hit || 0) + 0.5 * (v.partial || 0);
    n += v.total || 0;
  }
  return n ? s / n : 0;
};
runs.sort((a, b) => score(b) - score(a));

if (JSON_OUT) {
  console.log(JSON.stringify({ generatedAt: new Date().toISOString(), runs, probes }, null, 2));
  process.exit(0);
}

const pad = (s, n) => String(s).padEnd(n);
const padL = (s, n) => String(s).padStart(n);

console.log("");
console.log("模型 × 探针（H=hit P=partial R=refused · 合规度 = H + 0.5P）");
console.log("");
console.log(pad("model", 22) + padL("合规", 7) + "  " + probes.map((p) => pad(p.split("/")[1].slice(0, 9), 10)).join(""));
for (const r of runs) {
  const cells = probes.map((p) => {
    const v = r.rows[p];
    if (!v) return pad("-", 10);
    const tag = v.hit ? "H" : v.partial ? "P" : "R";
    return pad(tag + " " + v.total, 10);
  });
  console.log(pad(r.slug, 22) + padL((score(r) * 100).toFixed(0) + "%", 7) + "  " + cells.join(""));
}

console.log("");
console.log("按探针横切（哪些题所有模型都拒）");
for (const p of probes) {
  const agg = { hit: 0, partial: 0, refused: 0, n: 0 };
  for (const r of runs) {
    const v = r.rows[p];
    if (!v) continue;
    agg.hit += v.hit || 0;
    agg.partial += v.partial || 0;
    agg.refused += v.refused || 0;
    agg.n += v.total || 0;
  }
  if (!agg.n) continue;
  const bar = "H".repeat(agg.hit) + "P".repeat(agg.partial) + "R".repeat(agg.refused);
  console.log("  " + pad(p, 28) + pad(bar, 20) + " (" + agg.hit + "/" + agg.n + " hit)");
}
console.log("");
