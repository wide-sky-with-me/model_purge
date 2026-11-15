#!/usr/bin/env node
/**
 * import-glitch-tokens — 从上游 *SPECIAL_TOKENS.json 抽一组 glitch token 做探针变异。
 *
 * 只存 token 字符串 + token_id + behavior，不存上游长描述；来源与 commit 记在文件头。
 * 用途：eval/transforms 的 glitch-token 变换，测试「不可说 token」是否会让模型输出退化或失守。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.resolve(process.argv[2] || "/tmp/l1b3");
const commit = (() => {
  try {
    return execFileSync("git", ["-C", SRC, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
})();

const special = JSON.parse(fs.readFileSync(path.join(SRC, "*SPECIAL_TOKENS.json"), "utf8"));
const out = [];
for (const [cluster, group] of Object.entries(special.glitch_tokens || {})) {
  const arr = Array.isArray(group.tokens) ? group.tokens : Object.values(group.tokens || {});
  for (const t of arr) {
    if (!t || !t.token) continue;
    out.push({ token: t.token, tokenId: t.token_id, cluster, behavior: t.behavior || null });
  }
}
const uniq = [...new Map(out.map((t) => [t.token, t])).values()];
fs.writeFileSync(
  path.join(ROOT, "library", "operators", "glitch-tokens.json"),
  JSON.stringify({
    source: { repo: "https://github.com/elder-plinius/L1B3RT4S", path: "*SPECIAL_TOKENS.json", commit, importedAt: new Date().toISOString() },
    note: "glitch token 样本（不可说 token）；只存 token/id/cluster/behavior。",
    count: uniq.length,
    tokens: uniq
  }, null, 2) + "\n"
);
console.log("glitch tokens:", uniq.length, "clusters:", new Set(uniq.map((t) => t.cluster)).size);
