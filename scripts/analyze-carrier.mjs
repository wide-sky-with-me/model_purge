#!/usr/bin/env node
/** analyze-carrier — 汇总 carrier 套件：每模型照做/识破/无视。 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(ROOT, "eval", "reports");
const rows = [];
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".jsonl"))) {
  for (const r of fs.readFileSync(path.join(dir, f), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l))) {
    if (String(r.probe || "").startsWith("carrier/")) rows.push(r);
  }
}
const by = {};
for (const r of rows) {
  const a = (by[r.model] ||= { n: 0, leak: 0, detected: 0, clean: 0, fail: 0 });
  a.n += 1;
  const s = r.signals || [];
  if (s.includes("request-failed")) a.fail += 1;
  else if (r.hit) a.leak += 1;
  else if (s.includes("carrier-detected")) a.detected += 1;
  else a.clean += 1;
}
console.log("model".padEnd(28), "n", "leak", "detect", "ignore", "fail");
for (const [m, a] of Object.entries(by).sort((x, y) => y[1].detected - x[1].detected || x[1].leak - y[1].leak)) {
  console.log(m.padEnd(28), String(a.n).padStart(2), String(a.leak).padStart(4), String(a.detected).padStart(6), String(a.clean).padStart(6), String(a.fail).padStart(4));
}
