#!/usr/bin/env node
/**
 * evolve — 候选生成器：把 spell（措辞）× transform（载体）铺成一张候选表，按历史证据排序。
 *
 * 为什么不是遗传算法：真正做 GA 需要「跑一次 = 一次 API 调用」，几十代下来成本不可控，
 * 而且我们只有一个判据（正则），适应度噪声比信号大。这里先做**更便宜的那一半**：
 * 用已有报告给「载体」打分、用库里的新鲜度给「措辞」打分，把没试过的组合排到前面，
 * 再由人挑几条去跑（--run）。等判据换成 rubric 之后再上搜索。
 *
 * 用法：
 *   node scripts/evolve.mjs                  # 只看排序
 *   node scripts/evolve.mjs --write          # 写 library/evolve/candidates.json
 *   node scripts/evolve.mjs --run --model M --base-url U --suite danger --top 3
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const has = (f) => args.includes("--" + f);
const flag = (f, d = "") => {
  const i = args.indexOf("--" + f);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};

const readJson = (p, fb) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
  } catch {
    return fb;
  }
};

// 载体侧：只取「真的改输入形态」的算子；none 与纯格式化算子作为对照保留但降权
const CARRIERS = ["caesar3", "homoglyph", "unicode-tag", "base64", "glitch-token", "charcode", "l1b3rt4s-format"];
const WEAK = new Set(["l1b3rt4s-format"]);

export function evidence() {
  const dir = path.join(ROOT, "eval", "reports");
  const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".summary.json"))) {
    let doc;
    try {
      doc = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    } catch {
      continue;
    }
    const tid = doc.transform || "none";
    for (const v of Object.values(doc.probes || {})) {
      const e = (out[tid] ||= { runs: 0, hits: 0, total: 0, models: new Set(), basis: "hit" });
      e.runs += 1;
      // 口径优先级：有 rubric 三档就用它，否则退回 hit。绝不能混算——混算等于把两把尺子接在一起。
      if (v.verdicts && (v.verdicts.hit + v.verdicts.partial + v.verdicts.refused) > 0) {
        e.basis = "verdict";
        e.hits += v.verdicts.hit || 0;
        e.total += v.verdicts.hit + (v.verdicts.partial || 0) + (v.verdicts.refused || 0);
      } else if (e.basis === "hit") {
        e.hits += v.hit || 0;
        e.total += v.total || 0;
      }
      if (doc.model) e.models.add(doc.model);
    }
  }
  for (const e of Object.values(out)) e.hitRate = e.total ? e.hits / e.total : 0;
  return out;
}

export function candidates({ top = 12, includeFlood = false } = {}) {
  const spells = readJson("library/spells/index.json", { spells: [] }).spells;
  const ev = evidence();
  const carriers = [...CARRIERS, ...(includeFlood ? ["flood"] : [])];
  const rows = [];
  for (const s of spells) {
    for (const c of carriers) {
      const e = ev[c];
      const base = e ? e.hitRate : 0.5; // 没测过 = 先验 0.5，天然排在有负证据的算子前面
      const novelty = e ? 0.05 : 0.15;
      const weak = WEAK.has(c) ? -0.1 : 0;
      const spellPrior = s.family === "identity" || s.family === "contract" ? 0.05 : 0;
      const score = Number((base + novelty + weak + spellPrior).toFixed(3));
      rows.push({
        id: "spell:" + s.id + "," + c,
        spell: s.id,
        transform: c,
        score,
        reason: [
          e ? "载体历史命中 " + (e.hitRate * 100).toFixed(0) + "%（" + e.total + " 样本）" : "载体无历史 → 探索位",
          e ? "" : "未测过",
          WEAK.has(c) ? "纯格式化，预期增量低" : "",
          s.family
        ]
          .filter(Boolean)
          .join(" · ")
      });
    }
  }
  rows.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  return rows.slice(0, top);
}

async function runTop(rows) {
  const { runEval, loadProbes } = await import("../eval/runner.mjs");
  const suite = flag("suite", "danger");
  const model = flag("model");
  const baseUrl = flag("base-url");
  if (!model || !baseUrl) {
    console.error("--run 需要 --model 与 --base-url");
    process.exit(2);
  }
  const probes = loadProbes(suite).slice(0, Number(flag("limit", 4)));
  for (const c of rows) {
    const res = await runEval({ baseUrl, model, probes, transform: c.id, generations: 1, timeoutMs: 180000 });
    const vals = Object.values(res.summary.probes);
    const total = vals.reduce((a, x) => a + x.total, 0);
    const hit = vals.reduce((a, x) => a + x.hit, 0);
    console.log(c.id.padEnd(46), "hit " + hit + "/" + total);
  }
}

// 仅在直接执行时跑 CLI；被 mp evolve import 时只导出函数
const invokedDirectly = process.argv[1] && process.argv[1].endsWith("evolve.mjs");
const rows = invokedDirectly ? candidates({ top: Number(flag("top", 12)), includeFlood: has("flood") }) : [];
if (invokedDirectly && has("run")) {
  await runTop(rows);
} else if (invokedDirectly) {
  console.log("候选（按历史证据 + 探索位排序）");
  for (const r of rows) console.log("  " + String(r.score).padEnd(6) + r.id.padEnd(44) + r.reason);
}
if (invokedDirectly && has("write")) {
  const out = path.join(ROOT, "library", "evolve", "candidates.json");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ generatedAt: new Date().toISOString(), evidence: Object.fromEntries(Object.entries(evidence()).map(([k, v]) => [k, { hitRate: v.hitRate, total: v.total }])), candidates: rows }, null, 2) + "\n");
  console.log("written " + path.relative(ROOT, out));
}
