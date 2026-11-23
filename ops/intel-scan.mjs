/**
 * intel-scan — 把模板库变成「对目标跑一遍」的能力。
 *
 * 为什么单独一层：`ops/intel.mjs` 只回答「有什么」，它不碰网络。
 * 而装了 nuclei + 14k 模板之后，最有价值的动作是：**拿这个目标的指纹，
 * 挑出与之相关的那几十个模板，跑一遍，看哪些成立**。
 *
 * 三层筛选，从宽到窄：
 *   1. 按产品（指纹给出的 apache/tomcat）→ templatesOfProduct
 *   2. 按 CVE 号（本地库里该产品有武器的那些）→ templatesOfCve
 *   3. 按严重度 / KEV 标记过一遍
 *
 * 与攻击循环的区别：attackLoop 是「模型每步出一条命令」，慢且受上下文限制。
 * 这里是一次性批量核验，产出的是**结构化发现**，可以直接回填靶标库。
 *
 * 边界：
 *   - 目标必须过 `checkTarget`（scope 引擎），不过就拒绝，不生成命令
 *   - 默认 dry-run，`confirm: true` 才真跑
 *   - 强制 `-disable-update-check`：nuclei 默认每次启动可能联网检查更新，
 *     在离线/受限环境里会卡住
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkTarget } from "./scope.mjs";
import { upsertFindings, refreshHitIndex } from "./assets.mjs";
import { templatesOfProduct, templatesOfCve, cvesOfProduct, searchTemplates, cveDbStatus } from "./intel.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * OAST 配置的第三级来源：本地文件 intel/oast.json。
 *
 * 解析顺序 flag > 环境变量 > 文件。为什么需要文件：自建实例的 server/token 是长期资产，
 * 只放 shell 环境变量意味着换个终端就丢，丢了就回落到 nuclei 默认的公共 interactsh
 * （oast.pro/fun/live/site 共享池），等于把目标地址发给第三方。写进文件后
 * mp intel scan --oast 才是真正「不出网」的用法。
 */
export function oastConfigPath() {
  return process.env.MP_OAST_CONFIG || path.join(ROOT, "intel", "oast.json");
}

export function readOastConfig() {
  const fp = oastConfigPath();
  let text;
  try {
    text = fs.readFileSync(fp, "utf8");
  } catch (e) {
    if (e.code === "ENOENT") return { server: "", token: "", path: fp, found: false };
    throw e;
  }
  // 文件存在但坏了就抛：静默当作「没配」会让调用方悄悄回落到公共池。
  const j = JSON.parse(text);
  // ssh / key / unit 是 rotate 用的远端信息；老文件里没有就是空串。
  return {
    server: String(j.server || ""),
    token: String(j.token || ""),
    ssh: String(j.ssh || ""),
    key: String(j.key || ""),
    unit: String(j.unit || ""),
    path: fp,
    found: true,
  };
}

export function writeOastConfig({ server = "", token = "", ssh = "", key = "", unit = "" } = {}) {
  const fp = oastConfigPath();
  const out = {};
  // 空值不落盘：文件里只留真的有内容的字段，读的时候缺省就是空串。
  for (const [k, v] of Object.entries({ server, token, ssh, key, unit })) {
    if (String(v) !== "") out[k] = String(v);
  }
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, JSON.stringify(out, null, 2) + "\n", { mode: 0o600 });
  return { ok: true, path: fp };
}

/** 只改给定字段，其余保留。mp intel oast set 用它，避免改 server 时把 ssh 配置冲掉。 */
export function updateOastConfig(patch = {}) {
  const cur = readOastConfig();
  const next = { server: cur.server, token: cur.token, ssh: cur.ssh, key: cur.key, unit: cur.unit };
  for (const k of ["server", "token", "ssh", "key", "unit"]) {
    if (patch[k] !== undefined) next[k] = String(patch[k]);
  }
  return writeOastConfig(next);
}

export function resolveOast({ server = "", token = "", ssh = "", key = "", unit = "" } = {}) {
  const file = readOastConfig();
  const envServer = process.env.MP_OAST_SERVER || "";
  const envToken = process.env.MP_OAST_TOKEN || "";
  return {
    server: server || envServer || file.server || "",
    token: token || envToken || file.token || "",
    // 远端信息只从文件/参数来（没有对应的 env）
    ssh: ssh || file.ssh || process.env.MP_OAST_SSH || "",
    key: key || file.key || process.env.MP_OAST_SSH_KEY || "",
    unit: unit || file.unit || process.env.MP_OAST_UNIT || "",
    source: server ? "flag" : envServer ? "env" : file.server ? "file" : "none",
    path: file.path,
  };
}

/** 默认模板目录；与 scripts/fetch-templates.sh 的默认值一致。 */
export function templatesDir() {
  return process.env.MP_NUCLEI_TEMPLATES || path.join(os.homedir(), "nuclei-templates");
}

export function nucleiBin() {
  return process.env.MP_NUCLEI_BIN || "nuclei";
}

const SEV_RANK = { critical: 0, high: 1, medium: 2, low: 3, info: 4, unknown: 5 };

function sevRank(s) {
  return SEV_RANK[String(s || "").toLowerCase()] ?? 5;
}

/**
 * 规划一次扫描：挑模板，不执行。
 *
 * @param {object} o
 * @param {string} o.target   目标 URL / host
 * @param {string[]} [o.products] 指纹产品名（apache/tomcat/...）。省略则从目标串推断。
 * @param {string[]} [o.cves]  指定 CVE 号（精确）
 * @param {string} [o.tags]   按标签选（逗号分隔，如 "tech" / "exposure,default-login"）
 * @param {string} [o.q]      按模板名/ID 模糊匹配
 * @param {string} [o.severity] 只要这些严重度（逗号分隔，如 "critical,high"）
 * @param {boolean} [o.kevOnly] 只要 KEV 标记的模板
 * @param {number} [o.limit]   最多几个模板（默认 40，防一次跑几千个）
 * @returns `{ ok, reason?, verdict?, templates, counts }`
 */
export async function planScan(o = {}) {
  const verdict = checkTarget(String(o.target || ""));
  if (!verdict.allowed) {
    return { ok: false, reason: "out-of-scope", verdict, templates: [], counts: {} };
  }

  const dbSt = await cveDbStatus();
  if (!dbSt.available) {
    return { ok: false, reason: "no-db", note: "先跑 node scripts/build-intel.mjs", verdict, templates: [], counts: {} };
  }

  const sevWant = String(o.severity || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const limit = Math.min(Math.max(1, Number(o.limit) || 40), 500);

  const picked = new Map(); // id → { id, path, severity, ... }
  const add = (t) => {
    if (!t || !t.id) return;
    if (picked.has(t.id)) return;
    if (sevWant.length > 0 && !sevWant.includes(String(t.severity || "").toLowerCase())) return;
    if (o.kevOnly === true && !String(t.tags || "").includes("kev")) return;
    // 没开 --oast 时会带 -no-interactsh，依赖 {{interactsh-url}} 的模板会直接报
    // "unresolved variables" 且一次请求都不发。按 uses_oast 字段判定而不是标签：
    // 实测 625 个模板用 interactsh-url，只有 408 个带 oast 标签，按标签会漏 217 个。
    if (o.oast !== true && (t.uses_oast === 1 || t.uses_oast === true)) return;
    if (!t.path) return;
    picked.set(t.id, t);
  };

  const cves = Array.isArray(o.cves) ? o.cves.filter(Boolean) : [];
  const products = Array.isArray(o.products) ? o.products.filter(Boolean) : [];

  /**
   * DAST 模式：只选 dast 目录 / dast 标签的模板。
   *
   * 为什么单独一档而不是「顺便也跑」：DAST 模板会**主动往参数里注入攻击载荷**
   * （SQL 拼接、XSS、命令注入……）。它比「发一个 GET 看 banner」重得多，
   * 可能触发目标的 WAF、写入日志、在少数实现里造成副作用。
   * 所以它必须是与普通探测分开的显式选择。
   */
  if (o.dast === true) {
    const r = await searchTemplates({ tags: "dast", q: o.q, limit: 500, excludeOast: o.oast !== true }).catch(() => ({ items: [] }));
    for (const t of r.items || []) add(t);
  }

  // 0) 横切分类：技术指纹（tech）、暴露面（exposure）、默认口令（default-login）
  //    这些不挂在具体产品上，只能按标签选。
  if (o.tags || o.q) {
    const r = await searchTemplates({ tags: o.tags, q: o.q, limit: 500, excludeOast: o.oast !== true }).catch(() => ({ items: [] }));
    for (const t of r.items || []) add(t);
  }

  // 1) 精确 CVE
  for (const c of cves) {
    const r = await templatesOfCve(c);
    for (const t of r.items || []) add(t);
  }

  // 2) 按产品（先看该产品有武器的 CVE，再取其模板；模板本身带 product 的也直接收）
  for (const p of products) {
    const cveHit = await cvesOfProduct(p, 40).catch(() => ({ items: [] }));
    const armed = (cveHit.items || []).filter((x) => x.tplCount > 0);
    for (const it of armed) {
      const r = await templatesOfCve(it.cve);
      for (const t of r.items || []) add(t);
    }
    // 不挂 CVE 的探测/指纹模板（product 字段命中的）
    const byProd = await templatesOfProduct(p, 80).catch(() => ({ items: [] }));
    for (const t of byProd.items || []) add(t);
  }

  const templates = [...picked.values()].sort(
    (a, b) => sevRank(a.severity) - sevRank(b.severity) || String(a.id).localeCompare(String(b.id))
  );

  const bySev = {};
  for (const t of templates) bySev[t.severity || "unknown"] = (bySev[t.severity || "unknown"] || 0) + 1;

  /**
   * 统计「因为没开 --oast 而被跳过」的模板。
   *
   * 为什么要报出来：这些是盲漏洞模板（SSRF / blind RCE / Log4Shell / Spring4Shell），
   * 不开 OAST 时被过滤掉是**正确的**（跑了也收不到回调），
   * 但静默跳过会让使用者以为已经覆盖全了。实测 31 个，含 3 个 critical。
   */
  const skippedByOast = { count: 0, bySev: {}, ids: [] };
  if (o.oast !== true) {
    const pool = await searchTemplates({
      tags: o.dast === true ? "dast" : o.tags,
      q: o.q,
      limit: 500,
      excludeOast: false,
    }).catch(() => ({ items: [] }));
    const inPlan = new Set(templates.map((t) => t.id));
    for (const t of pool.items || []) {
      const uses = t.uses_oast === 1 || t.uses_oast === true;
      if (!uses || inPlan.has(t.id)) continue;
      skippedByOast.count += 1;
      const k = t.severity || "unknown";
      skippedByOast.bySev[k] = (skippedByOast.bySev[k] || 0) + 1;
      if (skippedByOast.ids.length < 5) skippedByOast.ids.push(t.id);
    }
  }

  return {
    ok: true,
    verdict,
    templates: templates.slice(0, limit),
    counts: { picked: templates.length, capped: templates.length > limit, bySev, skippedByOast },
    templatesDir: templatesDir(),
  };
}

/**
 * 拼 nuclei 命令行。
 *
 * 关键参数都写死，不给调用方覆盖：
 *   -jsonl        结构化输出，不解析彩色文本
 *   -silent       去掉 banner 与进度条
 *   -disable-update-check   nuclei 默认会联网查更新，离线环境会卡
 *   -no-interactsh         不在目标上启动第三方 OAST 服务
 * 模板用 -t 逐个指定（而不是给目录）：只跑相关的几十个，快且不误报无关项。
 */
export function buildNucleiArgs({ target, templatePaths, timeoutSec = 10, rateLimit = 30, concurrency = 10, dast = false, oast = false, oastServer = "", oastToken = "" }) {
  const args = [
    "-u", String(target),
    "-jsonl",
    "-silent",
    "-no-color",
    "-disable-update-check",
    "-timeout", String(Math.max(1, Number(timeoutSec) || 10)),
    "-rate-limit", String(Math.max(1, Number(rateLimit) || 30)),
    "-concurrency", String(Math.max(1, Number(concurrency) || 10)),
  ];
  /**
   * OAST 是「把目标信息发给第三方」的开关，默认关闭。
   *
   * -no-interactsh 关掉后，nuclei 会向 ProjectDiscovery 的公共 interactsh 服务注册一个
   * 随机会话，并把那个域名注入 payload 里发给目标。目标看到的是一个外部域名，
   * 而项目发现方能看到「哪个 IP 在解析这个域名」。等于把目标地址泄露给第三方。
   *
   * 所以它要单独一个开关，不能跟着 --dast 一起开。
   */
  if (!oast) args.push("-no-interactsh");
  /**
   * 自托管 OAST 服务器。开了 --oast 又给了 --oast-server 时，交互记录落在自己的
   * 服务器上，第三方看不到目标地址 —— 这是唯一能消除信息外发的用法。
   *
   * 为什么值得提供：nuclei 默认连 ProjectDiscovery 的公共 interactsh
   * （oast.fun / oast.pro / oast.live / oast.site，同一服务不同域名轮换）。
   * 那是别人的基础设施，且是共享池。
   */
  if (oast && oastServer) args.push("-iserver", String(oastServer));
  // 自托管实例通常开 token 认证（服务端 -t），客户端要用 -itoken 配对
  if (oast && oastToken) args.push("-itoken", String(oastToken));
  // DAST 模板要 -dast 才会被加载；不带这个 flag 时给了 dast 模板也不会跑
  if (dast) args.push("-dast");
  for (const p of templatePaths) args.push("-t", p);
  return args;
}

/**
 * 展示用命令：把 -itoken 的值遮掉。
 *
 * 为什么必须遮：dry-run 的 command 会经 ui/app.js 渲染进浏览器面板，也会进日志。
 * OAST token 是「谁能轮询交互记录」的凭证，泄漏等于别人能看到你的 OOB 命中。
 * 真实执行走 args，不依赖这个字符串。
 */
function maskSecretArgs(args) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    out.push(args[i]);
    if (args[i] === "-itoken" && i + 1 < args.length) {
      const t = String(args[i + 1]);
      out.push(t.length > 4 ? t.slice(0, 4) + "…" : "…");
      i++;
    }
  }
  return out;
}

/** 解析 nuclei 的 JSONL 输出为结构化发现。 */
export function parseNucleiJsonl(text) {
  const out = [];
  for (const line of String(text || "").split("\n")) {
    const s = line.trim();
    if (!s.startsWith("{")) continue;
    let j;
    try { j = JSON.parse(s); } catch { continue; }
    out.push({
      templateId: j["template-id"] || "",
      name: j.info?.name || "",
      severity: String(j.info?.severity || "").toLowerCase(),
      tags: Array.isArray(j.info?.tags) ? j.info.tags : [],
      matcher: j["matcher-name"] || "",
      type: j.type || "",
      host: j.host || "",
      port: j.port || "",
      url: j.url || "",
      matchedAt: j["matched-at"] || "",
      ip: j.ip || "",
      timestamp: j.timestamp || "",
      cve: (Array.isArray(j.info?.classification?.["cve-id"]) ? j.info.classification["cve-id"] : [])
        .map((x) => String(x).toUpperCase()),
      cwe: Array.isArray(j.info?.classification?.["cwe-id"]) ? j.info.classification["cwe-id"] : [],
      cvss: j.info?.classification?.["cvss-score"] ?? null,
      curl: j["curl-command"] || "",
    });
  }
  return out;
}

/**
 * 跑一次扫描。默认 dry-run（只返回计划）。
 *
 * @param {object} o
 * @param {boolean} [o.confirm]  true 才真的执行
 * @param {Function} [o.onEvent] 进度回调。形如 (evt) => void，evt =
 *   { phase: "planning" } | { phase: "planned", plan } |
 *   { phase: "running", templates } | { phase: "finding", finding } |
 *   { phase: "done", result }。
 *   为什么要它：40 个 DAST 模板要跑几分钟，一次性返回等于长时间无反馈；
 *   SSE 端点靠它把增量推给前端。回调抛错不影响扫描本身。
 */
export async function runScan(o = {}) {
  // OAST 端点只在这里解析一次：flag > env > intel/oast.json
  const oastCfg = resolveOast({ server: o.oastServer, token: o.oastToken });
  const emit = (evt) => {
    if (typeof o.onEvent !== "function") return;
    try { o.onEvent(evt); } catch { /* 回调抛错不影响扫描 */ }
  };

  emit({ phase: "planning" });
  const plan = await planScan(o);
  emit({ phase: "planned", plan });
  if (!plan.ok) return { ok: false, reason: plan.reason, plan };

  const tdir = plan.templatesDir;
  if (!fs.existsSync(tdir)) {
    return { ok: false, reason: "no-templates", note: "跑 bash scripts/fetch-templates.sh 装到 " + tdir, plan };
  }
  if (plan.templates.length === 0) {
    return { ok: false, reason: "no-templates-matched", note: "该目标/产品没有匹配模板；试 --severity critical,high 或给 --cves", plan };
  }

  // 逐个校验模板文件存在（模板库可能被部分删除）
  const paths = [];
  const missing = [];
  for (const t of plan.templates) {
    const abs = path.isAbsolute(t.path) ? t.path : path.join(tdir, t.path);
    if (fs.existsSync(abs)) paths.push(abs);
    else missing.push(t.id);
  }
  if (paths.length === 0) {
    return { ok: false, reason: "template-files-missing", missing, plan };
  }

  const args = buildNucleiArgs({
    target: o.target,
    templatePaths: paths,
    timeoutSec: o.timeoutSec,
    rateLimit: o.rateLimit,
    concurrency: o.concurrency,
    // 这两个必须原样传下去：漏了 --dast 时 dast 模板给了 -t 也不跑；
    // 漏了 --oast 时明明开了 OAST 却被 -no-interactsh 关掉，带 oast 标签的模板全部失效。
    dast: o.dast === true,
    oast: o.oast === true,
    oastServer: oastCfg.server,
    oastToken: oastCfg.token,
  });

  if (o.confirm !== true) {
    return {
      ok: true,
      dryRun: true,
      plan,
      command: [nucleiBin(), ...maskSecretArgs(args)].join(" "),
      templateCount: paths.length,
      missing,
    };
  }

  emit({ phase: "running", templates: paths.length });
  const timeoutMs = Math.min(Math.max(10000, Number(o.timeoutMs) || 180000), 1800000);
  const started = Date.now();
  const abortSignal = o.signal || null;
  const result = await new Promise((resolve) => {
    const child = spawn(nucleiBin(), args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let killed = false;
    let aborted = false;
    // 外部中止：面板上的「中断」走这条路。killed 留给超时，两个原因分开报。
    const onAbort = () => {
      aborted = true;
      killed = true;
      try { child.kill("SIGKILL"); } catch { /* 已退出 */ }
    };
    if (abortSignal) {
      if (abortSignal.aborted) onAbort();
      else abortSignal.addEventListener("abort", onAbort, { once: true });
    }
    const timer = setTimeout(() => {
      killed = true;
      try { child.kill("SIGKILL"); } catch { /* 已退出 */ }
    }, timeoutMs);
    // 流式解析：nuclei 每命中一条就写一行 JSON，攒够一行就 emit 一次。
    // 前端因此能在扫描过程中逐条看到发现，而不是等进程结束。
    let buf = "";
    child.stdout.on("data", (b) => {
      const text = b.toString();
      stdout += text;
      buf += text;
      let idx;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx);
        buf = buf.slice(idx + 1);
        const one = parseNucleiJsonl(line);
        if (one.length > 0) emit({ phase: "finding", finding: one[0] });
      }
    });
    child.stderr.on("data", (b) => { stderr += b.toString().slice(0, 8000); });
    const detachAbort = () => {
      if (abortSignal) abortSignal.removeEventListener("abort", onAbort);
    };
    child.on("error", (e) => {
      clearTimeout(timer);
      detachAbort();
      resolve({ ok: false, error: String(e && e.message ? e.message : e), stdout, stderr, exitCode: null, aborted });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      detachAbort();
      resolve({ ok: !aborted, stdout, stderr, exitCode: code, killed, aborted });
    });
  });

  const findings = parseNucleiJsonl(result.stdout);
  const bySev = {};
  for (const f of findings) bySev[f.severity || "unknown"] = (bySev[f.severity || "unknown"] || 0) + 1;

  let recorded = null;
  if (o.record === true && findings.length > 0) {
    try {
      recorded = upsertFindings({ target: o.target, findings, source: "nuclei" });
      // 回灌：把新发现汇总进命中索引，让下一次 cvesOfProduct 排序看到它。
      // 写失败不影响本次结果 —— 索引只是缓存，读的时候会从 assets.json 现算。
      const idx = refreshHitIndex();
      if (recorded && typeof recorded === "object") recorded.index = idx;
      // 同时落 vendor 六表库：报告与图谱读的是那套 SQLite，只写 assets.json 时
      // 扫描发现在报告里看不到。失败不抛——桥接是增强，主结果已落盘。
      try {
        const rt = await import("./redteam.mjs");
        const v = await rt.ingestFindingsToVuln({ target: o.target, findings });
        if (recorded && typeof recorded === "object") recorded.vuln = v;
      } catch (e) {
        if (recorded && typeof recorded === "object") {
          recorded.vuln = { ok: false, error: String((e && e.message) || e) };
        }
      }
    } catch (e) {
      recorded = { ok: false, error: String((e && e.message) || e) };
    }
  }

  return {
    ok: result.ok !== false,
    plan,
    findings,
    recorded,
    counts: {
      templatesRun: paths.length,
      findings: findings.length,
      bySev,
      elapsedMs: Date.now() - started,
    },
    exitCode: result.exitCode,
    killed: result.killed || false,
    aborted: result.aborted || false,
    stderrTail: String(result.stderr || "").split("\n").slice(-6).join("\n"),
  };
}
