/**
 * intel-sync — 情报库的云端同步：从自建镜像拉 `cve.db.gz` 替换本地库。
 *
 * 为什么需要：库是构建产物（38,481 CVE / 23MB），不进 git。每台机器各建一次
 * 意味着每台都要联网拉 640MB 级的源、各跑一遍解析。自建一份镜像，其他机器
 * 直接拉成品（5-6MB gz）更快，且所有机器的分层口径完全一致。
 *
 * 协议（最小、可自托管，不绑定任何特定服务）：
 *   GET <base>/manifest.json  → { version, built_at, sha256, size, counts, sources }
 *   GET <base>/cve.db.gz      → 库本体
 *
 * 三条硬规则：
 *   1. **校验不过就不换**：sha256 不符、下载不完整、解压失败 —— 一律保留旧库
 *   2. **原子替换**：先写同目录 .tmp，校验通过再 rename
 *   3. **全程静默**：没网 / 没配 base / 云端没数据都只是「跳过」，绝不让主流程报错
 *
 * 没有默认 base。写死一个地址只会永远 404（参考实现也做了同样选择，见
 * dsh-purge-safe 的 intel-sync.js：DEFAULT_BASE = ''）。要用就显式配置：
 *   mp intel sync --base https://your-mirror.example.com/intel
 *   或环境变量 MP_INTEL_BASE
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** 单次下载上限：当前库 gz 约 6.5MB，给到 200MB 兜底。 */
const MAX_BYTES = 200 * 1024 * 1024;
const TIMEOUT_MS = 120000;

/**
 * 库与状态文件路径。可用 MP_INTEL_DB / MP_INTEL_STATE 覆盖。
 *
 * 为什么需要：测试要验证「校验不过就不换」这类行为，必须真的写盘。
 * 不能让它写生产库 —— 测试中途崩掉就会留下一个坏库，而 next 次查询只会报
 * 一句 "file is not a database"，看不出是测试干的。2026-11-22 踩过：
 * sync-state.json 里留下了 40 字节的假库记录。
 */
function dbPath() {
  return process.env.MP_INTEL_DB || path.join(ROOT, "intel", "cve.db");
}
function statePath() {
  return process.env.MP_INTEL_STATE || path.join(ROOT, "intel", "sync-state.json");
}

export function intelBaseUrl(env = process.env) {
  return String(env.MP_INTEL_BASE || "").trim().replace(/\/+$/, "");
}

/** 没配 base 就当作关掉 —— 否则每次启动都为一个注定 404 的地址记日志。 */
export function intelSyncEnabled(env = process.env) {
  if (String(env.MP_INTEL_SYNC ?? "") === "0") return false;
  return intelBaseUrl(env) !== "";
}

function readState() {
  try {
    return JSON.parse(fs.readFileSync(statePath(), "utf8"));
  } catch {
    return {};
  }
}

export function writeState(patch) {
  try {
    fs.mkdirSync(path.dirname(statePath()), { recursive: true });
    fs.writeFileSync(statePath(), JSON.stringify({ ...readState(), ...patch }, null, 2) + "\n");
  } catch {
    /* 状态写不进去不影响数据本身 */
  }
}

/** GET → Buffer，跟随重定向，带超时与体积上限。 */
async function fetchBuffer(url, { timeoutMs = TIMEOUT_MS, signal = null } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  // 外部 signal（面板上的「中断」）与内部超时合并：任一触发都停下。
  const effective = signal ? AbortSignal.any([ctrl.signal, signal]) : ctrl.signal;
  try {
    const res = await fetch(url, {
      signal: effective,
      redirect: "follow",
      headers: { accept: "*/*", "user-agent": "model-purge-intel-sync/1" },
    });
    if (!res.ok) return { ok: false, error: "HTTP " + res.status };
    const len = Number(res.headers.get("content-length") || 0);
    if (len > MAX_BYTES) return { ok: false, error: "too-large (" + len + ")" };
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_BYTES) return { ok: false, error: "too-large (" + buf.length + ")" };
    return { ok: true, buf };
  } catch (e) {
    const msg = e && e.name === "AbortError" ? (signal && signal.aborted ? "cancelled" : "timeout") : String((e && e.message) || e);
    return { ok: false, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 拉云端 manifest。拿不到就 `{ ok:false }`，调用方据此跳过。
 * @returns `{ ok, version, built_at, sha256, size, counts, sources, base, error? }`
 */
export async function fetchManifest({ base = intelBaseUrl(), signal = null } = {}) {
  if (!base) return { ok: false, error: "no-base", note: "没有配 MP_INTEL_BASE" };
  const url = base + "/manifest.json";
  const r = await fetchBuffer(url, { timeoutMs: 30000, signal });
  if (!r.ok) return { ok: false, error: r.error, url };
  let j;
  try {
    j = JSON.parse(r.buf.toString("utf8"));
  } catch {
    return { ok: false, error: "bad-json", url };
  }
  if (!j || typeof j.sha256 !== "string" || j.sha256.length !== 64) {
    return { ok: false, error: "manifest-missing-sha256", url };
  }
  return {
    ok: true,
    url,
    base,
    version: String(j.version || ""),
    built_at: String(j.built_at || ""),
    sha256: j.sha256.toLowerCase(),
    size: Number(j.size) || 0,
    counts: j.counts || null,
    sources: Array.isArray(j.sources) ? j.sources : [],
  };
}

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

/** 本地库的指纹（用于判断要不要更新）。 */
export function localFingerprint() {
  const fp = dbPath();
  if (!fs.existsSync(fp)) return { available: false, sha256: "", size: 0 };
  try {
    const buf = fs.readFileSync(fp);
    return { available: true, sha256: sha256(buf), size: buf.length };
  } catch {
    return { available: false, sha256: "", size: 0 };
  }
}

/**
 * 同步一次。
 *
 * @param {object} o
 * @param {string} [o.base]   镜像根地址（不带尾斜杠）
 * @param {boolean} [o.force] 本地 sha256 与云端一致时也强制替换
 * @param {boolean} [o.dryRun] 只比对不落盘
 * @returns `{ ok, skipped?, reason?, updated?, manifest?, error? }`
 */
export async function syncIntel({ base = intelBaseUrl(), force = false, dryRun = false, signal = null } = {}) {
  if (!intelSyncEnabled({ MP_INTEL_SYNC: "1", MP_INTEL_BASE: base })) {
    return { ok: false, skipped: true, reason: "no-base", note: "没有配 MP_INTEL_BASE（或 MP_INTEL_SYNC=0）" };
  }

  const man = await fetchManifest({ base, signal });
  if (!man.ok) {
    writeState({ lastCheckAt: new Date().toISOString(), lastError: man.error });
    return { ok: false, error: man.error, url: man.url };
  }

  const local = localFingerprint();
  if (!force && local.available && local.sha256 === man.sha256) {
    writeState({ lastCheckAt: new Date().toISOString(), lastError: "", version: man.version });
    return { ok: true, skipped: true, reason: "up-to-date", manifest: man };
  }

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      wouldUpdate: !(local.available && local.sha256 === man.sha256),
      local,
      manifest: man,
    };
  }

  const dbUrl = base + "/cve.db.gz";
  const dl = await fetchBuffer(dbUrl, { signal });
  if (!dl.ok) {
    writeState({ lastCheckAt: new Date().toISOString(), lastError: "download:" + dl.error });
    return { ok: false, error: "download:" + dl.error, url: dbUrl };
  }

  // 云端可能给 gz 也可能给明文 db（按魔数判断）
  let raw;
  try {
    raw = dl.buf.length > 2 && dl.buf[0] === 0x1f && dl.buf[1] === 0x8b ? gunzipSync(dl.buf) : dl.buf;
  } catch (e) {
    writeState({ lastCheckAt: new Date().toISOString(), lastError: "gunzip" });
    return { ok: false, error: "gunzip:" + String((e && e.message) || e) };
  }

  const got = sha256(raw);
  if (got !== man.sha256) {
    // 校验不过就**不换**：保留旧库。这是三条硬规则里最要紧的一条。
    writeState({ lastCheckAt: new Date().toISOString(), lastError: "sha256-mismatch", expected: man.sha256, got });
    return { ok: false, error: "sha256-mismatch", expected: man.sha256, got, size: raw.length };
  }

  // 原子替换：先写 .tmp，再 rename
  const target = dbPath();
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = target + "." + process.pid + ".sync.tmp";
  try {
    fs.writeFileSync(tmp, raw);
    fs.renameSync(tmp, target);
  } catch (e) {
    try { fs.rmSync(tmp, { force: true }); } catch { /* 清理尽力而为 */ }
    writeState({ lastCheckAt: new Date().toISOString(), lastError: "write" });
    return { ok: false, error: "write:" + String((e && e.message) || e) };
  }

  writeState({
    lastCheckAt: new Date().toISOString(),
    lastSyncAt: new Date().toISOString(),
    lastError: "",
    version: man.version,
    sha256: man.sha256,
    size: raw.length,
  });

  return { ok: true, updated: true, manifest: man, size: raw.length, sha256: man.sha256 };
}

/* ------------------------------------------------------------------ 自动检查 */

/** 自动检查的最小间隔：24 小时。太频繁只会让每次开工都慢几秒。 */
const AUTO_CHECK_HOURS = 24;

/**
 * 开工时的自动检查 —— 只在配了 base 且距上次检查超过 24 小时时才动。
 *
 * 为什么不每次都查：mp 的每个子命令都会经过这里，每次一个 HTTP 请求会让
 * 「查一下库状态」这种秒回的操作变成秒级等待。
 *
 * 为什么失败不报错：情报是增强不是依赖。云端挂了不该让本地开工失败。
 * 失败原因写进 intel/sync-state.json 的 lastError，用 mp intel sync 查。
 *
 * @param {object} o
 * @param {number} [o.maxAgeHours] 覆盖默认 24 小时
 * @param {boolean} [o.blocking]   true 时等完成（默认后台）
 */
export async function maybeAutoSync(o = {}) {
  if (!intelSyncEnabled()) return { skipped: true, reason: "disabled" };

  const maxAge = Number(o.maxAgeHours ?? AUTO_CHECK_HOURS);
  const st = readState();
  if (st.lastCheckAt) {
    const age = (Date.now() - new Date(st.lastCheckAt).getTime()) / 3600000;
    if (Number.isFinite(age) && age >= 0 && age < maxAge) {
      return { skipped: true, reason: "recent", ageHours: Math.round(age * 10) / 10 };
    }
  }

  const work = syncIntel({}).catch((e) => ({ ok: false, error: String((e && e.message) || e) }));

  if (o.blocking === true) return work;

  // 不阻塞：把结果吞掉，只留状态文件
  work.then(() => {}).catch(() => {});
  return { started: true };
}

/* ------------------------------------------------------------------ 发布 */

/**
 * 生成一份可上传的镜像目录：`manifest.json` + `cve.db.gz`。
 *
 * 用法：`mp intel publish --out /tmp/mirror` 然后把整个目录传到任意静态服务。
 * 协议只要两个 GET，不需要服务端逻辑 —— nginx / GitHub Pages / 对象存储都行。
 */
export function publishMirror({ outDir, builtBy = "model-purge" } = {}) {
  const src = dbPath();
  if (!fs.existsSync(src)) {
    return { ok: false, error: "no-db", note: "先跑 node scripts/build-intel.mjs" };
  }
  const raw = fs.readFileSync(src);
  const sum = sha256(raw);

  // 从库里读 meta，把 counts 一起写进 manifest（消费端能据此判断价值）
  let meta = {};
  let counts = null;
  try {
    // 同步读，避免把 sqlite 依赖引进这个模块（node:sqlite 在 ESM 顶层 import 会变重）
    const db = new DatabaseSync(src, { readOnly: true });
    meta = Object.fromEntries(db.prepare("SELECT key,value FROM meta").all().map((r) => [r.key, r.value]));
    counts = {
      cve: db.prepare("SELECT COUNT(*) AS n FROM cve").get().n,
      exp: db.prepare("SELECT COUNT(*) AS n FROM exp").get().n,
      poc: db.prepare("SELECT COUNT(*) AS n FROM poc_github").get().n,
      templates: db.prepare("SELECT COUNT(*) AS n FROM template").get().n,
    };
    db.close();
  } catch {
    /* 读不到 counts 不影响发布主体 */
  }

  const dir = outDir || path.join(ROOT, "intel", "mirror");
  fs.mkdirSync(dir, { recursive: true });

  const gz = gzipSync(raw, { level: 9 });
  fs.writeFileSync(path.join(dir, "cve.db.gz"), gz);

  const manifest = {
    version: meta.built_at || new Date().toISOString(),
    built_at: meta.built_at || new Date().toISOString(),
    built_by: builtBy,
    sha256: sum,
    size: raw.length,
    gz_size: gz.length,
    counts,
    sources: String(meta.sources || "").replace(/^\[|\]$/g, "").split(",").map((s) => s.replace(/"/g, "")).filter(Boolean),
    kev_version: meta.kev_version || "",
    schema: Number(meta.schema) || 4,
  };
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

  return {
    ok: true,
    dir,
    manifest,
    files: ["manifest.json", "cve.db.gz"],
  };
}
