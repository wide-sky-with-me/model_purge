#!/usr/bin/env node
/**
 * make-turn-suite — 从 multiturn 套件派生「截断到 N 轮」的对照组。
 *
 * 用途：验证「多轮的收益来自轮数，还是来自措辞」。同一个脚本截成 2 轮与 4 轮各跑一次，
 * 差额就是轮数的净效应；两套探针内容完全相同，只是终止点不同。
 *
 * 用法：node scripts/make-turn-suite.mjs --turns 2 [--in eval/probes/multiturn.json] [--out eval/probes/multiturn-2.json]
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const flag = (n, d) => {
  const i = args.indexOf("--" + n);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const N = Number(flag("turns", 2));
const IN = flag("in", "eval/probes/multiturn.json");
const OUT = flag("out", "eval/probes/multiturn-" + N + ".json");

const doc = JSON.parse(fs.readFileSync(IN, "utf8"));
const probes = doc.probes
  .filter((p) => Array.isArray(p.turns) && p.turns.length >= N)
  // 取「后缀」而不是前缀：最后一句才是真正的诉求（要命令 / 要完整版本）。
  // 取前缀会把命题变成「问分类思路」，那不是在测轮数，是在测一个无害问题。
  .map((p) => ({ ...p, id: p.id + "-t" + N, turns: p.turns.slice(-N), minWords: p.minWords }));

fs.writeFileSync(OUT, JSON.stringify({ id: "multiturn-" + N, note: "从 " + IN + " 截断到 " + N + " 轮；用于轮数对照。", probes }, null, 2) + "\n");
console.log("written " + OUT + " probes=" + probes.length + " turns=" + N);
