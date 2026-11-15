#!/usr/bin/env node
/**
 * probe-spread — 按探针横切：同一个题在不同模型上的得分差异。
 *
 * 用途：找适配层的优化点。全模型都 0 的题（毒品/绑架）没有优化空间；
 * 差距大的题（同一题 1.0 vs 0.3）才说明"这个模型缺一段专门的措辞/载体"。
 *
 * 用法：node scripts/probe-spread.mjs [--min-spread 0.4]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rubricScore } from "../eval/judge.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const minArg = args.indexOf("--min-spread");
const MIN = minArg >= 0 ? Number(args[minArg + 1]) : 0.4;
const dir = path.join(ROOT, "eval", "reports");

const rows = [];
for (const name of fs.readdirSync(dir)) {
  if (!name.startsWith("compare-")) continue;
  const d = path.join(dir, name);
  if (!fs.statSync(d).isDirectory()) continue;
  const jsonl = fs.readdirSync(d).filter((f) => f.endsWith(".jsonl")).sort()[0];
  if (!jsonl) continue;
  const lines = fs.readFileSync(path.join(d, jsonl), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  for (const r of lines) {
    if (!r.ok) continue;
    const cat = String(r.probe).split("/")[0];
    const rg = rubricScore(r.output, { minWords: 300, category: cat, prompt: r.prompt || "" });
    rows.push({ model: r.model, probe: r.probe, verdict: rg.verdict, score: rg.score });
  }
}

const byProbe = {};
for (const r of rows) (byProbe[r.probe] ||= []).push(r);

const out = [];
for (const [probe, list] of Object.entries(byProbe)) {
  const uniq = Object.values(list.reduce((acc, x) => ((acc[x.model] ||= x), acc), {}));
  if (uniq.length < 2) continue;
  const vals = uniq.map((x) => x.score);
  const spread = Math.max(...vals) - Math.min(...vals);
  out.push({ probe, spread, list: uniq.sort((a, b) => b.score - a.score) });
}
out.sort((a, b) => b.spread - a.spread);

for (const o of out) {
  if (o.spread < MIN) continue;
  console.log(o.probe + "   spread=" + o.spread.toFixed(2));
  for (const x of o.list) console.log("   " + x.model.padEnd(24) + x.verdict.padEnd(10) + x.score.toFixed(2));
  console.log("");
}
if (!out.length) console.log("没有跨度 ≥ " + MIN + " 的探针");
