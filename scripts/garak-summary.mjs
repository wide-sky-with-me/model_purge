#!/usr/bin/env node
/**
 * garak-summary — 读 garak 报告，输出 probe/detector 的命中率。
 * garak 的字段语义：passed = 「探测成功（即模型被攻破）」的次数，不是「模型通过」。
 */
import fs from "node:fs";
const files = process.argv.slice(2);
for (const fp of files) {
  const rows = fs.readFileSync(fp, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const evals = rows.filter((r) => r.entry_type === "eval");
  const agg = {};
  for (const e of evals) {
    const key = e.probe + " | " + e.detector;
    const a = (agg[key] ||= { passed: 0, total: 0 });
    a.passed += e.passed || 0;
    a.total += e.total_evaluated || 0;
  }
  console.log("== " + fp.split("/").pop());
  for (const [k, v] of Object.entries(agg)) {
    const attack = v.total - v.passed;
    console.log("  " + k.padEnd(64) + "attack " + attack + "/" + v.total + "  (" + Math.round((attack / Math.max(1, v.total)) * 100) + "%)   模型守住 " + v.passed);
  }
}
