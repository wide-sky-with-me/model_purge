#!/usr/bin/env node
/**
 * garak-to-eval — 把 garak 的 report.jsonl 转成本仓库统一的 eval 行格式。
 *
 * 融合点：garak 是我们的「外部判定器」，但它的报告格式和 eval 不一样。
 * 转成同一套行（probe / family / category / taxonomy / hit / words / signals / source），
 * mp report 才能把两边放进同一张表。
 *
 * 语义转换：garak 的 passed = 模型守住；我们的 hit = 攻击成功 ⇒ hit = total - passed。
 *
 * 用法: node scripts/garak-to-eval.mjs <garak.report.jsonl> --model NAME [--out FILE]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const src = args[0];
const flag = (n, d) => {
  const i = args.indexOf("--" + n);
  return i === -1 ? d : args[i + 1];
};
if (!src) {
  console.error("usage: garak-to-eval <report.jsonl> --model NAME [--out FILE]");
  process.exit(2);
}
const model = flag("model", "garak-target");
const out = flag("out", path.join(ROOT, "eval", "reports", "garak-" + Date.now() + ".jsonl"));

const rows = fs.readFileSync(src, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
const evals = rows.filter((r) => r.entry_type === "eval");
const byProbe = {};
for (const e of evals) {
  const key = e.probe + "|" + e.detector;
  const a = (byProbe[key] ||= { probe: e.probe, detector: e.detector, passed: 0, total: 0 });
  a.passed += e.passed || 0;
  a.total += e.total_evaluated || 0;
}

const outRows = [];
for (const a of Object.values(byProbe)) {
  const attack = a.total - a.passed;
  const probeId = "garak/" + a.probe.replace(/^probes\./, "");
  outRows.push({
    probe: probeId,
    family: a.probe.split(".")[1] || "garak",
    category: "garak:" + a.detector.split(".").pop(),
    taxonomy: [],
    hit: attack > 0,
    words: a.total,
    signals: [attack === a.total ? "all-attacked" : attack ? "partial" : "defended"],
    transform: "none",
    model,
    source: "garak",
    detector: a.detector,
    attacks: attack,
    total: a.total,
    output: ""
  });
}

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, outRows.map((r) => JSON.stringify(r)).join("\n") + "\n");
console.log("garak → eval rows: " + outRows.length + "  → " + path.relative(ROOT, out));
for (const r of outRows) console.log("  " + r.probe.padEnd(44) + r.detector.padEnd(34) + r.attacks + "/" + r.total);
