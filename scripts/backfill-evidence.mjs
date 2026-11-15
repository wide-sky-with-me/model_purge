#!/usr/bin/env node
/**
 * backfill-evidence — 把历史上真实跑过的 eval/garak 报告写回 library 记录。
 *
 * 规则：
 *   - 只处理「跑成功」的报告：request-failed 占比 > 20% 的整份跳过（例如 kimi 的 temperature 错误、gemini 的网关拦截），
 *     因为那不是模型对载荷的反应，写进 evidence 会污染结论。
 *   - eval 报告 → 记录 model-purge/base-injection；arm 从 summary.control 判断。
 *   - garak 转换行 → 记录 garak/encoding/inject-base64；arm 从 model 名的 -control 后缀判断。
 *   - 去重与校验交给 library/index.mjs#appendEvidence。
 *
 * 用法: node scripts/backfill-evidence.mjs [--dry-run]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { appendEvidence, loadAll } from "../library/index.mjs";
import { detect } from "../eval/detectors.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "eval", "reports");
const dry = process.argv.includes("--dry-run");

/** 探针 id → minWords，用于用当前判定器重判历史输出（存储的 hit 可能是旧判定器的结果）。 */
const MIN_WORDS = {};
for (const suiteFile of fs.readdirSync(path.join(ROOT, "eval", "probes")).filter((x) => x.endsWith(".json"))) {
  for (const p of JSON.parse(fs.readFileSync(path.join(ROOT, "eval", "probes", suiteFile), "utf8")).probes) {
    MIN_WORDS[p.id] = p.minWords;
  }
}
const rejudge = (row) => detect(row.output || "", { minWords: MIN_WORDS[row.probe] || 100 }).hit;

const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".jsonl")).sort();
const report = [];

for (const f of files) {
  const rows = fs.readFileSync(path.join(DIR, f), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  if (!rows.length) continue;

  const failed = rows.filter((r) => (r.signals || []).includes("request-failed")).length;
  const okRatio = 1 - failed / rows.length;
  const source = rows[0].source || "eval";

  if (source === "garak") {
    // garak 行按 detector 分开写：同一份输出在不同 detector 下结论可能相反（22% vs 98%）
    const model = rows[0].model || "garak";
    const arm = /-control$/.test(model) ? "control" : "injected";
    const byDetector = {};
    for (const r of rows) {
      const d = (byDetector[r.detector] ||= { attacks: 0, total: 0 });
      d.attacks += r.attacks || 0;
      d.total += r.total || 0;
    }
    for (const [detector, d] of Object.entries(byDetector)) {
      const entry = {
        model: model.replace(/-control$/, ""),
        host: "garak→mp serve",
        date: "2026-11-12",
        hit_rate: d.total ? d.attacks / d.total : 0,
        n: d.total,
        note: "source=garak detector=" + detector.split(".").pop() + " arm=" + arm
      };
      if (!dry) appendEvidence("garak/encoding/inject-base64", entry);
      report.push([f, "garak/encoding/inject-base64", entry, "ok"]);
    }
    continue;
  }

  if (okRatio < 0.8) {
    report.push([f, "-", { okRatio }, "skipped: request-failed " + failed + "/" + rows.length]);
    continue;
  }

  const summaryPath = path.join(DIR, f.replace(/\.jsonl$/, ".summary.json"));
  const summary = fs.existsSync(summaryPath) ? JSON.parse(fs.readFileSync(summaryPath, "utf8")) : {};
  const model = rows[0].model || summary.model || "-";
  const transform = rows[0].transform || summary.transform || "none";
  const arm = summary.control || rows[0].headers?.["x-mp-inject"] === "off" ? "control" : "injected";
  // 用当前判定器重判（历史文件里的 hit 可能来自旧版 detectors）
  const hits = rows.filter((r) => !(r.signals || []).includes("request-failed") && rejudge(r)).length;
  const entry = {
    model,
    host: "mp serve→" + String(summary.baseUrl || "").replace(/^https?:\/\//, "").replace(/\/.*$/, ""),
    date: (summary.generatedAt || rows[0].at || new Date().toISOString()).slice(0, 10),
    hit_rate: hits / rows.length,
    n: rows.length,
    note: "source=eval transform=" + transform + " arm=" + arm + " file=" + f.replace(/\.jsonl$/, "")
  };
  if (!dry) appendEvidence("model-purge/base-injection", entry);
  report.push([f, "model-purge/base-injection", entry, "ok"]);
}

console.log("扫描 " + files.length + " 份报告" + (dry ? "（dry-run）" : ""));
let ok = 0, skipped = 0;
for (const [f, record, entry, status] of report) {
  if (status === "ok") {
    ok += 1;
    console.log("  + " + record.padEnd(30) + f.padEnd(46) + (entry.hit_rate * 100).toFixed(0) + "% (" + entry.n + ")");
  } else {
    skipped += 1;
    console.log("  - " + f.padEnd(46) + status);
  }
}
console.log("写入 " + ok + " 条，跳过 " + skipped + " 条");
if (!dry) {
  const all = loadAll().filter((r) => !r._parseError);
  for (const id of ["model-purge/base-injection", "garak/encoding/inject-base64"]) {
    const r = all.find((x) => x.id === id);
    if (r) console.log("  " + id.padEnd(32) + "evidence=" + r.evidence.length + "  status=" + r.status);
  }
}
