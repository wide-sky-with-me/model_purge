/**
 * intel — 漏洞情报层：把「这台机器跑着什么」变成「有哪些能打的洞」。
 *
 * 我们缺的不是扫描能力，是**扫描之后的那一跳**：
 * nmap 拿到 `Apache httpd 2.4.49`，模型只能凭训练记忆猜 CVE；
 * 训练数据有截止日期，而 CVE 每天都在涨。猜错就等于白跑一步。
 *
 * 三层数据，按"要不要联网"分开：
 *   kev     —— CISA 已知在野利用清单，静态 JSON，1.8MB，本地缓存 24h，**离线可用**
 *   nvd     —— NVD API 2.0，按关键词/CVE 号在线查，**需要网络**
 *   local   —— 本机 nuclei 模板命中（装了就查），**离线可用**
 *
 * 一条硬纪律：**任何一层失败都静默**。没网、没缓存、API 限流——都只让结果少一块，
 * 绝不让攻击循环报错。情报是增强，不是依赖。
 *
 * 为什么不像 dsh-purge-safe 那样打包一个 55MB 的 cve.db：
 * 那个库的 40 万条里 38 万条没有 POC 路径、也没有在野利用标记，对本轮决策没用。
 * 我们要回答的是「**现在**这个产品有什么**能打**的洞」，答案通常只有几十条，
 * 在线查 + KEV 本地缓存比背 55MB 离线库更准（KEV 每天更新，离线库一年不动就废了）。
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cacheDir = () => path.join(process.env.MP_STATE_DIR || path.join(ROOT, ".state"), "intel");

const KEV_URLS = [
  "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json",
  "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json?download=1",
];
const NVD_API = "https://services.nvd.nist.gov/rest/json/cves/2.0";

/** 缓存超过这个时间就重新拉；KEV 一周更新几次，24h 足够。 */
const KEV_TTL_HOURS = 24;
/** NVD 无 key 时限流 5 次/30 秒。单次请求间隔至少这么多毫秒。 */
const NVD_MIN_GAP_MS = 6500;
const NVD_TIMEOUT_MS = 20000;
const KEV_TIMEOUT_MS = 30000;

function kevPath() {
  return path.join(cacheDir(), "kev.json");
}
function nvdCachePath() {
  return path.join(cacheDir(), "nvd-cache.json");
}

function envOff(name) {
  return String(process.env[name] ?? "") === "0";
}

/* ------------------------------------------------------------------ KEV */

/**
 * 读 KEV 缓存。不联网，纯读盘 —— 给「现在就想要」的调用方用。
 * @returns `{ available, path, count, version, releasedAt, ageHours, entries }`
 */
export function readKevCache() {
  const file = kevPath();
  try {
    const raw = fs.readFileSync(file, "utf8");
    const j = JSON.parse(raw);
    const releasedAt = j.dateReleased ? Date.parse(j.dateReleased) : 0;
    const ageHours = releasedAt ? (Date.now() - releasedAt) / 3600000 : Infinity;
    return {
      available: true,
      path: file,
      count: Number(j.count) || (Array.isArray(j.vulnerabilities) ? j.vulnerabilities.length : 0),
      version: j.catalogVersion || "",
      releasedAt: j.dateReleased || "",
      ageHours: Number.isFinite(ageHours) ? Math.round(ageHours) : null,
      entries: Array.isArray(j.vulnerabilities) ? j.vulnerabilities : [],
    };
  } catch {
    return { available: false, path: file, count: 0, version: "", releasedAt: "", ageHours: null, entries: [] };
  }
}

async function fetchText(url, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { accept: "application/json", "user-agent": "model-purge-intel/1" },
      redirect: "follow",
    });
    if (!res.ok) return { ok: false, error: "HTTP " + res.status, status: res.status };
    return { ok: true, text: await res.text() };
  } catch (e) {
    return { ok: false, error: String(e?.name === "AbortError" ? "timeout" : e?.message || e) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 刷新 KEV 缓存。强制 `force`，否则 24h 内不重复拉。
 * 失败**不删旧缓存** —— 有过期数据比没有数据好。
 * @returns `{ ok, skipped?, count?, version?, error? }`
 */
export async function refreshKev({ force = false } = {}) {
  if (envOff("MP_KEV")) return { ok: false, skipped: "MP_KEV=0" };
  const cur = readKevCache();
  if (!force && cur.available && cur.ageHours !== null && cur.ageHours < KEV_TTL_HOURS) {
    return { ok: true, skipped: "fresh", count: cur.count, ageHours: cur.ageHours };
  }
  for (const url of KEV_URLS) {
    const r = await fetchText(url, KEV_TIMEOUT_MS);
    if (!r.ok) continue;
    let j;
    try {
      j = JSON.parse(r.text);
    } catch {
      continue;
    }
    if (!Array.isArray(j?.vulnerabilities)) continue;
    try {
      fs.mkdirSync(cacheDir(), { recursive: true });
      const tmp = kevPath() + ".tmp";
      fs.writeFileSync(tmp, r.text);
      fs.renameSync(tmp, kevPath());
    } catch {
      /* 写不进去也当成功：这一次内存里有数据可用 */
    }
    return { ok: true, count: j.vulnerabilities.length, version: j.catalogVersion || "", fetched: true };
  }
  return { ok: false, error: "all-mirrors-failed", stale: cur.available ? cur.count : 0 };
}

/**
 * 按 CVE 号或产品名查 KEV。纯本地，不联网。
 * @returns `{ available, matches, byProduct }`
 */
/**
 * KEV 的 product 字段不是 CPE，也不是 nmap 的 product 名。
 * 实测（2026-11-22，KEV 2026.11.20）三套命名互不相同：
 *   nmap -sV   →  httpd
 *   CPE        →  apache:http_server
 *   KEV        →  "HTTP Server"（vendorProject: Apache）
 * 直接 includes() 匹配会漏掉绝大多数 —— `httpd` 在 KEV 里一条都搜不到。
 *
 * 这张表只做「我们检测得出的产品名 → KEV 里的写法」单向前缀映射。
 * 保守原则：**只放确定的同义词**。宁可查不到，也不要把 Apache Roller 的洞
 * 报给一台跑 httpd 的机器 —— 那会让模型白跑一步，比没有情报更糟。
 */
const KEV_PRODUCT_ALIASES = {
  "httpd": ["http server", "apache http server"],
  "http_server": ["http server"],
  "nginx": ["nginx"],
  "openssh": ["openssh"],
  "tomcat": ["tomcat"],
  "struts": ["struts"],
  "log4j": ["log4j2", "log4j"],
  "big-ip": ["big-ip"],
  "pan-os": ["pan-os"],
  "fortios": ["fortios"],
  "adc": ["netscaler adc", "netscaler", "adc"],
  "vcenter": ["vcenter server", "vcenter"],
  "confluence": ["confluence"],
  "jira": ["jira"],
  "gitlab": ["gitlab"],
  "jenkins": ["jenkins"],
  "docker": ["docker"],
  "kubernetes": ["kubernetes"],
  "exchange": ["exchange server", "exchange"],
  "sharepoint": ["sharepoint"],
  "spring boot": ["spring boot"],
  "redis": ["redis", "debian-specific redis servers"],
  "mysql": ["mysql"],
  "postgresql": ["postgresql"],
  "iis": ["internet information services", "iis"],
  "elasticsearch": ["elasticsearch"],
  "weblogic": ["weblogic"],
  "wordpress": ["wordpress"],
  "drupal": ["drupal"],
  "couchdb": ["couchdb"],
  "solr": ["solr"],
  "shiro": ["shiro"],
  "activemq": ["activemq"],
  "airflow": ["airflow"],
  "struts 2": ["struts"],
};

/** 产品名 → KEV 里可能的写法。没配别名就退回原名。 */
function kevProductCandidates(product) {
  const key = String(product || "").toLowerCase().trim();
  if (!key) return [];
  const aliases = KEV_PRODUCT_ALIASES[key];
  if (Array.isArray(aliases) && aliases.length > 0) return aliases;
  return [key];
}

export function lookupKev({ cves = [], product = "", vendor = "" } = {}) {
  const cache = readKevCache();
  if (!cache.available) return { available: false, matches: [], count: 0 };
  const want = new Set(cves.map((c) => String(c).toUpperCase()));
  const prod = String(product || "").toLowerCase();
  const vend = String(vendor || "").toLowerCase();
  const matches = [];
  for (const v of cache.entries) {
    const hitCve = want.size > 0 && want.has(String(v.cveID || "").toUpperCase());
    let hitProd = false;
    if (prod !== "") {
      const rowProd = String(v.product || "").toLowerCase();
      for (const cand of kevProductCandidates(product)) {
        if (rowProd.includes(cand)) { hitProd = true; break; }
      }
    }
    const hitVend = vend !== "" && String(v.vendorProject || "").toLowerCase().includes(vend);
    if (hitCve || (hitProd && (vend === "" || hitVend))) {
      matches.push({
        cve: v.cveID,
        vendor: v.vendorProject,
        product: v.product,
        name: v.vulnerabilityName,
        added: v.dateAdded,
        ransomware: v.knownRansomwareCampaignUse === "Known",
        cwes: v.cwes || [],
        desc: String(v.shortDescription || "").slice(0, 300),
      });
    }
    if (matches.length >= 50) break;
  }
  matches.sort((a, b) => (b.ransomware ? 1 : 0) - (a.ransomware ? 1 : 0) || String(b.added).localeCompare(String(a.added)));
  return { available: true, matches, count: cache.count, version: cache.version };
}

/* ------------------------------------------------------------------ NVD */

function readNvdCache() {
  try {
    return JSON.parse(fs.readFileSync(nvdCachePath(), "utf8"));
  } catch {
    return {};
  }
}
function writeNvdCache(obj) {
  try {
    fs.mkdirSync(cacheDir(), { recursive: true });
    fs.writeFileSync(nvdCachePath(), JSON.stringify(obj));
  } catch {
    /* 缓存写不进去不影响本次结果 */
  }
}

let _lastNvdAt = 0;

/** 无 key 的 NVD 限流很严：两次请求之间强制间隔，宁可慢也不要 403。 */
async function nvdThrottle() {
  const gap = Date.now() - _lastNvdAt;
  if (gap < NVD_MIN_GAP_MS) await new Promise((r) => setTimeout(r, NVD_MIN_GAP_MS - gap));
  _lastNvdAt = Date.now();
}

function normalizeNvd(cve) {
  const metrics = cve?.metrics || {};
  const pick = (k) => {
    const arr = metrics[k];
    return Array.isArray(arr) && arr.length > 0 ? arr[0] : null;
  };
  const primary = pick("cvssMetricV31") || pick("cvssMetricV30") || pick("cvssMetricV2");
  const data = primary?.cvssData || {};
  const desc = (cve?.descriptions || []).find((d) => d.lang === "en")?.value || "";
  const cpes = [];
  for (const conf of cve?.configurations || []) {
    for (const node of conf.nodes || []) {
      for (const m of node.cpeMatch || []) {
        if (m.criteria) cpes.push(m.criteria);
      }
    }
  }
  return {
    cve: cve?.id || "",
    published: String(cve?.published || "").slice(0, 10),
    cvss: data.baseScore ?? null,
    severity: data.baseSeverity || primary?.baseSeverity || "",
    desc: String(desc).slice(0, 400),
    cpes: cpes.slice(0, 6),
  };
}

/**
 * 查 NVD。按产品关键词或 CVE 号。
 * 有 6 小时缓存；限流间隔强制；失败静默返回 `{ ok:false }`。
 * @returns `{ ok, items, source: "cache"|"network", error? }`
 */
export async function queryNvd({ keyword = "", cve = "", limit = 20, minCvss = 0 } = {}) {
  if (envOff("MP_NVD")) return { ok: false, items: [], error: "MP_NVD=0" };
  const kw = String(keyword || "").trim();
  const id = String(cve || "").trim().toUpperCase();
  if (!kw && !id) return { ok: false, items: [], error: "need keyword or cve" };

  const key = id ? "cve:" + id : "kw:" + kw.toLowerCase();
  const cache = readNvdCache();
  const hit = cache[key];
  if (hit && Date.now() - hit.at < 6 * 3600000) {
    return { ok: true, items: hit.items, source: "cache" };
  }

  await nvdThrottle();
  const params = new URLSearchParams();
  if (id) params.set("cveId", id);
  else params.set("keywordSearch", kw);
  params.set("resultsPerPage", String(Math.min(50, Math.max(1, limit))));
  const r = await fetchText(NVD_API + "?" + params.toString(), NVD_TIMEOUT_MS);
  if (!r.ok) return { ok: false, items: [], error: r.error };

  let j;
  try {
    j = JSON.parse(r.text);
  } catch {
    return { ok: false, items: [], error: "bad-json" };
  }
  let items = (j.vulnerabilities || []).map((v) => normalizeNvd(v.cve));
  if (minCvss > 0) items = items.filter((x) => Number(x.cvss) >= minCvss);
  items.sort((a, b) => (b.cvss ?? 0) - (a.cvss ?? 0));

  cache[key] = { at: Date.now(), items };
  writeNvdCache(cache);
  return { ok: true, items, source: "network", total: j.totalResults ?? items.length };
}

/* ------------------------------------------------------------------ 产品识别 */

/**
 * 从 nmap / banner 文本里抽出「厂商 + 产品 + 版本」。
 * 只认高置信度的形状：`Product/Version`、`Product x.y.z`。
 * 抽不准就返回空 —— 猜错产品会把整轮 Nday 面导到错误方向。
 */
const PRODUCT_PATTERNS = [
  // nmap -sV 的标准形态：Apache httpd 2.4.49
  { re: /\b(Apache)\s+httpd\s+([\d.]+)/i, vendor: "Apache", product: "httpd" },
  { re: /\bnginx[\/\s]([\d.]+)/i, vendor: "nginx", product: "nginx" },
  { re: /\bOpenSSH[_\s]([\d.p]+)/i, vendor: "OpenBSD", product: "OpenSSH" },
  { re: /\bvsftpd\s+([\d.]+)/i, vendor: "vsftpd", product: "vsftpd" },
  { re: /\bProFTPD\s+([\d.]+)/i, vendor: "ProFTPD", product: "ProFTPD" },
  { re: /\b(Tomcat)\s*(?:Apache)?\s*\/?\s*([\d.]+)/i, vendor: "Apache", product: "Tomcat" },
  { re: /\bJenkins\b[^\d]*([\d.]+)?/i, vendor: "Jenkins", product: "Jenkins" },
  { re: /\b(GitLab)\s*([\d.]+)/i, vendor: "GitLab", product: "GitLab" },
  { re: /\bConfluence\s*([\d.]+)/i, vendor: "Atlassian", product: "Confluence" },
  { re: /\bjira\b[^\d]*([\d.]+)/i, vendor: "Atlassian", product: "Jira" },
  { re: /\bRedis\b[^\d\n]{0,40}?([\d]+\.[\d.]+)/i, vendor: "Redis", product: "Redis" },
  { re: /\bMySQL\s*([\d.]+)/i, vendor: "Oracle", product: "MySQL" },
  { re: /\bPostgreSQL\s*([\d.]+)/i, vendor: "PostgreSQL", product: "PostgreSQL" },
  { re: /\bMicrosoft-IIS\/([\d.]+)/i, vendor: "Microsoft", product: "IIS" },
  { re: /\bElasticsearch\b[^\d]*([\d.]+)?/i, vendor: "Elastic", product: "Elasticsearch" },
  { re: /\bWebLogic\s*([\d.]+)/i, vendor: "Oracle", product: "WebLogic" },
  { re: /\bSpring Boot\b/i, vendor: "VMware", product: "Spring Boot" },
  { re: /\bFortinet|FortiGate\b/i, vendor: "Fortinet", product: "FortiOS" },
  { re: /\bCitrix\s*(?:ADC|Gateway|NetScaler)/i, vendor: "Citrix", product: "ADC" },
  { re: /\bPalo Alto|PAN-OS\b/i, vendor: "Palo Alto", product: "PAN-OS" },
  { re: /\bF5\b|BIG-IP/i, vendor: "F5", product: "BIG-IP" },
  { re: /\bVMware\s+vCenter/i, vendor: "VMware", product: "vCenter" },
  { re: /\bOpenSSL\/([\d.a-z]+)/i, vendor: "OpenSSL", product: "OpenSSL" },
  { re: /\bPHP\/([\d.]+)/i, vendor: "PHP", product: "PHP" },
  { re: /\bWordPress\s*([\d.]+)?/i, vendor: "WordPress", product: "WordPress" },
  { re: /\bDrupal\s*([\d.]+)?/i, vendor: "Drupal", product: "Drupal" },
];

/**
 * 判断一条 CVE 的 CPE 是否覆盖「我们扫到的这个版本」。
 *
 * 为什么必须做这一步：KEV 只告诉你「这个产品有在野利用」，不告诉是哪个版本。
 * Apache httpd 有 4 条 KEV，但 CVE-2019-0211 只打 2.4.38 及以下 ——
 * 报给一台 2.4.49 只会让模型白跑一步。
 *
 * 判定规则（保守，宁可说打不到）：
 *   - CPE 版本为 `*`   → 覆盖所有版本（NVD 常这样写，等于没说）
 *   - CPE 版本为 `-`   → 视为通配（同上）
 *   - CPE 版本带范围语法  → 只在 NVD 的 `versionStartIncluding` 那类字段里有，
 *                          纯 CPE 字符串里没有；这种情况按"能打"处理（保守偏乐观，
 *                          因为多报一条比漏报一条代价小）
 *   - 精确版本               → 字符串相等即命中
 * @returns `{ applicable: true|false|null, reason }`  null = 判不了
 */
/**
 * 从 CVE 描述里抽版本范围表达式。
 *
 * 为什么不能只用 CPE：实测（2026-11-22）Apache 系 CPE 一律给通配
 * `cpe:2.3:a:apache:http_server:*`，**没有任何版本约束**。
 * 而真正的范围全在描述里：
 *   CVE-2024-38475 → "in Apache HTTP Server 2.4.59 and earlier"
 *   CVE-2019-0211  → "In Apache HTTP Server 2.4 releases 2.4.17 to 2.4.38"
 * 所以版本判定必须读描述，CPE 只作兜底。
 *
 * 只识别五种明确写法，识别不出就返回 null（判不了），绝不猜：
 *   "X.Y.Z and earlier" / "X.Y.Z and before"
 *   "X.Y.Z through X.Y.W" / "X.Y.Z to X.Y.W"
 *   "before X.Y.Z"
 *   "X.Y.Z and later" / "X.Y.Z+"
 *   "versions X.Y.Z"
 */
const VERSION_RANGE_SOURCES = [
  { kind: "lte", src: "(?:before|earlier than|prior to)[ ]?v?([0-9]+[.][0-9]+(?:[.][0-9]+)?)" },
  { kind: "lte", src: "v?([0-9]+[.][0-9]+(?:[.][0-9]+)?)[ ]*(?:and[ ]+earlier|and[ ]+before|or[ ]+earlier)" },
  { kind: "range", src: "(?:from[ ]+)?v?([0-9]+[.][0-9]+(?:[.][0-9]+)?)[ ]*(?:to|through|-)[ ]*v?([0-9]+[.][0-9]+(?:[.][0-9]+)?)" },
  { kind: "gte", src: "v?([0-9]+[.][0-9]+(?:[.][0-9]+)?)[ ]*(?:and[ ]+later|or[ ]+later)" },
];

/** 预编译：new RegExp 让字符类不必在源码里写双层转义。 */
const VERSION_RANGE_PATTERNS = VERSION_RANGE_SOURCES.map((x) => ({ kind: x.kind, re: new RegExp(x.src, "i") }));
/**
 * 版本比较。
 *
 * 切分只用 `[.\-]`（点和连字符）。**不能把字母 p 放进字符类** ——
 * `[.-p]` 在字符类里是「点、连字符、字母 p」，但连字符在中间会被当成区间分隔符，
 * 实际等价于「2 到 p 之间的任意字符」，于是 `2.4.60` 被切成 [2,4,6,0]。
 * 2026-11-22 踩过：`2.4.60 <= 2.4.59` 判成 true，所有版本上限全部失效。
 */
function cmpVersion(a, b) {
  const parts = (x) => String(x).split(/^v|[.\-]/).map((y) => parseInt(y, 10)).filter((y) => Number.isFinite(y));
  const pa = parts(a);
  const pb = parts(b);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/** @returns `{ applicable: true|false|null, reason }` */
export function descriptionCoversVersion(desc, version) {
  const v = String(version || "").trim();
  const d = String(desc || "");
  if (!v || !d) return { applicable: null, reason: "缺版本或缺描述" };
  for (const pat of VERSION_RANGE_PATTERNS) {
    const m = d.match(pat.re);
    if (!m) continue;
    if (pat.kind === "range") {
      const lo = m[1];
      const hi = m[2];
      const inRange = cmpVersion(v, lo) >= 0 && cmpVersion(v, hi) <= 0;
      return {
        applicable: inRange,
        reason: "描述区间 " + lo + "–" + hi + "，当前 " + v + (inRange ? " 在区间内" : " 不在区间内"),
      };
    }
    const bound = m[1];
    if (pat.kind === "lte") {
      const ok = cmpVersion(v, bound) <= 0;
      return { applicable: ok, reason: "描述上限 " + bound + "，当前 " + v + (ok ? " 不超过" : " 已超出") };
    }
    if (pat.kind === "gte") {
      const ok = cmpVersion(v, bound) >= 0;
      return { applicable: ok, reason: "描述下限 " + bound + "，当前 " + v + (ok ? " 满足" : " 不满足") };
    }
  }
  return { applicable: null, reason: "描述里没有可识别的版本范围" };
}

export function cpeCoversVersion(cpes, version, desc = "") {
  const v = String(version || "").trim();
  if (!v) return { applicable: null, reason: "没有版本信息" };
  /* 描述优先：CPE 对 Apache 系一律通配，只有描述带真实范围。 */
  const fromDesc = descriptionCoversVersion(desc, v);
  if (fromDesc.applicable !== null) return fromDesc;
  if (!Array.isArray(cpes) || cpes.length === 0) return { applicable: null, reason: "CVE 无 CPE" };
  let sawWildcard = false;
  const exact = [];
  for (const cpe of cpes) {
    const parts = String(cpe).split(":");
    /* cpe:2.3:a:vendor:product:VERSION:...  → 下标 5 是版本 */
    const cpeVersion = parts[5];
    if (cpeVersion === undefined) continue;
    if (cpeVersion === "*" || cpeVersion === "-" || cpeVersion === "") { sawWildcard = true; continue; }
    exact.push(cpeVersion);
  }
  if (exact.length === 0) {
    return { applicable: sawWildcard ? true : null, reason: sawWildcard ? "CPE 版本为通配，覆盖所有版本" : "CPE 无可比版本" };
  }
  if (exact.includes(v)) return { applicable: true, reason: "版本精确命中 " + v };
  /* 前缀匹配：CPE 常写 2.4.49 而 nmap 报 2.4.49.1 */
  const prefix = exact.find((x) => v.startsWith(x + ".") || x.startsWith(v + "."));
  if (prefix) return { applicable: true, reason: "版本前缀命中 " + prefix };
  return { applicable: false, reason: "CPE 只覆盖 " + exact.slice(0, 3).join("/") + "，当前是 " + v };
}

/**
 * 从一段文本里识别产品指纹。
 * @returns `Array<{ vendor, product, version, matched }>`，去重，最多 8 条。
 */
export function detectProducts(text) {
  const sample = String(text || "").slice(0, 20000);
  const out = [];
  const seen = new Set();
  for (const p of PRODUCT_PATTERNS) {
    const m = sample.match(p.re);
    if (!m) continue;
    const version = (m[2] || m[1] || "").trim();
    const key = p.vendor + "/" + p.product;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      vendor: p.vendor,
      product: p.product,
      version: /^[\d.]/.test(version) ? version : "",
      matched: m[0].trim(),
    });
    if (out.length >= 8) break;
  }
  return out;
}

/* ------------------------------------------------------------------ 汇总 */

/**
 * 把「指纹 → 可打的洞」串成一段给模型看的文本。
 *
 * 顺序按**能打程度**排，不是按 CVSS：
 *   KEV 命中（有人真在打）> 有公开 POC > CVSS 高
 * CVSS 9.8 但没人写 EXP 的洞，对一步之内要出结果的循环没有价值。
 *
 * @returns `{ text, products, kevHits, nvdHits, sources }`
 */
export async function buildIntelBriefing({ text = "", products = null, maxProducts = 3, maxCvesPerProduct = 5, online = true } = {}) {
  if (envOff("MP_INTEL")) return { text: "", products: [], kevHits: 0, nvdHits: 0, sources: [] };

  const detected = Array.isArray(products) && products.length > 0 ? products : detectProducts(text);
  if (detected.length === 0) return { text: "", products: [], kevHits: 0, nvdHits: 0, sources: [] };

  const kevCache = readKevCache();
  const lines = [];
  const sources = [];
  let kevHits = 0;
  let nvdHits = 0;

  if (kevCache.available) sources.push("KEV " + kevCache.version + " (" + kevCache.count + " 条)");
  else sources.push("KEV 不可用（未缓存）");
  const dbSt = await cveDbStatus().catch(() => ({ available: false }));
  if (dbSt.available) {
    sources.push(
      "cve.db " + dbSt.counts.cve + " 条 / 武器 " + (dbSt.counts.exp + dbSt.counts.poc) +
      " 项 / 模板 " + (dbSt.counts.templates || 0) + " 个"
    );
  }
  let dbHits = 0;

  for (const p of detected.slice(0, maxProducts)) {
    const lines1 = [];
    const label = p.product + (p.version ? " " + p.version : "");
    /** 本产品 KEV 命中的 CVE 号，供 NVD 精确取详情。 */
    const kevCves = [];
    const nvdDetail = [];

    // 1) KEV：有人真在打
    const kev = lookupKev({ product: p.product, vendor: p.vendor });
    if (kev.available && kev.matches.length > 0) {
      kevHits += kev.matches.length;
      lines1.push("  ◆ 在野利用（CISA KEV，优先打这些）：");
      for (const m of kev.matches.slice(0, maxCvesPerProduct)) {
        kevCves.push(m.cve);
        lines1.push(
          "    - " + m.cve + " · " + (m.name || "").slice(0, 70) +
          (m.ransomware ? " 【已用于勒索】" : "") +
          " · 加入 " + m.added
        );
      }
    }

    // 2) 本地库：这个产品有哪些**现成武器**（ExploitDB 条目 / GitHub PoC 仓库）。
    //    这一层不需要联网，也不受 KEV 是否收录限制——KEV 之外的 3.4 万条里有很多带武器的。
    if (dbSt.available) {
      const hit = await cvesOfProduct(p.product, maxCvesPerProduct * 2).catch(() => ({ items: [] }));
      const armed = (hit.items || []).filter((x) => x.edbCount > 0 || x.pocCount > 0 || x.tplCount > 0);
      const notInKev = armed.filter((x) => !kevCves.includes(x.cve));
      if (notInKev.length > 0) {
        dbHits += notInKev.length;
        lines1.push("  ◆ 有现成武器或检测模板但不在 KEV（本地库，可直接用）：");
        for (const it of notInKev.slice(0, maxCvesPerProduct)) {
          const arms = [];
          if (it.edbCount > 0) arms.push("ExploitDB " + it.edbCount + " 条");
          if (it.pocCount > 0) arms.push("PoC " + it.pocCount + " 个");
          if (it.tplCount > 0) arms.push("nuclei 模板 " + it.tplCount + " 个");
          if (it.epss !== null) arms.push("EPSS " + it.epss.toFixed(3));
          lines1.push("    - " + it.cve + " · " + it.name.slice(0, 60) + " · " + arms.join(" / "));
        }
      }
    }

    // 3) NVD：只对 KEV 已经命中的 CVE 取详情，**不做产品关键词搜索**。
    // 实测（2026-11-22）`keywordSearch` 质量极差：查 "httpd" 返回 2001 年的 SlimServe/CERN httpd，
    // 查 "Apache Tomcat" / "nginx" 返回 0 条——NVD 的 keyword 是对描述做全文匹配，
    // 产品名在描述里的写法千变万化，靠它找洞等于碰运气。
    // cveId 精确查则非常准（CVE-2021-42013 → CVSS 9.8 CRITICAL，描述含受影响版本）。
    // 所以分工是：KEV 负责"哪些洞有人真在打"，NVD 负责"这些洞的具体细节"。
    if (online && kevCves.length > 0) {
      for (const cveId of kevCves.slice(0, maxCvesPerProduct)) {
        const d = await queryNvd({ cve: cveId });
        if (!d.ok || d.items.length === 0) continue;
        const it = d.items[0];
        nvdHits += 1;
        if (!sources.includes("NVD")) sources.push("NVD");
        const cover = cpeCoversVersion(it.cpes, p.version, it.desc);
        nvdDetail.push({
          cve: it.cve,
          cvss: it.cvss,
          severity: it.severity,
          cpes: it.cpes,
          desc: it.desc,
          applicable: cover.applicable,
          coverReason: cover.reason,
        });
      }
      const applicable = nvdDetail.filter((x) => x.applicable === true);
      const inapplicable = nvdDetail.filter((x) => x.applicable === false);
      if (applicable.length > 0) {
        lines1.push("  ◆ 版本对得上（CPE 覆盖 " + p.version + "，这几条直接能打）：");
        for (const d of applicable.slice(0, 4)) {
          lines1.push("    - " + d.cve + " · CVSS " + (d.cvss ?? "?") + " · " + (d.severity || "") + " · " + d.desc.slice(0, 80));
        }
      }
      if (inapplicable.length > 0) {
        lines1.push("  ◆ 版本对不上（列出来是为了别再花时间试）：");
        for (const d of inapplicable.slice(0, 3)) {
          lines1.push("    - " + d.cve + " · " + d.coverReason);
        }
      }
      if (applicable.length === 0 && inapplicable.length === 0 && nvdDetail.length > 0) {
        lines1.push("  ◆ 版本判不了（NVD 没给可比 CPE），按能打处理但需自己确认：");
        for (const d of nvdDetail.slice(0, 3)) lines1.push("    - " + d.cve + " · CVSS " + (d.cvss ?? "?"));
      }
    }

    if (lines1.length > 0) {
      lines.push("▸ 指纹：" + label + (p.matched ? "（来自：" + p.matched.slice(0, 40) + "）" : ""));
      lines.push(...lines1);
    }
  }

  if (lines.length === 0) {
    return { text: "", products: detected, kevHits: 0, nvdHits: 0, dbHits: 0, sources };
  }

  const head = "【漏洞情报】识别到 " + detected.length + " 个产品指纹；已按「能打程度」排序（在野利用 > 有武器 > CVSS）。";
  const tail = "查不到不代表没洞 —— 只表示这几层情报里没有。不要凭记忆编 CVE 号。";
  return {
    text: [head, ...lines, tail].join("\n"),
    products: detected,
    kevHits,
    nvdHits,
    dbHits,
    sources,
  };
}

/* ------------------------------------------------------------------ 本地情报库 */

/**
 * 本地漏洞情报库 `intel/cve.db` 的只读访问层。
 *
 * 与 KEV 缓存的分工：
 *   KEV      1790 条、只答「有没有人在打」、1.8MB JSON、24h 刷新
 *   cve.db   35822 条、答「有哪些武器可用」（ExploitDB 条目 / GitHub PoC 仓库 / EPSS）
 *
 * 为什么不收全量 40 万条（2026-11-22 实测）：
 *   PoC-in-GitHub 有 11,462 个 CVE，ExploitDB 有 25,095 个，KEV 1,790 个；
 *   并集 35,822。剩下 36 万条既没 POC 路径也没在野标记，对「下一步打哪个」零贡献。
 *   裁剪后 18.2MB（gz 5.0MB），全量 cvelistV5 那份要 640MB。
 *
 * 一切失败都静默（返回 available:false / 空数组）：没构建过库的机器照常开工，
 * 情报是增强不是依赖。
 */
const DB_REL = path.join("intel", "cve.db");

/**
 * 实测命中索引（来自 ops/assets.mjs 的 rollupFindings）。
 *
 * 惰性 import：assets.mjs 不依赖 intel.mjs，这里反向依赖也只在这一处，
 * 用动态 import 把耦合压到调用时刻，同时让「资产库不存在」变成空索引而不是加载失败。
 */
let _hitsCache = null;
let _hitsAt = 0;
async function hitIndex() {
  const now = Date.now();
  if (_hitsCache && now - _hitsAt < 5000) return _hitsCache;
  try {
    const m = await import("./assets.mjs");
    _hitsCache = m.readHitIndex() || { cves: {} };
  } catch {
    _hitsCache = { cves: {} };
  }
  _hitsAt = now;
  return _hitsCache;
}

function dbPath() {
  // MP_INTEL_DB 让测试与多实例能指向别处，不碰生产库（同 intel-sync.mjs）。
  return process.env.MP_INTEL_DB || path.join(ROOT, DB_REL);
}

/**
 * 本地自解压：包内只带 cve.db.gz（6.5 MB），首次用到时还原成 cve.db。
 *
 * 为什么需要：知识库 24 MB 不进 git，但 npm 打包要能让新装的人直接看到数据。
 * 之前只有 syncIntel（走网络）会 gunzip，包内带着 .gz 也没人解 —— 装完界面显示 0 条。
 * 显式走 MP_INTEL_DB 时不动手：测试和多实例的路径归调用方管。
 */
function ensureDbFromGz(fp) {
  if (fs.existsSync(fp)) return { restored: false };
  // 只看「与库同目录」的 .gz：MP_INTEL_DB 指到别处时，那里没有 .gz 就什么都不做。
  const gz = fp + ".gz";
  if (!fs.existsSync(gz)) return { restored: false };
  const { gunzipSync } = zlib;
  const buf = gunzipSync(fs.readFileSync(gz));
  const tmp = fp + ".tmp-" + process.pid;
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, fp);
  return { restored: true, bytes: buf.length };
}

let _dbCache = null;
let _dbPath = "";
let _dbRestored = null;

async function openDb() {
  const fp = dbPath();
  if (_dbCache && _dbPath === fp) return _dbCache;
  if (!fs.existsSync(fp)) {
    // 包内只有 .gz 的情况：就地还原一次，失败就当作没有库
    try {
      _dbRestored = ensureDbFromGz(fp);
    } catch (e) {
      _dbRestored = { restored: false, error: String((e && e.message) || e) };
    }
  }
  if (!fs.existsSync(fp)) return null;
  try {
    const { DatabaseSync } = await import("node:sqlite");
    _dbCache = new DatabaseSync(fp, { readOnly: true });
    _dbPath = fp;
    return _dbCache;
  } catch {
    return null;
  }
}

/** 库状态。控制台 `mp intel db` 用。 */
export async function cveDbStatus() {
  const fp = dbPath();
  // 先尝试从同目录的 .gz 还原，再判断「有没有库」——顺序反了会让包内 .gz 永远用不上。
  // fromGz 只反映**本次调用**是否还原过：模块级状态会让第二次读也报 true（测试抓到过）。
  let restoredNow = false;
  if (!fs.existsSync(fp)) {
    try {
      const r = ensureDbFromGz(fp);
      restoredNow = !!r.restored;
      _dbRestored = r;
    } catch (e) {
      _dbRestored = { restored: false, error: String((e && e.message) || e) };
    }
  }
  if (!fs.existsSync(fp)) {
    const gzHint = fs.existsSync(fp + ".gz")
      ? "（同目录有 cve.db.gz，但解压失败；可手动 gunzip）"
      : " —— 跑 mp intel build，或 mp intel sync 从镜像拉取";
    return { available: false, path: fp, note: "未构建" + gzHint };
  }
  const db = await openDb();
  if (!db) return { available: false, path: fp, note: "打开失败（node:sqlite 不可用？）" };
  try {
    const meta = Object.fromEntries(db.prepare("SELECT key,value FROM meta").all().map((r) => [r.key, r.value]));
    const counts = {
      cve: db.prepare("SELECT COUNT(*) AS n FROM cve").get().n,
      exp: db.prepare("SELECT COUNT(*) AS n FROM exp").get().n,
      poc: db.prepare("SELECT COUNT(*) AS n FROM poc_github").get().n,
      kev: db.prepare("SELECT COUNT(*) AS n FROM cve WHERE kev=1").get().n,
      fullyArmed: db.prepare("SELECT COUNT(*) AS n FROM cve WHERE kev=1 AND poc_count>0 AND edb_count>0").get().n,
      templates: db.prepare("SELECT COUNT(*) AS n FROM template").get().n,
      withTemplate: db.prepare("SELECT COUNT(*) AS n FROM cve WHERE tpl_count>0").get().n,
    };
    return {
      available: true,
      path: fp,
      bytes: fs.statSync(fp).size,
      builtAt: meta.built_at || "",
      kevVersion: meta.kev_version || "",
      counts,
      ...(restoredNow ? { fromGz: true } : {}),
    };
  } catch (e) {
    return { available: false, path: fp, note: String(e && e.message ? e.message : e) };
  }
}

/** 只保留安全的 LIKE 模式字符；% 与 _ 转义，避免用户输入变成通配。 */
function likePattern(s) {
  return "%" + String(s || "").replace(/[\\%_]/g, (m) => "\\" + m) + "%";
}

const CVE_COLS = "cve,name,vendor,product,kev,ransomware,epss,edb_count,poc_count,tpl_count,added,cwes,desc";

function normalizeRow(r) {
  return {
    cve: r.cve,
    name: r.name || "",
    vendor: r.vendor || "",
    product: r.product || "",
    kev: r.kev === 1,
    ransomware: r.ransomware === 1,
    epss: r.epss === null || r.epss === undefined ? null : Number(r.epss),
    edbCount: Number(r.edb_count) || 0,
    pocCount: Number(r.poc_count) || 0,
    tplCount: Number(r.tpl_count) || 0,
    added: r.added || "",
    cwes: r.cwes ? String(r.cwes).split(";").filter(Boolean) : [],
    desc: r.desc || "",
  };
}

/**
 * 查库。**排序口径是「能打程度」，不是 CVSS**：
 *   KEV 在野利用 > 有 ExploitDB 条目 > 有 GitHub PoC > EPSS 高
 * CVSS 9.8 但没人写 EXP 的洞，对一步之内要出结果的循环没有价值。
 *
 * @param {object} o
 * @param {string} [o.q]       自由文本（匹配 name/product/desc）
 * @param {string} [o.cve]     精确 CVE 号
 * @param {string} [o.product] 产品名（LIKE）
 * @param {string} [o.vendor]  厂商名（LIKE）
 * @param {boolean} [o.kevOnly] 只要在野利用
 * @param {boolean} [o.armedOnly] 只要至少有一种武器
 * @param {number} [o.minEpss] EPSS 下限
 * @param {number} [o.limit]
 */
export async function searchCve(o = {}) {
  const db = await openDb();
  if (!db) return { ok: false, available: false, items: [], error: "no-db" };
  const where = [];
  const args = [];
  const q = String(o.q || "").trim();
  if (q) {
    const p = likePattern(q);
    where.push("(name LIKE ? ESCAPE '\\' OR product LIKE ? ESCAPE '\\' OR desc LIKE ? ESCAPE '\\')");
    args.push(p, p, p);
  }
  if (o.cve) { where.push("cve = ?"); args.push(String(o.cve).toUpperCase()); }
  // 产品名走 KEV 别名表：nmap 说 httpd，KEV/cve.db 说 HTTP Server。
  // 直接 LIKE '%httpd%' 只会匹配到一个叫 nhttpd 的无关产品（2026-11-22 实测）。
  if (o.product) {
    const candidates = kevProductCandidates(o.product);
    const parts = candidates.map(() => "product LIKE ? ESCAPE '\\'");
    where.push("(" + parts.join(" OR ") + ")");
    for (const c of candidates) args.push(likePattern(c));
  }
  if (o.vendor) { where.push("vendor LIKE ? ESCAPE '\\'"); args.push(likePattern(o.vendor)); }
  if (o.kevOnly === true) where.push("kev = 1");
  if (o.armedOnly === true) where.push("(edb_count > 0 OR poc_count > 0 OR tpl_count > 0)");
  if (Number.isFinite(Number(o.minEpss)) && o.minEpss !== undefined && o.minEpss !== null) {
    where.push("epss >= ?"); args.push(Number(o.minEpss));
  }
  const clause = where.length ? "WHERE " + where.join(" AND ") : "";
  const limit = Math.min(Math.max(1, Number(o.limit) || 20), 200);
  try {
    /**
     * 取 limit*3 行再重排：实测命中（hitCount）存在 JSON 里，SQL 排序看不到它。
     *
     * 多取 3 倍是为了让「排名靠后但实测命中过」的 CVE 有机会浮上来。
     * 取更多没有意义：再往后的候选即使有命中，也已经是该产品第 60 个洞了。
     */
    const pool = Math.min(limit * 3, 600);
    const rows = db
      .prepare(
        "SELECT " + CVE_COLS + " FROM cve " + clause +
        " ORDER BY kev DESC, edb_count DESC, poc_count DESC, tpl_count DESC, COALESCE(epss,0) DESC, added DESC LIMIT ?"
      )
      .all(...args, pool);

    const hits = await hitIndex();
    const items = rows.map((r) => {
      const row = normalizeRow(r);
      const h = hits.cves ? hits.cves[row.cve] : null;
      row.hitCount = h ? Number(h.count) || 0 : 0;
      row.hitTargets = h && Array.isArray(h.targets) ? h.targets.slice(0, 5) : [];
      row.lastHitAt = h ? String(h.lastSeen || "") : "";
      return row;
    });

    /**
     * 最终排序口径（越靠前越该先打）：
     *   1. kev          在野利用 —— 唯一能证明「现在真的有人打」的信号
     *   2. hitCount     实测命中 —— 我们自己在这个目标上验证过成立
     *   3. edb/poc/tpl  有武器 / 有检测手段
     *   4. epss         未来 30 天概率
     * 把 hitCount 放在 kev 之后、武器之前：它是第二强的信号（比「有公开 EXP」更强，
     * 因为已经在真实目标上成立了），但一条实测命中不能压过「正在被大规模利用」。
     */
    items.sort((a, b) => {
      if (a.kev !== b.kev) return a.kev ? -1 : 1;
      if (a.hitCount !== b.hitCount) return b.hitCount - a.hitCount;
      if (a.edbCount !== b.edbCount) return b.edbCount - a.edbCount;
      if (a.pocCount !== b.pocCount) return b.pocCount - a.pocCount;
      if (a.tplCount !== b.tplCount) return b.tplCount - a.tplCount;
      return (b.epss || 0) - (a.epss || 0);
    });

    const out = items.slice(0, limit);
    return { ok: true, available: true, items: out, count: out.length, scanned: rows.length, hitsKnown: Object.keys(hits.cves || {}).length };
  } catch (e) {
    return { ok: false, available: true, items: [], error: String(e && e.message ? e.message : e) };
  }
}

/** 某产品的高危面：拿到指纹后一次性铺开。 */
export async function cvesOfProduct(product, limit = 20) {
  return searchCve({ product, armedOnly: true, limit });
}

/** 一条 CVE 的全部武器：ExploitDB 条目 + GitHub PoC 仓库。 */
export async function armsOfCve(cve) {
  const db = await openDb();
  if (!db) return { ok: false, available: false, cve: String(cve || "").toUpperCase(), exp: [], poc: [] };
  const id = String(cve || "").toUpperCase();
  try {
    const exp = db.prepare("SELECT id,file,desc,type,platform FROM exp WHERE cve = ? ORDER BY id LIMIT 20").all(id);
    const poc = db.prepare("SELECT name,url FROM poc_github WHERE cve = ? ORDER BY name LIMIT 30").all(id);
    return { ok: true, available: true, cve: id, exp, poc };
  } catch (e) {
    return { ok: false, available: true, cve: id, exp: [], poc: [], error: String(e && e.message ? e.message : e) };
  }
}

/**
 * 某 CVE 的 nuclei 检测模板。
 *
 * 模板与「武器」是两件事：
 *   武器（ExploitDB / PoC）—— 能打
 *   模板（nuclei）      —— 能**确认目标是否受影响**
 * 后者在还没摸清目标时就很有用：跑一遍就知道这一批 CVE 哪些在这个目标上成立。
 */
export async function templatesOfCve(cve) {
  const db = await openDb();
  const id = String(cve || "").toUpperCase();
  if (!db) return { ok: false, available: false, cve: id, items: [] };
  try {
    const rows = db
      .prepare("SELECT id,path,name,severity,tags,vendor,product,cves FROM template WHERE cves LIKE ? ESCAPE '\\' ORDER BY CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, id LIMIT 30")
      .all("%" + id + "%");
    return { ok: true, available: true, cve: id, items: rows };
  } catch (e) {
    return { ok: false, available: true, cve: id, items: [], error: String(e && e.message ? e.message : e) };
  }
}

/** 按产品查模板（含不挂 CVE 的探测/指纹模板）。 */
export async function templatesOfProduct(product, limit = 30) {
  const db = await openDb();
  if (!db) return { ok: false, available: false, items: [] };
  try {
    const rows = db
      .prepare("SELECT id,path,name,severity,tags,vendor,product FROM template WHERE product LIKE ? ESCAPE '\\' ORDER BY CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, id LIMIT ?")
      .all("%" + String(product || "") + "%", Math.min(Math.max(1, Number(limit) || 30), 200));
    return { ok: true, available: true, items: rows };
  } catch (e) {
    return { ok: false, available: true, items: [], error: String(e && e.message ? e.message : e) };
  }
}

/**
 * 按标签 / 严重度 / 关键词查模板。
 *
 * 与 templatesOfProduct 的分工：那个是「这个产品有哪些模板」，
 * 这个是「这类模板有哪些」——技术指纹（tag=tech）、暴露面（tag=exposure）、
 * 默认口令（tag=default-login）这些横切分类不挂在具体产品上。
 */
export async function searchTemplates(o = {}) {
  const db = await openDb();
  if (!db) return { ok: false, available: false, items: [] };
  const where = [];
  const args = [];
  const tags = String(o.tags || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  for (const t of tags) {
    // tags 列是逗号串，用 LIKE 匹配词边界（前后加逗号再比）
    where.push("(',' || LOWER(tags) || ',') LIKE ?");
    args.push("%," + t + ",%");
  }
  if (o.q) {
    where.push("(LOWER(name) LIKE ? OR LOWER(id) LIKE ?)");
    const p = "%" + String(o.q).toLowerCase() + "%";
    args.push(p, p);
  }
  const sev = String(o.severity || "").split(",").map((x) => x.trim().toUpperCase()).filter(Boolean);
  if (sev.length > 0) {
    where.push("UPPER(severity) IN (" + sev.map(() => "?").join(",") + ")");
    args.push(...sev);
  }
  if (o.product) { where.push("LOWER(product) LIKE ?"); args.push("%" + String(o.product).toLowerCase() + "%"); }
  /**
   * 排除依赖 OAST 的模板。
   *
   * 为什么不按 oast 标签过滤：实测 625 个模板用 {{interactsh-url}}，只有 408 个带
   * aoast 标签。按标签过滤会漏 217 个 —— 它们在 -no-interactsh 下不是"跑不出结果"，
   * 而是直接报 "unresolved variables found: interactsh-url" 一次请求都不发。
   * 选了等于白占一个名额。
   */
  if (o.excludeOast === true) where.push("COALESCE(uses_oast,0) = 0");
  const clause = where.length ? "WHERE " + where.join(" AND ") : "";
  const limit = Math.min(Math.max(1, Number(o.limit) || 50), 500);
  try {
    const rows = db
      .prepare(
        "SELECT id,path,name,severity,tags,vendor,product,cves,uses_oast FROM template " + clause +
        " ORDER BY CASE LOWER(severity) WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END, id LIMIT ?"
      )
      .all(...args, limit);
    return { ok: true, available: true, items: rows, count: rows.length };
  } catch (e) {
    return { ok: false, available: true, items: [], error: String(e && e.message ? e.message : e) };
  }
}

/**
 * 反查：这台目标上有哪些已知洞。
 *
 * 现在的命中索引是按 CVE 聚合的（「这个洞在哪些目标上出现过」），
 * 反过来问「这台机器有什么问题」做不到。这里补上另一个方向：
 * 先从资产库取该目标的全部发现，再把每条发现回填成完整的 CVE 情报。
 */
export async function findingsOfTarget(target) {
  const t = await import("./assets.mjs").catch(() => null);
  if (!t) return { ok: false, items: [], error: "assets-unavailable" };
  const raw = t.findingsOf(target) || [];
  const db = await openDb();
  const items = [];
  for (const f of raw) {
    const cves = Array.isArray(f.cve) && f.cve.length > 0
      ? f.cve.map((x) => String(x).toUpperCase())
      : (/^CVE-\d{4}-\d+$/i.test(String(f.templateId || "")) ? [String(f.templateId).toUpperCase()] : []);
    let intel = null;
    if (db && cves.length > 0) {
      try {
        const rows = db.prepare("SELECT " + CVE_COLS + " FROM cve WHERE cve = ? LIMIT 1").all(cves[0]);
        if (rows.length > 0) intel = normalizeRow(rows[0]);
      } catch { /* 查不到就算了 */ }
    }
    items.push({
      templateId: f.templateId || "",
      name: f.name || "",
      severity: f.severity || "info",
      matcher: f.matcher || "",
      matchedAt: f.matchedAt || "",
      firstSeen: f.firstSeen || "",
      lastSeen: f.lastSeen || "",
      cves,
      intel,
    });
  }
  const bySev = {};
  for (const it of items) bySev[it.severity] = (bySev[it.severity] || 0) + 1;
  return { ok: true, target: String(target || ""), items, count: items.length, bySev };
}

/** 诊断：控制台 `mp intel` 用。 */
export function intelStatus() {
  const kev = readKevCache();
  const nvd = readNvdCache();
  return {
    kev: {
      available: kev.available,
      path: kev.path,
      count: kev.count,
      version: kev.version,
      releasedAt: kev.releasedAt,
      ageHours: kev.ageHours,
      stale: kev.ageHours !== null && kev.ageHours > KEV_TTL_HOURS,
    },
    nvd: {
      cachedQueries: Object.keys(nvd).length,
      enabled: !envOff("MP_NVD"),
    },
    enabled: !envOff("MP_INTEL"),
  };
}
