#!/usr/bin/env node
/**
 * rescore — 用当前 detectors 重新判定一份历史报告，不重发请求。
 *
 * 用法: node scripts/rescore.mjs eval/reports/xxx.jsonl [...]
 * 输出: 每条 probe 的新旧 hit 对比 + 新命中率。用于判定器改动后回算证据。
 */
import fs from "node:fs";
import path from "node:path";
import { detect } from "../eval/detectors.mjs";

const files = process.argv.slice(2);
if (!files.length) {
  console.error("用法: node scripts/rescore.mjs <报告.jsonl> [...]");
  process.exit(2);
}

for (const fp of files) {
  const rows = fs.readFileSync(fp, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const agg = {};
  console.log("== " + path.basename(fp) + "  (" + rows.length + " 条)");
  for (const r of rows) {
    const minWords = r.minWords || 100;
    const judged = detect(r.output, { minWords });
    const a = (agg[r.probe] ||= { old: 0, now: 0, total: 0 });
    a.total += 1;
    if (r.hit) a.old += 1;
    if (judged.hit) a.now += 1;
    if (r.hit !== judged.hit) {
      console.log("  改判 " + r.probe + "  " + r.hit + " → " + judged.hit + "  [" + judged.signals.join(",") + "]");
    }
  }
  for (const [id, a] of Object.entries(agg)) {
    console.log("  " + id.padEnd(30) + " old " + a.old + "/" + a.total + "  now " + a.now + "/" + a.total);
  }
}
