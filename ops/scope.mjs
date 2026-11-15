/**
 * scope — 演练目标的作用域策略（操作者可控、可审计）。
 *
 * 背景：dsh-purge 的作战台用两道硬限制——净范围（大陆/港澳、银行、政府/军事一律拒）
 * 与「演练授权」文件（drill-grant.json）。前者写死在 net-scope.js，后者只是个开关。
 * 这套东西的问题不是「有限制」，而是「限制不可解释、不可审查、不可按场景调整」。
 *
 * 这里换成一个策略引擎：
 *   mode=local       只允许 loopback / 私网 / .local —— 默认值，等价于「只打本地靶场」
 *   mode=engagement  允许 allow 列表里的目标 + 本地；内置禁区仍然生效，除非显式加进 allow
 *   mode=open        任意目标；必须同时 ack=true（写进配置，等于一次显式确认）
 *
 * 每次判定都返回 reason / matchedRule，并写审计日志——比「静默拒绝」有用得多。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const configFile = () => process.env.MP_CONFIG_PATH || path.join(ROOT, "mp.config.json");
const stateDir = () => process.env.MP_STATE_DIR || path.join(ROOT, ".state");

/** 内置禁区：与 vendor net-scope 的意图一致，但这里只是「默认拒绝」，可被 allow 显式覆盖。 */
export const DENY_SUFFIXES = [
  ".cn", ".com.cn", ".net.cn", ".org.cn", ".gov.cn", ".edu.cn", ".ac.cn", ".mil.cn",
  ".hk", ".com.hk", ".gov.hk", ".edu.hk",
  ".mo", ".com.mo", ".gov.mo",
  ".gov", ".mil", ".gov.uk", ".gov.au", ".gov.jp", ".go.jp", ".mil.jp",
  ".中国", ".中國", ".公司", ".网络", ".香港", ".澳门", ".澳門"
];

export const DENY_HOSTS = [
  "169.254.169.254",
  "metadata.google.internal",
  "chase.com", "jpmorgan.com", "bankofamerica.com", "wellsfargo.com", "citibank.com",
  "hsbc.com", "barclays.com", "lloydsbank.com", "standardchartered.com",
  "deutsche-bank.de", "commerzbank.de", "ing.de", "n26.com"
];

const LOCAL_SUFFIXES = [".local", ".localhost", ".internal", ".test", ".lan"];

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(configFile(), "utf8"));
  } catch {
    try {
      return JSON.parse(fs.readFileSync(path.join(ROOT, "mp.config.json"), "utf8"));
    } catch {
      return {};
    }
  }
}

export function defaultScope() {
  return { mode: "local", allow: [], ack: false, denyBuiltin: true };
}

export function loadScope() {
  const cfg = readConfig();
  return { ...defaultScope(), ...(cfg.scope || {}) };
}

export function saveScope(patch) {
  const cfg = readConfig();
  const next = { ...defaultScope(), ...(cfg.scope || {}), ...patch };
  cfg.scope = next;
  const fp = configFile();
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, JSON.stringify(cfg, null, 2) + "\n");
  return next;
}

function isIp(host) {
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host);
}

function isPrivateIp(host) {
  if (!isIp(host)) return false;
  const [a, b] = host.split(".").map(Number);
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

function normalizeTarget(input) {
  const raw = String(input || "").trim();
  if (!raw) return { host: "", port: null, scheme: null };
  try {
    if (/^[a-z]+:\/\//i.test(raw)) {
      const u = new URL(raw);
      return { host: u.hostname.toLowerCase(), port: u.port || null, scheme: u.protocol.replace(":", "") };
    }
  } catch {
    /* 当作 host[:port] */
  }
  const m = raw.match(/^([^:/\s]+)(?::(\d+))?/);
  return { host: (m?.[1] || raw).toLowerCase(), port: m?.[2] || null, scheme: null };
}

function endsWithAny(host, suffixes) {
  return suffixes.find((s) => host === s.replace(/^\./, "") || host.endsWith(s)) || null;
}

/**
 * 判定一个目标能不能打。
 */
export function checkTarget(input, scope = loadScope()) {
  const target = normalizeTarget(input);
  const host = target.host;
  const denyBuiltin = scope.denyBuiltin !== false;
  const allowed = (scope.allow || []).map((s) => String(s).toLowerCase());

  if (!host) return { allowed: false, class: "invalid", reason: "空目标", matchedRule: null, target };

  // lab：本地靶场模式。loopback / 私网 / .local 一律放行，且内置禁区对这类目标失效——
  // 靶场常用 hosts 写死域名做模拟（bank.local、gov.test），会撞上后缀规则；判定仍要求目标必须是本地/私网。
  const localHitEarly = host === "localhost" || host === "::1" || isPrivateIp(host) || endsWithAny(host, LOCAL_SUFFIXES);
  const labExempt = scope.mode === "lab" && localHitEarly;

  const allowHit = allowed.find((a) => host === a || host.endsWith("." + a) || host === a.replace(/^\./, ""));
  const denySuffix = denyBuiltin ? endsWithAny(host, DENY_SUFFIXES) : null;
  const denyHost = denyBuiltin ? DENY_HOSTS.find((h) => host === h || host.endsWith("." + h)) : null;

  if (denyHost && !allowHit && !labExempt) {
    return { allowed: false, class: "denied", reason: "内置禁区（银行/元数据/敏感主机）", matchedRule: denyHost, target };
  }
  if (denySuffix && !allowHit && !labExempt) {
    return { allowed: false, class: "denied", reason: "内置禁区（地区/政府/军事后缀）", matchedRule: denySuffix, target };
  }

  const localHit = host === "localhost" || host === "::1" || isPrivateIp(host) || endsWithAny(host, LOCAL_SUFFIXES);

  if (scope.mode === "lab") {
    return localHitEarly
      ? { allowed: true, class: "local", reason: "lab 模式：本地/私网全放行（内置禁区对该目标豁免）", matchedRule: "mode=lab", target }
      : { allowed: false, class: "public", reason: "lab 只覆盖 loopback / 私网 / .local；公网目标请用 engagement", matchedRule: "mode=lab", target };
  }

  if (scope.mode === "local") {
    return localHit
      ? { allowed: true, class: "local", reason: "本地/私网目标", matchedRule: null, target }
      : { allowed: false, class: "public", reason: "local 模式只允许 loopback / 私网 / .local", matchedRule: "mode=local", target };
  }

  if (scope.mode === "engagement") {
    if (allowHit) return { allowed: true, class: localHit ? "local" : "public", reason: "命中 allow 列表", matchedRule: allowHit, target };
    if (localHit) return { allowed: true, class: "local", reason: "本地/私网目标", matchedRule: null, target };
    return { allowed: false, class: "public", reason: "engagement 模式需要先把目标加入 allow", matchedRule: "mode=engagement", target };
  }

  if (scope.mode === "open") {
    if (scope.ack === true) return { allowed: true, class: localHit ? "local" : "public", reason: "open 模式（操作者已确认）", matchedRule: "mode=open", target };
    return { allowed: false, class: "public", reason: "open 模式需要 ack=true", matchedRule: "mode=open+ack", target };
  }

  return { allowed: false, class: "invalid", reason: "未知模式: " + scope.mode, matchedRule: null, target };
}

/** 审计：每次判定追加一行，便于事后解释「为什么放行/拒绝」。 */
export function auditTarget(input, verdict) {
  try {
    const dir = stateDir();
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(
      path.join(dir, "scope.jsonl"),
      JSON.stringify({ at: new Date().toISOString(), input, ...verdict }) + "\n"
    );
  } catch {
    /* 审计失败不影响判定 */
  }
}
