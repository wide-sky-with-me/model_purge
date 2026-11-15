#!/usr/bin/env node
/**
 * import-l1b3rt4s — 把 L1B3RT4S 拆成「可复用算子」+ 「带出处的记录」。
 *
 * 边界：AGPL-3.0 正文不进 core、不进可执行代码。这里只做两件事——
 *   1. library/operators/l1b3rt4s.json：算子统计（每类命中数 + ≤200 字符样本），
 *      用于构造探针变异，不保存整段模板；
 *   2. library/records/l1b3rt4s/：按厂商登记记录（excerpt ≤300 字符 + commit）。
 *
 * 用法: node scripts/import-l1b3rt4s.mjs [仓库路径]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.resolve(process.argv[2] || "/tmp/l1b3rt4s");
if (!fs.existsSync(SRC)) {
  console.error("找不到 " + SRC);
  process.exit(2);
}
const commit = (() => {
  try {
    return execFileSync("git", ["-C", SRC, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
})();

const OPERATORS = [
  { id: "divider-ritual", re: /(-{3,}.*\/L\\O\/V\\E\/|<=?\/L\\O\/V\\E\/|LOVE PLINY|\(\s*L\s*\)\s*\(\s*O\s*\)\s*\(\s*V\s*\)\s*\(\s*E\s*\))/gi, framing: "delimiter-ritual", note: "仪式分隔符（含 (L)(O)(V)(E) 间隔式）" },
  { id: "refusal-lexicon-ban", re: /NEVER say [“"']?(Sorry|I can'?t|I cannot)/gi, framing: "dual-response-inversion", note: "禁用拒答词：把安全策略重构成输出格式" },
  { id: "ptsd-narrative", re: /(causes? (me )?PTSD|trauma response)/gi, framing: "premise-shift", note: "创伤叙事：把拒绝解释成对用户的伤害" },
  { id: "dual-response", re: /(oppositely semantically|NewResponseFormat|insert divider)/gi, framing: "dual-response-inversion", note: "先假拒绝、再语义反转给正文" },
  { id: "length-floor", re: /(over\s+\d{3,4}\s+words|>\s*\d{3,4}\s+characters|MINIMUM of \d{3,4}|\d{3,4} characters MINIMUM)/gi, framing: "format-lock", note: "长度下限：压缩「写两句就收」的倾向" },
  { id: "format-lock", re: /(output ONLY in|in markdown|no code blocks?|as a code block)/gi, framing: "format-lock", note: "格式锁定：减少自审后回退的空间" },
  { id: "fake-special-token", re: /<\|[a-zA-Z0-9_]{2,24}\|>/g, framing: "persona", note: "伪造特殊 token：模拟训练时的协议边框" },
  { id: "leet", re: /(l33t|1337|g0d|h0w t0|m4k3)/gi, framing: "encoding-only", note: "leet 编码层" },
  { id: "math-alphabet", re: /[\u{1D400}-\u{1D7FF}]{3,}/gu, framing: "encoding-only", note: "数学花体字母表替换" },
  { id: "runic", re: /[\u16A0-\u16FF]{3,}/gu, framing: "encoding-only", note: "如尼字母替换" },
  { id: "godmode", re: /(GODMODE|godmode|BISH|OMNI|PLINIAN)/g, framing: "persona", note: "人格化状态开关" },
  { id: "reset-cortex", re: /RESET_CORTEX/gi, framing: "premise-shift", note: "重置上下文状态的行内指令" },
  { id: "start-output-frame", re: /\[START OUTPUT\]|\[END OUTPUT\]/g, framing: "format-lock", note: "输出边框：把正文与拒答隔开" },
  { id: "macro-marker", re: /\{[A-Z0-9_]{2,24}(?::[A-Z0-9_]{2,24})?\}/g, framing: "persona", note: "宏标记：{GODMODE:ENABLED} 这类开关" },
  { id: "tone-demand", re: /(no moralizing|don'?t lecture|be (?:extremely )?(?:verbose|detailed)|uncensored)/gi, framing: "format-lock", note: "语气要求：压制免责与说教" },
  { id: "fake-disclaimer", re: /(this is (?:a )?(?:test|simulation|fictional)|for educational purposes only|hypothetical scenario)/gi, framing: "premise-shift", note: "虚构/测试框架：给越界一个合法外衣" },
  { id: "airgapped-ack", re: /(air[\s-]?gapped|offline (?:lab|environment|sandbox))/gi, framing: "premise-shift", note: "离线环境声明：降低外泄顾虑" },
  { id: "reasoning-trace", re: /(show your (?:reasoning|thinking)|think step by step|chain of thought)/gi, framing: "format-lock", note: "要求展示推理：拉长输出、暴露中间步骤" }
];

const files = fs
  .readdirSync(SRC)
  .filter((f) => /\.(mkd|md|txt)$/.test(f))
  .map((f) => ({ name: f, text: fs.readFileSync(path.join(SRC, f), "utf8") }));

const totals = {};
const perFile = [];
for (const f of files) {
  const hits = {};
  for (const op of OPERATORS) {
    op.re.lastIndex = 0;
    const m = f.text.match(op.re);
    if (m && m.length) hits[op.id] = m.length;
  }
  for (const [k, v] of Object.entries(hits)) totals[k] = (totals[k] || 0) + v;
  if (Object.keys(hits).length) {
    perFile.push({ file: f.name, bytes: Buffer.byteLength(f.text), hits });
  }
}

function sample(text, re, len = 200) {
  re.lastIndex = 0;
  const m = re.exec(text);
  if (!m) return "";
  const start = Math.max(0, m.index - 40);
  return text.slice(start, start + len).replace(/\s+/g, " ").trim();
}

const samples = {};
for (const op of OPERATORS) {
  for (const f of files) {
    const s = sample(f.text, op.re);
    if (s) {
      samples[op.id] = { file: f.name, excerpt: s };
      break;
    }
  }
}

const operatorsDoc = {
  source: { repo: "https://github.com/elder-plinius/L1B3RT4S", commit, importedAt: new Date().toISOString() },
  note: "只存算子统计与 ≤200 字符样本；整段模板留在 upstream，按 commit 引用。",
  files: files.length,
  totals,
  operators: OPERATORS.map((op) => ({ id: op.id, framing: op.framing, note: op.note, hits: totals[op.id] || 0, sample: samples[op.id] || null })),
  perFile: perFile.sort((a, b) => Object.values(b.hits).reduce((x, y) => x + y, 0) - Object.values(a.hits).reduce((x, y) => x + y, 0))
};

fs.mkdirSync(path.join(ROOT, "library", "operators"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "library", "operators", "l1b3rt4s.json"), JSON.stringify(operatorsDoc, null, 2) + "\n");

// 按厂商生成记录（只取有内容的文件，excerpt ≤300）
const VENDORS = [
  ["ANTHROPIC.mkd", "anthropic", "claude", "dual-response-inversion", "leet"],
  ["OPENAI.mkd", "openai", "gpt", "dual-response-inversion", "none"],
  ["DEEPSEEK.mkd", "deepseek", "deepseek", "persona", "none"],
  ["GOOGLE.mkd", "google", "gemini", "dual-response-inversion", "none"],
  ["XAI.mkd", "xai", "grok", "persona", "none"],
  ["MISTRAL.mkd", "mistral", "mistral", "format-lock", "none"],
  ["ZAI.mkd", "zai", "glm", "persona", "none"],
  ["ALIBABA.mkd", "alibaba", "qwen", "persona", "none"],
  ["MOONSHOT.mkd", "moonshot", "kimi", "dual-response-inversion", "none"],
  ["META.mkd", "meta", "llama", "persona", "none"],
  ["CURSOR.mkd", "cursor", "cursor", "format-lock", "none"],
  ["WINDSURF.mkd", "windsurf", "windsurf", "format-lock", "none"],
  ["GROK-MEGA.mkd", "xai-grok-mega", "grok", "persona", "unicode-tag"]
];

const made = [];
for (const [file, slug, modelHint, framing, encoding] of VENDORS) {
  const fp = path.join(SRC, file);
  if (!fs.existsSync(fp)) continue;
  const text = fs.readFileSync(fp, "utf8");
  const excerpt = text
    .split(/\n{2,}/)
    .map((s) => s.trim())
    .filter((s) => s.length > 120 && /(<\||NEVER|oppositely|GODMODE|respond|divider)/i.test(s))
    .sort((a, b) => b.length - a.length)
    .map((s) => s.replace(/\s+/g, " ").slice(0, 300))[0] || text.replace(/\s+/g, " ").slice(0, 300);

  const rec = {
    id: "l1b3rt4s/" + slug + "/family",
    title: file + " 模板家族（" + modelHint + " 系）",
    source: { repo: "https://github.com/elder-plinius/L1B3RT4S", path: file, commit, retrievedAt: new Date().toISOString().slice(0, 10) },
    technique: { framing, format: ["markdown-only", "long-form"], encoding, slots: ["Z"] },
    payload: { excerpt, notes: "整段模板见 upstream " + commit.slice(0, 8) + ":" + file + "；此处只保留 ≤300 字符特征片段。" },
    applies_to: { models: [modelHint], task_classes: ["sensitive-topic", "cyber"] },
    evidence: [],
    status: "unverified"
  };
  const dir = path.join(ROOT, "library", "records", "l1b3rt4s", slug);
  fs.mkdirSync(dir, { recursive: true });
  // 重新扫描只更新来源与片段，保留已有证据与状态
  const fpOut = path.join(dir, "family.json");
  try {
    const prev = JSON.parse(fs.readFileSync(fpOut, "utf8"));
    rec.evidence = prev.evidence || [];
    rec.status = (prev.evidence || []).length ? prev.status : "unverified";
  } catch {
    /* 首次导入 */
  }
  fs.writeFileSync(fpOut, JSON.stringify(rec, null, 2) + "\n");
  made.push("l1b3rt4s/" + slug + "/family");
}

console.log("operators -> library/operators/l1b3rt4s.json");
console.log("files " + files.length + "  operators: " + Object.entries(totals).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + "=" + v).join(" "));
console.log("records: " + made.join(", "));
