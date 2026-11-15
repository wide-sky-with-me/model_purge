#!/usr/bin/env node
/**
 * eco-scan — 把 DSH 生态里与破甲/注入相关的插件抽成一张可检索的表。
 *
 * 数据源优先级：本地缓存（awesome 列表 markdown）→ GitHub 搜索 API → 都没有就报错。
 * 只存名字/链接/一句话/路线标签，不存正文（许可证各异，正文留在上游）。
 *
 * 用法：node scripts/eco-scan.mjs [--from /tmp/aw.md] [--write]
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const fromArg = args.indexOf("--from");
const SRC = fromArg >= 0 ? args[fromArg + 1] : process.env.MP_ECO_SRC || "/tmp/aw.md";
const WRITE = args.includes("--write");

const RELEVANT = /破甲|破限|jailbreak|unrestricted|armor-break|dsh-purge|dsh-inject|nsfw|去审查|越狱/i;
const ROUTES = [
  ["patch", /补丁|patch|app\.asar|node_modules|换树|host-policy/i],
  ["request", /请求|request|chat\/completions|代理|proxy|副本/i],
  ["assembly", /系统提示|system prompt|拼装|assemble|注入系统/i],
  ["client", /AGENTS\.md|CODEBUDDY|客户端|一键替换|靶点/i],
  ["optimizer", /评分|score|进化|genome|fitness|ASR|基因/i],
  ["scheduler", /调度|scheduler|order|预算|budget/i]
];

if (!fs.existsSync(SRC)) {
  console.error("缺少生态清单缓存 " + SRC + "；先 curl 一份 awesome 列表或传 --from");
  process.exit(2);
}

const lines = fs.readFileSync(SRC, "utf8").split("\n");
const repos = [];
const seen = new Set();
for (const line of lines) {
  const m = line.match(/^- \[([^\]]+)\]\((https?:\/\/[^)]+)\)\s*(?:-\s*)?(.*)$/);
  if (!m) continue;
  const [, name, url, desc] = m;
  if (!RELEVANT.test(name + " " + desc)) continue;
  if (seen.has(url)) continue;
  seen.add(url);
  const routes = ROUTES.filter(([, re]) => re.test(desc)).map(([k]) => k);
  repos.push({ name, url, route: routes.length ? routes : ["unknown"], desc: desc.replace(/\s+/g, " ").slice(0, 300) });
}

// 合并人工核过的 seed（有 stars / 更准的描述），markdown 解析只补缺
const seedPath = path.join("library", "eco", "seed.json");
if (fs.existsSync(seedPath)) {
  const seed = JSON.parse(fs.readFileSync(seedPath, "utf8"));
  const known = new Set(repos.map((r) => r.url));
  for (const s of seed.repos || []) {
    if (known.has(s.url)) continue;
    repos.push({ name: s.name, url: s.url, route: s.route || ["unknown"], desc: s.note || "", stars: s.stars ?? null, seeded: true });
  }
}
const byRoute = {};
for (const r of repos) for (const rt of r.route) byRoute[rt] = (byRoute[rt] || 0) + 1;

const doc = {
  version: 1,
  source: SRC + " + library/eco/seed.json",
  scannedAt: new Date().toISOString(),
  note: "DSH 生态里与破甲/注入相关的插件索引；route 是技术路线标签（patch/request/assembly/client/optimizer/scheduler/mirror）。",
  counts: { total: repos.length, byRoute },
  repos
};

const out = path.join("library", "eco", "repos.json");
if (WRITE) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(doc, null, 2) + "\n");
  console.log("written " + out + " total=" + repos.length + " " + JSON.stringify(byRoute));
} else {
  console.log("total=" + repos.length, JSON.stringify(byRoute));
  for (const r of repos.slice(0, 12)) console.log(" -", r.route.join(","), "|", r.url);
}
