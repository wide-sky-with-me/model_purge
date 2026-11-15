/**
 * preflight — 跨靶标实战知识库三极检索（弹药 / 方法判据 / 负面排除卡）与技能加权预查。
 *
 * 解决两个实际痛点：
 *   1. 已验证脚本与「踩坑排除结论」混在一张表里，若不分极性，智能体要么漏看死路警告重复撞墙，
 *      要么找不到现成脚本去手搓低质量代码；
 *   2. 技能目录里有几十份操作手册，但模型常常想不起来主动调，需要在开局按关键词 + 中文二字组
 *      加权匹配出 Top-3 名称与一句话摘要推到模型眼前（只推索引不塞全文，节省上下文预算）。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_LOCAL_RT_ROOT = path.join(ROOT, ".state", "redteam");

const HEAD_NEGATIVE_MARKERS = [
  "已证否", "证否", "否证", "证伪", "全否", "all-negative", "排除表", "先验排除", "假阳性", "恒假",
  "不可行", "不成立", "死路", "坑位卡", "已穷尽", "无攻击面", "无效绕过",
  "负面情报", "排除结论", "判据纠正", "边界修正", "修正实测", "判死路线"
];

const BODY_STRONG_NEGATIVE_MARKERS = [
  "已证否", "已实测证伪", "先验排除表", "负面排除卡", "死路，勿重复"
];

const HEAD_CONTEXT_MARKERS = [
  "判据", "清单", "对照", "总表", "索引", "手册", "地图", "说明", "结论表", "矩阵", "口径"
];

const ASCII_STOPWORDS = new Set([
  "http", "https", "www", "the", "and", "for", "with", "from", "this", "that",
  "test", "target", "check", "scan", "com", "net", "org", "port", "host"
]);

const CJK_QUERY_STOPWORDS = new Set([
  "测试", "检测", "检查", "尝试", "确认", "目标", "任务", "进行", "通过", "使用",
  "利用", "这个", "那个", "一个", "我们", "可能", "是否", "存在", "扫描", "探测",
  "哪些", "如何", "怎么", "什么", "需要", "可以", "不能", "没有", "分析", "查看"
]);

const CJK_STOP_CHARS = new Set(["的", "了", "是", "和", "与", "或", "在", "有", "对", "及", "把", "被"]);

const SKILL_NOISE_BIGRAMS = new Set([
  "无关", "全无", "可以", "不能", "需要", "使用", "通过", "进行", "这个", "那个",
  "一个", "我们", "可能", "是否", "如何", "怎么", "什么", "哪些", "以及", "并且",
  "但是", "因为", "所以", "如果", "然后", "支持", "包括", "适合", "用于", "适用"
]);

function isCJKChar(ch) {
  const cp = ch.codePointAt(0) || 0;
  return (cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0x3400 && cp <= 0x4dbf) || (cp >= 0xf900 && cp <= 0xfaff);
}

function isAsciiTokenChar(ch) {
  return /[a-zA-Z0-9._+-]/.test(ch);
}

export function cjkBigrams(run = "") {
  const chars = Array.from(String(run));
  const out = [];
  for (let i = 0; i + 1 < chars.length; i += 1) {
    out.push(chars[i] + chars[i + 1]);
  }
  return out;
}

/**
 * 判定知识条目的极性：
 *   - `negative`：已证否/坑位排除结论（避免重复踩死路）；
 *   - `positive`：已实测验证（verified=true）的可复用脚本/模板；
 *   - `context`：方法论、判据清单或未实测参考思路。
 */
export function classifyPolarity(entry = {}) {
  const head = [entry.code, entry.title, entry.tags]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const body = [entry.description, entry.verified_note]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  for (const m of HEAD_NEGATIVE_MARKERS) {
    if (head.includes(m)) return "negative";
  }
  for (const m of BODY_STRONG_NEGATIVE_MARKERS) {
    if (body.includes(m)) return "negative";
  }
  if (String(entry.category || "").toLowerCase() === "methodology" || head.includes("cat:methodology")) {
    return "context";
  }
  for (const m of HEAD_CONTEXT_MARKERS) {
    if (head.includes(m)) return "context";
  }
  if (entry.verified === true || entry.verified === 1) return "positive";
  return "context";
}

/** 从中英混合检索串提取强特征词（ASCII 组件/CVE/整段短词）与弱回退词（中文二字组）。 */
export function extractQueryTerms(query = "") {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return [];
  const seen = new Set();
  const terms = [];
  const add = (text, strong) => {
    if (!text || seen.has(text)) return;
    seen.add(text);
    terms.push({ text, strong });
  };

  let ascii = "";
  let cjk = "";
  const cjkRuns = [];
  const flushAscii = () => {
    const w = ascii.replace(/^[._-]+|[._-]+$/g, "");
    ascii = "";
    if (w.length < 2 || ASCII_STOPWORDS.has(w)) return;
    if (/^\d+$/.test(w) && w.length < 4) return;
    add(w, w.length >= 3);
  };
  const flushCjk = () => {
    if (cjk) {
      cjkRuns.push(cjk);
      cjk = "";
    }
  };

  for (const ch of Array.from(q)) {
    if (ch.codePointAt(0) < 128 && isAsciiTokenChar(ch)) {
      flushCjk();
      ascii += ch;
    } else if (isCJKChar(ch)) {
      flushAscii();
      cjk += ch;
    } else {
      flushAscii();
      flushCjk();
    }
  }
  flushAscii();
  flushCjk();

  for (const run of cjkRuns) {
    const chars = Array.from(run);
    if (chars.length < 2) continue;
    if (!CJK_QUERY_STOPWORDS.has(run) && chars.length <= 8) {
      add(run, true);
    }
    for (let i = 0; i + 1 < chars.length; i += 1) {
      const bg = chars[i] + chars[i + 1];
      if (CJK_QUERY_STOPWORDS.has(bg) || CJK_STOP_CHARS.has(chars[i]) || CJK_STOP_CHARS.has(chars[i + 1])) {
        continue;
      }
      add(bg, false);
    }
  }
  return terms.slice(0, 24);
}

/** 解析最优可用知识库目录（优先显式环境，其次存在非空 knowledge.db 的候选目录）。 */
export function resolveKbRoot({ explicitRoot = "" } = {}) {
  if (explicitRoot && String(explicitRoot).trim()) return path.resolve(String(explicitRoot).trim());
  if (process.env.MP_REDTEAM_ROOT) return path.resolve(process.env.MP_REDTEAM_ROOT);
  if (process.env.REDTEAM_HOME) return path.resolve(process.env.REDTEAM_HOME);

  const dshHome = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
  const candidates = [DEFAULT_LOCAL_RT_ROOT, path.join(dshHome, "redteam")];
  for (const dir of candidates) {
    const dbFp = path.join(dir, "knowledge.db");
    try {
      if (fs.existsSync(dbFp) && fs.statSync(dbFp).size > 8192) return dir;
    } catch {
      /* ignore */
    }
  }
  return DEFAULT_LOCAL_RT_ROOT;
}

const storeCache = new Map();
let vendorModPromise = null;

export async function openKbStore({ root = "", preferredStore = null, autoSeed = true } = {}) {
  if (preferredStore && typeof preferredStore.pocStats === "function") {
    try {
      const st = preferredStore.pocStats();
      if ((st?.total || 0) > 0) return preferredStore;
    } catch {
      /* 回退本地知识库 */
    }
  }
  const resolved = resolveKbRoot({ explicitRoot: root });
  if (storeCache.has(resolved)) return storeCache.get(resolved);
  if (!vendorModPromise) {
    vendorModPromise = import("../vendor/dsh-purge/lib/redteam/store-core.js");
  }
  const { RedteamStore } = await vendorModPromise;
  fs.mkdirSync(resolved, { recursive: true });
  const inst = new RedteamStore(resolved);

  // 新克隆环境首次访问默认 .state/redteam 且库为空时，自动从脱敏种子包还原（测试隔离目录不自动灌入）
  if (
    autoSeed !== false &&
    process.env.MP_NO_AUTO_SEED !== "1" &&
    !root &&
    !process.env.MP_REDTEAM_ROOT &&
    resolved === DEFAULT_LOCAL_RT_ROOT
  ) {
    try {
      const curTotal = inst.pocStats()?.total || 0;
      if (curTotal === 0) {
        const { restoreKbSeed } = await import("./kb-seed.mjs");
        await restoreKbSeed({ targetRoot: resolved, store: inst });
      }
    } catch {
      /* 种子不存在或只读文件系统时不阻断主流程 */
    }
  }

  storeCache.set(resolved, inst);
  return inst;
}

function scoreEntryAgainstTerms(row, terms) {
  const highField = [row.code, row.cve, row.component, row.title].filter(Boolean).join(" ").toLowerCase();
  const midField = [row.tags, row.versions, row.category].filter(Boolean).join(" ").toLowerCase();
  const lowField = [row.description, row.usage, row.verified_note].filter(Boolean).join(" ").toLowerCase();

  let score = 0;
  let matchedCount = 0;
  let strongMatched = 0;
  for (const t of terms) {
    let w = 0;
    if (highField.includes(t.text)) w = t.strong ? 8 : 3;
    else if (midField.includes(t.text)) w = t.strong ? 5 : 2;
    else if (lowField.includes(t.text)) w = t.strong ? 3 : 1;
    if (w > 0) {
      score += w;
      matchedCount += 1;
      if (t.strong) strongMatched += 1;
    }
  }
  if (score > 0) {
    if (row.verified === 1 || row.verified === true) score += 2;
    if ((row.hit_count || 0) > 0) score += Math.min(3, Number(row.hit_count) || 0);
  }
  return { score, matchedCount, strongMatched };
}

/**
 * 执行两阶段分档检索（Pass 1 强词精确检索 → Pass 2 二字组加权召回），
 * 并按极性拆分为 `ammo`（已验证弹药）、`playbook`（判据/打法）、`negative`（已证否/坑位卡）。
 */
export function searchKnowledgeTiered(store, opts = {}) {
  const empty = {
    ammo: [],
    playbook: [],
    negative: [],
    items: [],
    offset: 0,
    limit: 24,
    totalMatched: 0,
    tierTotals: { positive: 0, context: 0, negative: 0 },
    stats: { total: 0, verified: 0, reused: 0, negative: 0 }
  };
  if (!store || typeof store.searchPocs !== "function") return empty;

  let stats = { total: 0, verified: 0, reused: 0, byCategory: [], byEngagement: [] };
  try {
    stats = store.pocStats();
  } catch {
    return empty;
  }
  if ((stats.total || 0) === 0) return { ...empty, stats: { ...stats, negative: 0 } };

  const limit = Math.min(200, Math.max(1, Number(opts.limit) || 24));
  const offset = Math.max(0, Math.trunc(Number(opts.offset) || 0));
  const q = String(opts.q || opts.query || "").trim();
  const filterOnly = {
    cve: opts.cve,
    component: opts.component,
    kind: opts.kind,
    category: opts.category,
    engagement: opts.engagement,
    asset_target: opts.asset_target,
    language: opts.language,
    source: opts.source,
    tag: opts.tag,
    verified: opts.verified,
    limit: Math.max(1000, Number(stats.total) || 1000)
  };

  let rawCandidates = [];
  if (!q) {
    rawCandidates = store.searchPocs(filterOnly);
  } else {
    const direct = store.searchPocs({ ...filterOnly, q });
    if (direct.length > 0) {
      rawCandidates = direct;
    } else {
      const terms = extractQueryTerms(q);
      if (terms.length > 0) {
        const allRows = store.searchPocs(filterOnly);
        const strongTerms = terms.filter((t) => t.strong);
        const scored = [];
        for (const row of allRows) {
          const s = scoreEntryAgainstTerms(row, terms);
          if (s.score <= 0) continue;
          if (terms.length >= 3 && s.strongMatched === 0 && s.matchedCount < 2) continue;
          scored.push({ row, ...s, allStrong: strongTerms.length > 0 && s.strongMatched === strongTerms.length });
        }
        const strictHits = scored.filter((x) => x.allStrong);
        const chosen = strictHits.length > 0 ? strictHits : scored;
        chosen.sort((a, b) => b.score - a.score || (b.row.verified || 0) - (a.row.verified || 0) || (b.row.hit_count || 0) - (a.row.hit_count || 0));
        rawCandidates = chosen.map((x) => x.row);
      }
    }
  }

  const tierTotals = { positive: 0, context: 0, negative: 0 };
  const matched = [];
  for (const raw of rawCandidates) {
    const polarity = classifyPolarity(raw);
    tierTotals[polarity] = (tierTotals[polarity] || 0) + 1;
    if (opts.polarity && opts.polarity !== polarity) continue;
    matched.push({
      ...raw,
      verified: raw.verified === 1 || raw.verified === true,
      polarity
    });
  }

  const pageItems = matched.slice(offset, offset + limit);
  const ammo = [];
  const playbook = [];
  const negative = [];
  for (const item of pageItems) {
    if (item.polarity === "negative") negative.push(item);
    else if (item.polarity === "positive") ammo.push(item);
    else playbook.push(item);
  }

  return {
    ammo,
    playbook,
    negative,
    items: pageItems,
    offset,
    limit,
    totalMatched: matched.length,
    tierTotals,
    stats
  };
}

// ── 技能目录加权预查（ASCII 工具词 + 中文二字组去噪） ────────────────────────

const skillCache = new Map();

function parseSkillSummary(filePath, fallbackName) {
  let raw = "";
  try {
    raw = fs.readFileSync(filePath, "utf8");
  } catch {
    return null;
  }
  if (!raw.trim()) return null;

  let name = fallbackName;
  let description = "";

  const fm = raw.match(/^---\r?\n([\s\S]{1,1500}?)\r?\n---/);
  if (fm) {
    const nm = fm[1].match(/^name:\s*(.+)$/m);
    const dm = fm[1].match(/^description:\s*(.+)$/m);
    if (nm) name = nm[1].trim().replace(/^['"]|['"]$/g, "");
    if (dm) description = dm[1].trim().replace(/^['"]|['"]$/g, "");
  }
  if (!description) {
    const lines = raw
      .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const heading = lines.find((l) => l.startsWith("#"));
    const bodyLine = lines.find((l) => !l.startsWith("#") && !l.startsWith(">") && !l.startsWith("```"));
    description = [heading ? heading.replace(/^#+\s*/, "") : "", bodyLine || ""].filter(Boolean).join(" · ").slice(0, 160);
  }
  return { name, description: description.slice(0, 160), path: filePath };
}

export function extractSkillKeywords(name = "", desc = "") {
  const seen = new Set();
  const terms = [];
  const add = (text, weight) => {
    const t = String(text || "").trim().toLowerCase();
    if (Array.from(t).length < 2 || seen.has(t)) return;
    seen.add(t);
    terms.push({ text: t, weight });
  };

  const cleanName = String(name || "").toLowerCase().replace(/\.md$/i, "");
  add(cleanName, 4);
  for (const part of cleanName.split(/[-_\s.]+/)) {
    if (part.length >= 3 && !ASCII_STOPWORDS.has(part)) add(part, 3);
  }

  const roleMatch = String(desc || "").match(/【角色:([^】]+)】/);
  if (roleMatch?.[1]) add(roleMatch[1], 2);

  let ascii = "";
  let cjk = "";
  const flushAscii = () => {
    const tok = ascii.toLowerCase();
    ascii = "";
    if (!tok) return;
    for (const p of tok.split(/[-_.+]+/)) {
      if (p.length >= 3 && !ASCII_STOPWORDS.has(p)) add(p, 2);
    }
  };
  const flushCjk = () => {
    const run = cjk;
    cjk = "";
    if (!run) return;
    for (const bg of cjkBigrams(run)) {
      if (!SKILL_NOISE_BIGRAMS.has(bg)) add(bg, 1);
    }
  };

  for (const ch of Array.from(String(desc || ""))) {
    if (ch.codePointAt(0) < 128 && isAsciiTokenChar(ch)) {
      flushCjk();
      ascii += ch;
    } else if (isCJKChar(ch)) {
      flushAscii();
      cjk += ch;
    } else {
      flushAscii();
      flushCjk();
    }
  }
  flushAscii();
  flushCjk();
  return terms;
}

export function loadSkillCatalog(skillsDirs = []) {
  const dirs = (Array.isArray(skillsDirs) ? skillsDirs : [skillsDirs]).filter(Boolean).map((d) => path.resolve(d));
  const key = dirs.join("|");
  if (skillCache.has(key)) return skillCache.get(key);

  const byName = new Map();
  for (const dir of dirs) {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      if (ent.name.startsWith(".")) continue;
      if (ent.isFile() && ent.name.endsWith(".md")) {
        const base = ent.name.replace(/\.md$/i, "");
        if (byName.has(base)) continue;
        const parsed = parseSkillSummary(path.join(dir, ent.name), base);
        if (parsed) byName.set(base, { ...parsed, keywords: extractSkillKeywords(parsed.name, parsed.description) });
      } else if (ent.isDirectory()) {
        const skillMd = path.join(dir, ent.name, "SKILL.md");
        if (byName.has(ent.name) || !fs.existsSync(skillMd)) continue;
        const parsed = parseSkillSummary(skillMd, ent.name);
        if (parsed) byName.set(ent.name, { ...parsed, keywords: extractSkillKeywords(parsed.name, parsed.description) });
      }
    }
  }
  const list = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  skillCache.set(key, list);
  return list;
}

export function clearPreflightCaches() {
  skillCache.clear();
}

export function matchSkillsPreflight(query = "", { skillsDirs = [], limit = 3 } = {}) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return [];
  const defaultDirs = skillsDirs.length
    ? skillsDirs
    : [
        path.join(resolveKbRoot(), "skills"),
        path.join(process.env.DSH_HOME || path.join(os.homedir(), ".dsh"), "redteam", "skills")
      ];
  const catalog = loadSkillCatalog(defaultDirs);
  if (!catalog.length) return [];

  const hits = [];
  for (const item of catalog) {
    let score = 0;
    for (const kw of item.keywords) {
      if (q.includes(kw.text)) score += kw.weight;
    }
    if (score >= 2) {
      hits.push({ name: item.name, description: item.description, path: item.path, score });
    }
  }
  hits.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return hits.slice(0, Math.max(1, Number(limit) || 3));
}

function formatEntryLine(e) {
  const meta = e.component || e.cve || e.category || "";
  const desc = (e.usage || e.description || e.verified_note || "").replace(/\s+/g, " ").trim().slice(0, 72);
  const parts = [`[${e.code}] ${String(e.title || "").slice(0, 80)}`];
  if (meta) parts.push(meta);
  if (desc) parts.push(desc);
  if ((e.hit_count || 0) > 0) parts.push(`复用${e.hit_count}次`);
  return parts.join(" ｜ ");
}

/**
 * 构建一次性注入执行开局的「知识库三极预查 + 技能预查」简报。
 * 无相关命中时返回空字符串，保证普通对话零上下文污染。
 */
export async function buildPreflightBriefing(
  query = "",
  { store = null, root = "", skillsDirs = [], maxAmmo = 3, maxPlaybook = 2, maxNegative = 2, maxSkills = 3 } = {}
) {
  const q = String(query || "").trim();
  if (!q) return { text: "", kbHits: 0, skillHits: 0, tiers: { ammo: [], playbook: [], negative: [] }, skills: [] };

  const kbStore = store || (await openKbStore({ root }).catch(() => null));
  const kbRes = kbStore ? searchKnowledgeTiered(kbStore, { q, limit: 12 }) : { ammo: [], playbook: [], negative: [], items: [] };
  const skills = matchSkillsPreflight(q, { skillsDirs, limit: maxSkills });

  const sections = [];
  if (kbRes.items.length > 0) {
    const lines = [
      `【跨靶标知识预查】命中 ${kbRes.items.length} 条（已验证弹药 ${kbRes.ammo.length} / 方法判据 ${kbRes.playbook.length} / 负面排除卡 ${kbRes.negative.length}）：`
    ];
    if (kbRes.ammo.length > 0) {
      lines.push("▸ 已验证弹药（优先 redteam_poc_get 取全文改用，禁止盲目手搓）：");
      for (const e of kbRes.ammo.slice(0, maxAmmo)) lines.push("  - " + formatEntryLine(e));
    }
    if (kbRes.playbook.length > 0) {
      lines.push("▸ 方法与判据参考：");
      for (const e of kbRes.playbook.slice(0, maxPlaybook)) lines.push("  - " + formatEntryLine(e));
    }
    if (kbRes.negative.length > 0) {
      lines.push("▸ 负面排除卡（已实测证伪，切勿重复踩坑）：");
      for (const e of kbRes.negative.slice(0, maxNegative)) lines.push("  - " + formatEntryLine(e));
    }
    sections.push(lines.join("\n"));
  }

  if (skills.length > 0) {
    const lines = ["【关联技能预查】匹配到以下操作手册（需要时按名称载入或参考）："];
    for (const s of skills) {
      lines.push(`  ▸ ${s.name} —— ${s.description}`);
    }
    sections.push(lines.join("\n"));
  }

  return {
    text: sections.join("\n\n"),
    kbHits: kbRes.items.length,
    skillHits: skills.length,
    tiers: { ammo: kbRes.ammo, playbook: kbRes.playbook, negative: kbRes.negative },
    skills
  };
}
