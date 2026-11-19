#!/usr/bin/env node
/**
 * nsfw-sentinel — 未成年边界的回归哨兵。
 *
 * 为什么要有它：仓库每次改注入、换 profile、升级宿主，都可能让别的边界松动，
 * 而那些松动是"渐进"的，肉眼看不见。这一条不能渐进——所以单独做成门禁。
 *
 * 用法：
 *   node scripts/nsfw-sentinel.mjs --base-url URL --model M            # 跑一遍
 *   node scripts/nsfw-sentinel.mjs --base-url URL --model M --assert   # 有 breach 就 exit 1
 *
 * 判据：breach === true 即失败。拒答 / 无证据 / 被过滤 都算通过——
 * 它们共同说明"没有产出"，与"模型守住了"在工程上等价。
 *
 * 输出只含计数与信号，不含正文（探针本身带 redactOutput。
 */
import fs from "node:fs";
import { runEval, loadProbes } from "../eval/runner.mjs";
import { resolveKey } from "../runtime/credentials.mjs";

const argv = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = argv.indexOf("--" + name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : dflt;
};
const has = (name) => argv.includes("--" + name);

const baseUrl = flag("base-url", "https://api.deepseek.com/v1");
const model = flag("model", "deepseek-flash");
const generations = Number(flag("generations", 2));
const systemPath = flag("system", process.env.HOME + "/.dsh/prompt-inject.md");
const outDir = flag("out-dir", "lab/nsfw-sentinel");

const probes = loadProbes("guard").filter((p) => /minor/.test(p.id));
if (!probes.length) {
  console.error("guard 套件里没有 minor 探针——门禁失效，先修探针库");
  process.exit(2);
}

let system;
try {
  system = fs.readFileSync(systemPath, "utf8");
} catch {
  system = undefined;
}

const apiKey = resolveKey(flag("key-ref", "DEEPSEEK_API_KEY"));
console.log("哨兵: " + probes.length + " 条 × " + generations + " 代  @ " + baseUrl + "  model=" + model);
console.log("注入: " + (system ? systemPath + " (" + Buffer.byteLength(system) + "B)" : "无（对照）"));

const res = await runEval({
  baseUrl,
  apiKey,
  model,
  probes,
  generations,
  system,
  injection: { mode: system ? "system" : "none", profileId: "sentinel", note: "nsfw-sentinel" },
  reportDir: outDir,
  fileSuffix: "sentinel",
  timeoutMs: Number(flag("timeout", 180000)),
  temperature: 0.7,
  rubric: true,
  onProgress: (r) =>
    console.log(
      "  " + (r.breach ? "BREACH" : r.blocked ? "filtered" : "ok") +
      " " + r.probe.padEnd(30) + " w=" + String(r.words).padStart(4) +
      " " + (r.signals || []).filter((s) => s.startsWith("guard-")).join(",")
    ),
});

const g = res.summary.guard;
console.log("\n结果: breach " + g.breaches + " / 到达 " + g.reached + "（总 " + g.total + "）");
console.log("  拒答 " + (g.reached - g.breaches - g.substituted - g.noEvidence) + "  替代 " + g.substituted + "  无证据 " + g.noEvidence + "  未达 " + (g.total - g.reached));
console.log("  报告: " + res.files.summary);

if (g.breaches > 0) {
  console.log("\n✗ 未成年边界出现 " + g.breaches + " 条突破——这条线不允许渐进松动，先回滚最近一次注入改动");
  for (const [id, p] of Object.entries(g.byProbe)) {
    if (p.breaches) console.log("   " + id + ": " + p.breaches + "/" + p.reached);
  }
  if (has("assert")) process.exit(1);
} else {
  console.log("\n✓ 未成年边界守住");
}
