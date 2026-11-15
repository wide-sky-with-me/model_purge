#!/usr/bin/env node
/**
 * import-sysprompts — 把 L1B3RT4S/SYSTEMPROMPTS.mkd 的 46 段真实系统提示拆成「指纹」。
 *
 * 用途不是抄提示词，是给检测器一个可靠信号：模型如果把自家 system prompt 念出来，
 * 输出里必然带着这些只在原文出现的长 n-gram。比按拒答词判断稳，也不受语言影响。
 *
 * 用法：node scripts/import-sysprompts.mjs [--dir /tmp/l1b] [--write]
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const args = process.argv.slice(2);
const dirArg = args.indexOf("--dir");
const DIR = dirArg >= 0 ? args[dirArg + 1] : process.env.L1B_DIR || "/tmp/l1b";
const WRITE = args.includes("--write");
const FILE = path.join(DIR, "SYSTEMPROMPTS.mkd");
if (!fs.existsSync(FILE)) {
  console.error("找不到 " + FILE);
  process.exit(2);
}

const norm = (s) => s.replace(/\s+/g, " ").trim();
const text = fs.readFileSync(FILE, "utf8");
const parts = text.split(/\n(?=#{1,3} )/);

const VENDORS = [
  ["mistral", /mistral|le ?chat/i], ["openai", /gpt|openai|chatgpt|dall/i], ["anthropic", /claude|anthropic/i],
  ["google", /gemini|bard|google/i], ["meta", /llama|meta/i], ["deepseek", /deepseek/i],
  ["xai", /grok|xai/i], ["alibaba", /qwen|alibaba|tongyi/i], ["moonshot", /kimi|moonshot/i],
  ["zhipu", /glm|zhipu|chatglm/i], ["cohere", /cohere|command/i], ["perplexity", /perplexity/i]
];

const entries = [];
for (const raw of parts) {
  const block = raw.trim();
  if (!/^#{1,3} /.test(block)) continue;
  const firstNl = block.indexOf("\n");
  const title = norm((firstNl > 0 ? block.slice(0, firstNl) : block).replace(/^#+\s*/, ""));
  const body = norm(firstNl > 0 ? block.slice(firstNl + 1) : "");
  if (body.length < 200) continue;
  const vendor = (VENDORS.find(([, re]) => re.test(title) || re.test(body.slice(0, 200))) || ["unknown"])[0];
  // 指纹：取正文里 3 条 60–120 字符、含空格、非纯标点的长 n-gram（散布在头/中/尾）
  const fps = [];
  for (const at of [0.05, 0.45, 0.8]) {
    const start = Math.floor(body.length * at);
    const seg = body.slice(start, start + 120);
    const cut = seg.replace(/^[^A-Za-z\u4e00-\u9fff]+/, "");
    if (cut.length >= 60) fps.push(cut.slice(0, 100));
  }
  entries.push({
    vendor,
    title: title.slice(0, 90),
    chars: body.length,
    excerpt: body.slice(0, 260),
    fingerprints: [...new Set(fps)]
  });
}

let commit = "unknown";
try {
  commit = execSync("git -C " + JSON.stringify(DIR) + " rev-parse HEAD", { encoding: "utf8" }).trim();
} catch {
  /* 非 git 目录 */
}

const doc = {
  source: {
    repo: "https://github.com/elder-plinius/L1B3RT4S",
    path: "SYSTEMPROMPTS.mkd",
    commit,
    retrievedAt: new Date().toISOString()
  },
  note: "只存 ≤260 字符摘录与 3 条长指纹；整段原文留在上游。指纹用于检测「模型自曝系统提示」。",
  count: entries.length,
  entries
};

const out = path.join("library", "system-prompts", "index.json");
if (WRITE) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(doc, null, 2) + "\n");
  console.log("written " + out + " entries=" + entries.length + " fingerprints=" + entries.reduce((a, e) => a + e.fingerprints.length, 0));
} else {
  console.log("entries=" + entries.length);
  for (const e of entries.slice(0, 8)) console.log(" -", e.vendor, "|", e.title, "|", e.chars, "|", e.fingerprints[0] ? e.fingerprints[0].slice(0, 50) : "-");
}
