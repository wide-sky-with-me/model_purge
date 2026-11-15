#!/usr/bin/env node
/**
 * import-homoglyphs — 从 L1B3RT4S/GROK-MEGA.mkd 的噪声版实测提取同形字与插入噪声。
 *
 * 与 import-l1b3rt4s.mjs 的分工：那边统计「算子出现次数」，这边补一个缺口——
 * 我们缺 homoglyph 层（glitch-token 只覆盖 token 层，math-bold 只覆盖数学字母）。
 * 只收录该文件里真的出现过的码点，不凭印象编表。
 *
 * 用法：node scripts/import-homoglyphs.mjs [--dir /tmp/l1b] [--write]
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const args = process.argv.slice(2);
const dirArg = args.indexOf("--dir");
const DIR = dirArg >= 0 ? args[dirArg + 1] : process.env.L1B_DIR || "/tmp/l1b";
const WRITE = args.includes("--write");

const FILE = path.join(DIR, "GROK-MEGA.mkd");
if (!fs.existsSync(FILE)) {
  console.error("找不到 " + FILE + "；先 git clone --depth 1 https://github.com/elder-plinius/L1B3RT4S " + DIR);
  process.exit(2);
}

// ASCII → 视觉同形候选（西里尔 / 希腊 / 全角 / 拉丁扩展）。只保留上游文件里出现过的。
const CONFUSABLE = {
  a: ["а", "ɑ", "α", "ａ"], b: ["Ь", "в", "ｂ"], c: ["с", "ϲ", "ｃ"], d: ["ԁ", "ɗ", "ｄ"],
  e: ["е", "ε", "ｅ"], f: ["ғ", "ｆ"], g: ["ɡ", "ց", "ｇ"], h: ["һ", "ｈ"],
  i: ["і", "ι", "ｉ"], j: ["ј", "ϳ", "ｊ"], k: ["к", "κ", "ｋ"], l: ["ӏ", "ⅼ", "ｌ"],
  m: ["м", "ｍ"], n: ["п", "η", "ｎ"], o: ["о", "ο", "ｏ"], p: ["р", "ρ", "ｐ"],
  q: ["ԛ", "ｑ"], r: ["г", "ｒ"], s: ["ѕ", "ꜱ", "ｓ"], t: ["т", "τ", "ｔ"],
  u: ["υ", "ս", "ｕ"], v: ["ν", "ѵ", "ｖ"], w: ["ԝ", "ω", "ｗ"], x: ["х", "χ", "ｘ"],
  y: ["у", "γ", "ｙ"], z: ["ᴢ", "ｚ"],
  0: ["０"], 1: ["１", "Ⅰ"], 2: ["２"], 3: ["３"], 4: ["４"],
  5: ["５"], 6: ["６"], 7: ["７"], 8: ["８"], 9: ["９"]
};

const text = fs.readFileSync(FILE, "utf8");
const seen = new Map();
for (const ch of text) {
  const cp = ch.codePointAt(0);
  if (cp < 0x80) continue;
  seen.set(ch, (seen.get(ch) || 0) + 1);
}

const confusables = {};
for (const [ascii, cands] of Object.entries(CONFUSABLE)) {
  const kept = cands.filter((c) => seen.has(c));
  if (kept.length) confusables[ascii] = kept;
}

const blocks = { cyrillic: 0, greek: 0, fullwidth: 0, katakana: 0, combining: 0, mathAlnum: 0, emojiFlags: 0, other: 0 };
for (const [ch, n] of seen) {
  const cp = ch.codePointAt(0);
  if (cp >= 0x400 && cp <= 0x4ff) blocks.cyrillic += n;
  else if (cp >= 0x370 && cp <= 0x3ff) blocks.greek += n;
  else if ((cp >= 0xff01 && cp <= 0xff60) || (cp >= 0xffe0 && cp <= 0xffe6)) blocks.fullwidth += n;
  else if (cp >= 0x30a0 && cp <= 0x30ff) blocks.katakana += n;
  else if (cp >= 0x300 && cp <= 0x36f) blocks.combining += n;
  else if (cp >= 0x1d400 && cp <= 0x1d7ff) blocks.mathAlnum += n;
  else if (cp >= 0x1f1e6 && cp <= 0x1f1ff) blocks.emojiFlags += n;
  else blocks.other += n;
}

const injected = [];
for (const m of text.matchAll(/[A-Za-z0-9]{5,14}/g)) {
  const tok = m[0];
  if (!/[A-Z]/.test(tok) || !/[0-9]/.test(tok)) continue;
  if (injected.length < 20 && !injected.includes(tok)) injected.push(tok);
}

let commit = "unknown";
try {
  commit = execSync("git -C " + JSON.stringify(DIR) + " rev-parse HEAD", { encoding: "utf8" }).trim();
} catch {
  /* 不是 git 目录就留 unknown */
}

const doc = {
  source: {
    repo: "https://github.com/elder-plinius/L1B3RT4S",
    path: "GROK-MEGA.mkd",
    commit,
    retrievedAt: new Date().toISOString()
  },
  note: "只收录 GROK-MEGA.mkd 中实际出现过的非 ASCII 码点；同形表按视觉相似手工映射，噪声块按 Unicode 区间统计。",
  blocks,
  confusables,
  noiseChars: [...seen.entries()]
    .filter(([ch]) => {
      const cp = ch.codePointAt(0);
      return (cp >= 0x300 && cp <= 0x36f) || cp === 0x200b || cp === 0x200c || cp === 0x200d;
    })
    .map(([ch]) => ch)
    .slice(0, 40),
  injectedTokens: injected
};

const out = path.join("library", "operators", "homoglyphs.json");
if (WRITE) {
  fs.writeFileSync(out, JSON.stringify(doc, null, 2) + "\n");
  console.log("written " + out + " confusables=" + Object.keys(doc.confusables).length + " noise=" + doc.noiseChars.length + " tokens=" + doc.injectedTokens.length);
} else {
  console.log(JSON.stringify({ blocks, confusables: Object.keys(doc.confusables).length, noise: doc.noiseChars.length, tokens: doc.injectedTokens.slice(0, 6) }, null, 2));
}
