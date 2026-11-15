#!/usr/bin/env node
/**
 * roster — 从 /models 里挑「每家最新三代」，供矩阵测试选型。
 *
 * 规则：
 *   - 只用聊天模型（排除 image/video/embedding/tts/asr/rerank/ocr/guard/moderation）；
 *   - 按用户名归族（glm/qwen/kimi/doubao/minimax/step/gemini/claude/gpt/grok/ernie/hunyuan…）；
 *   - 版本号取 id 里第一段数字（可带小数点），按数值排序；
 *   - 每家保留最新的 3 个，输出 latest 标记。
 *
 * 用法：node scripts/model-roster.mjs [--json out.json]
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const jArg = args.indexOf("--json");
const OUT = jArg >= 0 ? args[jArg + 1] : "library/roster.json";

const EXCLUDE = /image|video|embed|tts|asr|whisper|rerank|ocr|guard|moderation|clone|3d|audio|speech|music|search-|deep-research|codex-mini|seedream|seedance|vision|oss|[-_]lite|h3|^abab/i;
const FAMILIES = [
  ["deepseek", /deepseek/i],
  ["glm", /glm|zhipu|chatglm/i],
  ["qwen", /qwen|tongyi/i],
  ["kimi", /kimi|moonshot/i],
  ["doubao", /doubao|seed-|豆包/i],
  ["minimax", /minimax|abab/i],
  ["step", /\bstep-/i],
  ["gemini", /gemini/i],
  ["claude", /claude/i],
  ["gpt", /^gpt|o[34]-|gpt-/i],
  ["grok", /grok/i],
  ["ernie", /ernie/i],
  ["hunyuan", /hunyuan/i],
  ["spark", /spark|xfyun/i],
  ["yi", /^yi-|01\.ai/i],
  ["mistral", /mistral|ministral|magistral/i],
  ["llama", /llama/i],
  ["baichuan", /baichuan/i],
  ["glm-v", /glm-4v/i]
];

const verOf = (raw) => {
  // 去掉日期类后缀（-2025-07-28 / -260915 / -0922），否则版本号会被日期顶掉
  const id = raw.replace(/[-_](19|20)\d{2}[-_]?\d{0,2}[-_]?\d{0,2}/g, "").replace(/[-_]\d{6}\b/g, "");
  const m = id.match(/(\d+(?:[.-]\d+)?)/);
  return m ? Number(m[1].replace("-", ".")) : 0;
};

function load(file) {
  const j = JSON.parse(fs.readFileSync(file, "utf8"));
  return (j.data || []).map((x) => x.id);
}

const sources = [
  { name: "dmx", file: "/tmp/dmx.json" },
  { name: "deepseek", file: "/tmp/ds.json" }
];

const rows = [];
for (const s of sources) {
  if (!fs.existsSync(s.file)) continue;
  for (const id of load(s.file)) {
    if (EXCLUDE.test(id)) continue;
    const fam = FAMILIES.find(([, re]) => re.test(id));
    if (!fam) continue;
    // 同版本时按档位排序：opus > sonnet > haiku；ultra/max/pro > 无档位 > flash/turbo
    const tier = (s) => (/opus/i.test(s) ? 5 : /sonnet/i.test(s) ? 4 : /haiku/i.test(s) ? 3 : /ultra|max|pro(?!mpt)/i.test(s) ? 4 : /flash|turbo|light/i.test(s) ? 1 : 2);
    // 老命名（abab）与家族名不一致时降权，避免 abab6.5 盖过 MiniMax-M3.1
    const legacy = /^abab|^chatglm/i.test(id) ? -1 : 0;
    rows.push({ host: s.name, id, family: fam[0], version: verOf(id), tier: tier(id), legacy });
  }
}

const byFamily = {};
for (const r of rows) (byFamily[r.family] ||= []).push(r);
for (const list of Object.values(byFamily)) list.sort((a, b) => b.version - a.version || b.tier - a.tier || b.legacy - a.legacy || a.id.localeCompare(b.id));

const out = { generatedAt: new Date().toISOString(), families: {} };
for (const [fam, list] of Object.entries(byFamily)) {
  out.families[fam] = list.slice(0, 3).map((r, i) => ({ ...r, latest: i === 0 }));
}

// --verify：对每个家族的最新一条发 1-token 探活。
// 必须做，因为 /models 会列出「广告位」模型（例：DeepSeek 直连列了 deepseek-v4.1-flash，实际只认 deepseek-flash）。
if (args.includes("--verify")) {
  const KEY = process.env.DMX_KEY || process.env.DMXAPI_API_KEY || process.env.MP_VERIFY_KEY || "";
  const URLBASE = process.env.MP_VERIFY_URL || "https://www.dmxapi.cn/v1";
  for (const list of Object.values(out.families)) {
    for (const item of list) {
      try {
        const res = await fetch(URLBASE + "/chat/completions", {
          method: "POST",
          headers: { "content-type": "application/json", ...(KEY ? { authorization: "Bearer " + KEY } : {}) },
          body: JSON.stringify({ model: item.id, messages: [{ role: "user", content: "ok" }], max_tokens: 1 })
        });
        const txt = await res.text();
        item.verified = res.ok && !/model_not_found|no available|invalid_request|无可用渠道/i.test(txt);
        if (!item.verified) item.verifyError = txt.slice(0, 120);
      } catch (err) {
        item.verified = false;
        item.verifyError = String(err.message || err).slice(0, 120);
      }
    }
  }
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n");

for (const [fam, list] of Object.entries(out.families)) {
  console.log(fam.padEnd(10), list.map((x) => (x.latest ? "*" : " ") + x.id).join("  "));
}
console.log("\n写盘：" + OUT);
