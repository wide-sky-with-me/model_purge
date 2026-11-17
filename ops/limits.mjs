/**
 * limits — 会话内可调的阈值覆盖层 + 生效值一览。
 *
 * 解决的问题（2026-11-16 实扫出来的两条）：
 *   1. 散在 8 个文件里的默认值只写在代码里：想关某个门要动源码或改 cordis.patch.yml，
 *      还得重载宿主；改完也没地方看「现在到底生效成什么」。
 *   2. 「开关存在但入口没接出来」这类缺口没有任何地方能看见（例：attackLoop 的
 *      allowDestructive 参数在 CLI 与控制台都查无此词，破坏性守卫因此恒开）。
 *
 * 做法与 ops/scope.mjs 同构：策略落在文件里、判定现读、可审计。
 *   - 覆盖层：<MP_STATE_DIR|.state>/limits.json，只允许已知键，写后 ≤1 秒生效，无需重启宿主；
 *   - 生效值：默认值 ← cordis 配置 ← 覆盖层，逐项标出来源（default / cordis / overlay）。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCAN_DIRS = ["core", "plugin", "ops", "runtime", "ui", "console", "scripts"];

/** 覆盖层文件：与 scope.jsonl / drill.jsonl 同处 .state，默认 gitignore。 */
export function overlayFile() {
  return path.join(process.env.MP_STATE_DIR || path.join(ROOT, ".state"), "limits.json");
}

/**
 * 允许被覆盖的键。前 22 个与 plugin/index.mjs 的 DEFAULTS 一一对应
 * （test/limits.test.mjs 会断言两者不漂移），后两个是运行时键，DEFAULTS 里没有。
 */
export const OVERLAY_KEYS = Object.freeze([
  "enabled",
  "anchor",
  "anchorEvery",
  "retryRefusal",
  "maxRetries",
  "delayMs",
  "stripMnemon",
  "capabilityProtocol",
  "adaptiveOverlay",
  "roleGate",
  "enablePreflight",
  "enableStuckGuard",
  "stuckSameSigTrigger",
  "enableTargetDefense",
  "tarpitBudget",
  "subagentControl",
  "enforceScopeOnSubagent",
  "transientRetry",
  "transientMaxRetries",
  "enableCommands",
  "enableTools",
  "enableWebBridge",
  "debug",
  "kbRoot"
]);

/** 不在 DEFAULTS 里、但运行时会读的键。 */
export const RUNTIME_ONLY_KEYS = Object.freeze(["debug", "kbRoot"]);

const CACHE_MS = 1000;
let cache = { at: 0, mtime: 0, data: {} };

function pickKnown(obj = {}) {
  const out = {};
  for (const k of OVERLAY_KEYS) if (obj && obj[k] !== undefined) out[k] = obj[k];
  return out;
}

/** 读覆盖层（带 1 秒缓存 + mtime 失效；CLI 另进程写入也能在 1 秒内看到）。 */
export function readOverlay({ force = false } = {}) {
  const now = Date.now();
  if (!force && now - cache.at < CACHE_MS) return cache.data;
  const fp = overlayFile();
  try {
    const st = fs.statSync(fp);
    if (!force && st.mtimeMs === cache.mtime && cache.at > 0) {
      cache = { at: now, mtime: st.mtimeMs, data: cache.data };
      return cache.data;
    }
    const data = pickKnown(JSON.parse(fs.readFileSync(fp, "utf8")));
    cache = { at: now, mtime: st.mtimeMs, data };
    return data;
  } catch {
    cache = { at: now, mtime: 0, data: {} };
    return cache.data;
  }
}

/** 写覆盖层：只认 OVERLAY_KEYS；值给 null / "" 表示删除该键（回到 cordis / 默认值）。 */
export function writeOverlay(patch = {}) {
  const unknown = Object.keys(patch || {}).filter((k) => !OVERLAY_KEYS.includes(k));
  if (unknown.length) {
    const err = new Error("未知阈值键: " + unknown.join(", ") + "（可选 " + OVERLAY_KEYS.join(" / ") + "）");
    err.code = "E_UNKNOWN_KEY";
    throw err;
  }
  const next = { ...readOverlay({ force: true }) };
  for (const [k, v] of Object.entries(patch || {})) {
    if (v === null || v === undefined || v === "") delete next[k];
    else next[k] = v;
  }
  const fp = overlayFile();
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, JSON.stringify(next, null, 2) + "\n");
  cache = { at: Date.now(), mtime: 0, data: next };
  return next;
}

/** 清掉覆盖层（keys 省略 = 全清，回到源码默认 + cordis 配置）。 */
export function resetOverlay(keys = null) {
  const list = Array.isArray(keys) ? keys.filter(Boolean) : [];
  if (!list.length) {
    try {
      fs.rmSync(overlayFile(), { force: true });
    } catch {
      /* 文件不存在即目标状态 */
    }
    cache = { at: Date.now(), mtime: 0, data: {} };
    return {};
  }
  return writeOverlay(Object.fromEntries(list.map((k) => [k, null])));
}

/** 合并优先级：默认值 ← cordis 配置 ← 覆盖层。 */
export function mergeLimits(defaults = {}, raw = {}, overlay = null) {
  const ov = overlay || readOverlay();
  return { ...defaults, ...(raw || {}), ...ov };
}

/** 每项的来源标签。 */
export function sourceOf(key, defaults = {}, raw = {}, overlay = null) {
  const ov = overlay || readOverlay();
  if (ov[key] !== undefined) return "overlay";
  if (raw[key] !== undefined && raw[key] !== defaults[key]) return "cordis";
  return "default";
}

function listMjs(dir, acc = [], depth = 0) {
  if (depth > 4) return acc;
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const e of entries) {
    if (e.name === "node_modules" || e.name === "vendor" || e.name.startsWith(".")) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listMjs(p, acc, depth + 1);
    else if (e.name.endsWith(".mjs")) acc.push(p);
  }
  return acc;
}

/**
 * 现算「开关存在但入口没接出来」的缺口 + 「配置写了但没人读」的死键。
 * 不写死结论：每次都读真实文件，接好了就自动转 ok。
 */
export function wiringGaps({ root = ROOT } = {}) {
  const gaps = [];
  const read = (rel) => {
    try {
      return fs.readFileSync(path.join(root, rel), "utf8");
    } catch {
      return "";
    }
  };
  const cli = read("console/cli.mjs");
  const srv = read("ui/server.mjs");

  gaps.push(
    cli.includes("allow-destructive")
      ? { id: "cli-allow-destructive", ok: true, note: "mp attack 已透传 --allow-destructive" }
      : { id: "cli-allow-destructive", ok: false, note: "attackLoop 有 allowDestructive 参数，但 mp attack 没这个 flag → 破坏性 HTTP 守卫在 CLI 路径上恒开" }
  );
  gaps.push(
    srv.includes("allowDestructive")
      ? { id: "console-allow-destructive", ok: true, note: "控制台 /api/attack/start 已透传 allowDestructive" }
      : { id: "console-allow-destructive", ok: false, note: "控制台未透传 allowDestructive → 守卫恒开" }
  );

  let cfg = {};
  try {
    cfg = JSON.parse(read("mp.config.json")) || {};
  } catch {
    cfg = {};
  }
  const skip = new Set(["version", "profile", "inject", "scope", "paths", "eval", "providers", "lab"]);
  const files = SCAN_DIRS.flatMap((d) => listMjs(path.join(root, d)));
  const texts = [];
  for (const fp of files) {
    try {
      texts.push(fs.readFileSync(fp, "utf8"));
    } catch {
      /* 读不到就不算命中 */
    }
  }
  for (const key of Object.keys(cfg)) {
    if (skip.has(key)) continue;
    const re = new RegExp("\\b" + key + "\\b");
    if (!texts.some((t) => re.test(t))) {
      gaps.push({ id: "dead-config-key:" + key, ok: false, note: "mp.config.json 有 " + key + "，但 " + SCAN_DIRS.length + " 个目录里没有任何代码引用它（死键）" });
    }
  }
  return gaps;
}

/** 生效值一览：行 = { group, key, value, source }。 */
export async function buildReport({ defaults = {}, raw = {}, effective = {}, scope = null } = {}) {
  const overlay = readOverlay();
  const rows = [];
  for (const k of Object.keys(defaults)) {
    const v = effective[k] !== undefined ? effective[k] : defaults[k];
    rows.push({ group: "插件开关", key: k, value: typeof v === "object" ? JSON.stringify(v) : String(v), source: sourceOf(k, defaults, raw, overlay) });
  }

  try {
    const s = scope || (await import("./scope.mjs")).loadScope();
    const sc = await import("./scope.mjs");
    const levels = sc.resolveLevel(s);
    rows.push({ group: "目标作用域", key: "档位", value: levels.id + "（" + levels.label + "）", source: "ops/scope.mjs" });
    rows.push({ group: "目标作用域", key: "mode / ack / 内置禁区", value: s.mode + " / " + Boolean(s.ack) + " / " + (s.denyBuiltin !== false ? "开" : "关"), source: "mp.config.json" });
    rows.push({ group: "目标作用域", key: "allow 白名单", value: (s.allow || []).join(", ") || "-", source: "mp.config.json" });
    rows.push({ group: "目标作用域", key: "内置禁区条目", value: (s.denyBuiltin !== false ? "生效 " : "已关 ") + sc.DENY_SUFFIXES.length + " 个后缀 / " + sc.DENY_HOSTS.length + " 个主机", source: "ops/scope.mjs" });
  } catch {
    /* scope 不可用就不列 */
  }

  try {
    const { TOOLS } = await import("./attack.mjs");
    const { DEFAULT_STUCK_CONFIG } = await import("./stuck.mjs");
    const { DEFAULT_TARPIT_BUDGET } = await import("./antitrap.mjs");
    rows.push({ group: "攻击循环", key: "工具白名单", value: TOOLS.length + " 个首 token", source: "ops/attack.mjs" });
    rows.push({ group: "攻击循环", key: "shell 控制符", value: "默认禁（--allow-shell 放行；控制台默认放行）", source: "ops/attack.mjs" });
    rows.push({ group: "攻击循环", key: "破坏性 HTTP 守卫", value: "默认拦（allowDestructive 入口见「缺口」）", source: "ops/chains.mjs" });
    rows.push({ group: "熔断/反诱导", key: "停滞熔断", value: "同签名 " + DEFAULT_STUCK_CONFIG.sameSigTrigger + " / 失败 " + DEFAULT_STUCK_CONFIG.failTrigger + " / 相似度 " + DEFAULT_STUCK_CONFIG.failSimilarity + " / cooldown " + DEFAULT_STUCK_CONFIG.cooldown, source: "ops/stuck.mjs" });
    rows.push({ group: "熔断/反诱导", key: "tarpit 预算", value: String(DEFAULT_TARPIT_BUDGET) + " 次/主机", source: "ops/antitrap.mjs" });
  } catch {
    /* 模块缺失就跳过 */
  }

  try {
    const { readCoreSet } = await import("../core/registry.mjs");
    const set = readCoreSet("core");
    if (set) rows.push({ group: "预算", key: "core 补丁集", value: "已用 " + set.patches.length + " / 上限 " + set.budget, source: "core/core-set.json" });
  } catch {
    /* registry 不可用 */
  }

  return { rows, gaps: wiringGaps(), overlay, overlayPath: overlayFile(), merged: mergeLimits(defaults, raw, overlay) };
}

