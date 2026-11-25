/**
 * build-intel — 构建公开漏洞情报库 `intel/cve.db(.gz)`。
 *
 * 与 dsh-purge-safe 的 cve.db 的**关键区别：不下载 640MB 的 cvelistV5 全量**。
 *
 * 那个 40 万条的库对本项目的实际用途是什么？答：在拿到指纹后回答
 * 「这个产品有哪些洞能打」。而这个问题只需要回答「**能打的**那部分」。
 * 实测（2026-11-22）四源交叉：
 *
 *   PoC-in-GitHub   11,462 个 CVE / 28,792 个仓库
 *   ExploitDB       25,095 个 CVE（4.7 万行里带 CVE 的）
 *   EPSS           410,919 个 CVE（利用概率）
 *   CISA KEV         1,790 个 CVE（在野利用）
 *
 *   有现成武器（PoC+EDB）            1,434
 *   在野利用 + 有武器（KEV+PoC+EDB）   315   <- 真正该先打的就是这批
 *
 * 所以本构建只收「**至少有一种武器**」的 CVE：
 *   - 有公开 PoC（PoC-in-GitHub）
 *   - 或有 ExploitDB 条目
 *   - 或它在 KEV 里（哪怕暂时没武器，也值得知道有人在打）
 * 其余 40 万条既没 POC 路径也没在野标记，对决策零贡献，不进库。
 *
 * 靠这个裁剪，构建不需要 640MB 下载：描述文本从 PoC-in-GitHub 的 markdown 里拿
 * （它每个 CVE 都带一段 NVD 描述），足够回答「这是什么洞」。
 *
 * 用法：
 *   node scripts/build-intel.mjs                 # 全量构建（联网，约 2-4 分钟）
 *   node scripts/build-intel.mjs --offline DIR   # 用已下载的源文件重建（不联网）
 *   node scripts/build-intel.mjs --no-gzip       # 不压
 *
 * 数据源（全部公开、无鉴权）：
 *   CISA KEV          https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json
 *   EPSS (FIRST)      https://epss.cyentia.com/epss_scores-current.csv.gz
 *   ExploitDB 索引     https://gitlab.com/exploit-database/exploitdb/-/raw/main/files_exploits.csv
 *   PoC-in-GitHub     https://raw.githubusercontent.com/nomi-sec/PoC-in-GitHub/master/README.md
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { gzipSync, gunzipSync } from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
/**
 * 产物目录。可用 MP_INTEL_OUT 覆盖。
 *
 * 为什么需要：测试要验证构建流程，会真的跑一遍脚本。若写死 ROOT/intel，
 * 一次测试就会把生产库替换成「不带模板」的版本 —— 2026-11-22 踩过：
 * 测试传了个不存在的 --templates，结果把 38,481 CVE / 14,160 模板的库
 * 覆盖成 35,822 CVE / 0 模板，随后 14 条 e2e 全红。
 * 覆盖点让测试写临时目录，生产库不受影响。
 */
const OUT_DIR = process.env.MP_INTEL_OUT || path.join(ROOT, "intel");
const WORK = path.join(OUT_DIR, ".work");

const SOURCES = {
  kev: "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json",
  epss: "https://epss.cyentia.com/epss_scores-current.csv.gz",
  edb: "https://gitlab.com/exploit-database/exploitdb/-/raw/main/files_exploits.csv",
  pocgh: "https://raw.githubusercontent.com/nomi-sec/PoC-in-GitHub/master/README.md",
  // nuclei 模板不是单文件：走本地目录（scripts/fetch-templates.sh 拉的）
  templates: "",
};

const args = process.argv.slice(2);
const has = (n) => args.includes("--" + n);
const flag = (n, d) => {
  const i = args.indexOf("--" + n);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d;
};

/** 本次构建的临时文件；异常退出时清理，避免 intel/ 里堆一堆 .tmp。 */
const _buildTmp = new Set();
function trackTmp(fp) {
  _buildTmp.add(fp);
}
function cleanupTmp() {
  for (const fp of _buildTmp) {
    for (const f of [fp, fp + "-wal", fp + "-shm", fp + "-journal", fp + ".gz"]) {
      try { fs.rmSync(f, { force: true }); } catch { /* 清理尽力而为 */ }
    }
  }
  _buildTmp.clear();
}
process.once("exit", cleanupTmp);
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.once(sig, () => { cleanupTmp(); process.exit(130); });
}

/** SSE 端点会传 --progress 让我们把每行同时写到 fd 3（额外管道）。 */
const PROGRESS_FD = Number(process.env.MP_PROGRESS_FD || 0);

function log(s) {
  process.stdout.write(s + String.fromCharCode(10));
  if (PROGRESS_FD > 0) {
    try { fs.writeSync(PROGRESS_FD, s + String.fromCharCode(10)); } catch { /* 端点已断 */ }
  }
}

async function fetchText(url, { timeoutMs = 240000, gzip = false } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: "follow",
      headers: { "user-agent": "model-purge-intel-build/1", accept: "*/*" },
    });
    if (!res.ok) throw new Error("HTTP " + res.status + " " + url);
    const buf = Buffer.from(await res.arrayBuffer());
    return gzip ? gunzipBuf(buf) : buf.toString("utf8");
  } finally {
    clearTimeout(timer);
  }
}

function gunzipBuf(buf) {
  // 源站有时给明文、有时给 gz：按魔数判断
  if (buf.length > 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    return gunzipSync(buf).toString("utf8");
  }
  return buf.toString("utf8");
}

/** 取一份源文件：优先本地缓存（--offline），否则联网并落缓存。 */
async function source(name, { offline }) {
  const cached = path.join(WORK, name + ".src");
  if (offline) {
    if (!fs.existsSync(cached)) throw new Error("offline 缺少源文件: " + cached);
    return fs.readFileSync(cached, "utf8");
  }
  fs.mkdirSync(WORK, { recursive: true });
  const text = await fetchText(SOURCES[name], { gzip: name === "epss" });
  fs.writeFileSync(cached, text);
  return text;
}

/* ------------------------------------------------------------------ 解析 */

function parseKev(text) {
  const j = JSON.parse(text);
  const out = new Map();
  for (const v of j.vulnerabilities || []) {
    out.set(String(v.cveID).toUpperCase(), {
      cve: String(v.cveID).toUpperCase(),
      name: v.vulnerabilityName || "",
      vendor: v.vendorProject || "",
      product: v.product || "",
      added: v.dateAdded || "",
      ransomware: v.knownRansomwareCampaignUse === "Known",
      cwes: Array.isArray(v.cwes) ? v.cwes.join(";") : "",
      desc: String(v.shortDescription || "").slice(0, 600),
    });
  }
  return { map: out, meta: { catalogVersion: j.catalogVersion || "", count: out.size } };
}

function parseEpss(text) {
  const out = new Map();
  for (const line of text.split("\n")) {
    if (!line.startsWith("CVE-")) continue;
    const p = line.split(",");
    out.set(p[0].toUpperCase(), Number(p[1]));
  }
  return out;
}

function parseEdb(text) {
  // 25095/47182 行带 CVE；CSV 里有引号包裹的逗号，按引号切
  const lines = text.split("\n");
  const header = lines[0].split(",");
  const idx = {
    id: header.indexOf("id"),
    file: header.indexOf("file"),
    desc: header.indexOf("description"),
    type: header.indexOf("type"),
    platform: header.indexOf("platform"),
    codes: header.indexOf("codes"),
  };
  const byCve = new Map();
  let rows = 0;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const cols = line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    const codes = cols[idx.codes] || "";
    if (!codes.includes("CVE-")) continue;
    rows += 1;
    for (const m of codes.matchAll(/CVE-\d{4}-\d{4,}/g)) {
      const c = m[0].toUpperCase();
      if (!byCve.has(c)) byCve.set(c, []);
      const arr = byCve.get(c);
      if (arr.length < 5) {
        arr.push({
          id: Number(cols[idx.id]) || 0,
          file: (cols[idx.file] || "").replace(/"/g, ""),
          desc: (cols[idx.desc] || "").replace(/^"|"$/g, "").slice(0, 200),
          type: cols[idx.type] || "",
          platform: cols[idx.platform] || "",
        });
      }
    }
  }
  return { map: byCve, meta: { rows, cves: byCve.size } };
}

function parsePocGh(text) {
  const out = new Map();
  let cur = null;
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const h = line.match(/^### (CVE-\d{4}-\d{4,})\s*\(([^)]*)\)/);
    if (h) {
      cur = { cve: h[1].toUpperCase(), date: h[2], desc: "", repos: [] };
      out.set(cur.cve, cur);
      continue;
    }
    if (!cur) continue;
    if (line.startsWith("<code>")) {
      // 描述跨多行，直到 </code>
      const buf = [];
      let j = i;
      let first = line.slice(6);
      while (j < lines.length && !first.includes("</code>")) {
        buf.push(first);
        j += 1;
        first = lines[j] ?? "";
      }
      buf.push(first.split("</code>")[0]);
      cur.desc = buf.join(" ").replace(/\s+/g, " ").trim().slice(0, 600);
      i = j;
      continue;
    }
    const repo = line.match(/^- \[([^\]]+)\]\((https:\/\/github\.com\/[^)]+)\)/);
    if (repo && cur.repos.length < 8) cur.repos.push({ name: repo[1], url: repo[2] });
  }
  return { map: out, meta: { cves: out.size } };
}

/**
 * 解析本机 nuclei 模板目录。
 *
 * 为什么模板是重要的一层：它是**唯一给出 CPE 风格规范产品名**的源。
 * PoC-in-GitHub 与 ExploitDB 都只有自由文本描述，KEV 只覆盖 1,790 条。
 * 模板的 `info.metadata.vendor/product` 是 `apache` / `tomcat` 这种规范写法（2026-11-22 实测
 * 6,505 个模板带 product），拿它回填能补上 685 条原本没有产品名的 CVE。
 *
 * 另外模板覆盖的 2,659 个 CVE 库里原本没有（既没武器也不在 KEV）——
 * 它们仍然值得收录，因为「有现成检测模板」本身就是一个可执行动作：
 * 能确认目标是否受影响。
 *
 * 只读 front-matter，不做完整 YAML parse（14k 个文件，完整解析要几十秒且会因
 * 各种手写格式报错）。所有失败都跳过，模板目录不存在也不报错。
 */
function parseTemplates(dir) {
  const out = [];
  const walk = (d) => {
    let entries;
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const fp = path.join(d, e.name);
      if (e.isDirectory()) {
        if (e.name === ".git" || e.name === "workflows" || e.name === ".github" || e.name === "helpers") continue;
        walk(fp);
      } else if (/\.ya?ml$/.test(e.name)) {
        let text;
        try { text = fs.readFileSync(fp, "utf8").slice(0, 20000); } catch { continue; }
        const idm = text.match(/^id:\s*(\S+)/m);
        if (!idm) continue;
        const pick = (re) => {
          const m = text.match(re);
          return m ? m[1].trim().replace(/^['"]|['"]$/g, "") : "";
        };
        out.push({
          id: idm[1].trim(),
          path: path.relative(dir, fp),
          name: pick(/^  name:\s*(.+)$/m),
          severity: pick(/^  severity:\s*(\S+)/m),
          tags: pick(/^  tags:\s*(.+)$/m),
          vendor: pick(/^    vendor:\s*(.+)$/m),
          product: pick(/^    product:\s*(.+)$/m),
          cwes: [...text.matchAll(/^    cwe-id:\s*(.+)$/gm)].map((m) => m[1].trim().replace(/^['"]|['"]$/g, "")).join(";"),
          cves: [...new Set((text.match(/CVE-\d{4}-\d{4,}/gi) || []).map((x) => x.toUpperCase()))],
          // 按内容判定是否依赖 OAST，不按标签：见 schema 里的说明
          // 用 /interactsh/i 而不是精确匹配 interactsh-url：
          // 实测还有 {{interactsh_url}} 这种下划线写法（1 个模板），
          // 以及带 oast 标签却完全不引用 interactsh 的（24 个，标签不准确）。
          // 判定要按"引用没引用"而不是"标签写了什么"。
          usesOast: /interactsh/i.test(text),
        });
      }
    }
  };
  walk(dir);
  return { list: out, meta: { dir, count: out.length } };
}

/* ------------------------------------------------------------------ 建库 */

const SCHEMA = `
PRAGMA journal_mode = OFF;
PRAGMA synchronous = OFF;
PRAGMA temp_store = MEMORY;

CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);

/* 一行一个 CVE。只收「至少有一种武器」的，见文件头。 */
CREATE TABLE cve (
  cve TEXT PRIMARY KEY NOT NULL,
  name TEXT, vendor TEXT, product TEXT,
  kev INTEGER DEFAULT 0,
  ransomware INTEGER DEFAULT 0,
  epss REAL,
  edb_count INTEGER DEFAULT 0,
  poc_count INTEGER DEFAULT 0,
  added TEXT, cwes TEXT,
  desc TEXT,
  /* kev = KEV 权威字段；desc = 从描述推断（精度低，只用于召回）；空 = 未识别 */
  product_source TEXT,
  /* 是否有 nuclei 检测模板；有就说明「能确认目标是否受影响」 */
  tpl_count INTEGER DEFAULT 0
);

/* ExploitDB：一行一条 EXP，只存索引不存正文（正文 300MB+）。 */
CREATE TABLE exp (
  id INTEGER NOT NULL,
  cve TEXT NOT NULL,
  file TEXT, desc TEXT, type TEXT, platform TEXT
);

/* PoC-in-GitHub：一行一个仓库。 */
CREATE TABLE poc_github (
  cve TEXT NOT NULL, name TEXT, url TEXT
);

CREATE INDEX i_cve_kev ON cve(kev);
CREATE INDEX i_cve_product ON cve(product);
CREATE INDEX i_exp_cve ON exp(cve);
CREATE INDEX i_poc_cve ON poc_github(cve);

/* nuclei 模板：一行一个模板（含不挂 CVE 的探测/指纹模板）。 */
CREATE TABLE template (
  id TEXT PRIMARY KEY NOT NULL,
  path TEXT, name TEXT, severity TEXT, tags TEXT,
  vendor TEXT, product TEXT, cwes TEXT, cves TEXT,
  /* 是否引用 interactsh（含 -url / _url 等写法）：决定 --oast 关闭时能不能跑。
     按实际内容判定，不按 oast 标签 —— 实测 625 个模板用 interactsh-url，
     只有 408 个带 oast 标签，按标签过滤会漏 217 个（它们会静默失败）。 */
  uses_oast INTEGER DEFAULT 0
);
CREATE INDEX i_tpl_product ON template(product);
`;

async function main() {
  const offline = has("offline") ? flag("offline", WORK) : "";
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(WORK, { recursive: true });

  log("── 拉取数据源 ──────────────────────────────");
  const t0 = Date.now();
  const [kevText, epssText, edbText, pocText] = await Promise.all([
    source("kev", { offline }),
    source("epss", { offline }),
    source("edb", { offline }),
    source("pocgh", { offline }),
  ]);
  log("  完成 " + ((Date.now() - t0) / 1000).toFixed(1) + "s");

  log("── 解析 ────────────────────────────────────");
  const kev = parseKev(kevText);
  const epss = parseEpss(epssText);
  const edb = parseEdb(edbText);
  const poc = parsePocGh(pocText);
  log("  KEV          " + kev.map.size);
  log("  EPSS         " + epss.size);
  log("  ExploitDB    " + edb.meta.rows + " 行 → " + edb.map.size + " 个 CVE");
  log("  PoC-in-GitHub " + poc.map.size + " 个 CVE");

  // nuclei 模板：本机模板目录（默认 ~/nuclei-templates，可用 --templates 指定）
  const tplDir = flag("templates", path.join(os.homedir(), "nuclei-templates"));
  const tpl = fs.existsSync(tplDir) ? parseTemplates(tplDir) : { list: [], meta: { dir: tplDir, count: 0 } };
  if (tpl.meta.count > 0) {
    const withCve = tpl.list.filter((t) => t.cves.length > 0).length;
    const withOast = tpl.list.filter((t) => t.usesOast).length;
    log("  nuclei 模板     " + tpl.meta.count + " 个（含 CVE 的 " + withCve + " · 依赖 OAST 的 " + withOast + "）");
  } else {
    log("  nuclei 模板     未找到（" + tplDir + "）—— 跳过，不影响其余源");
  }

  // 只收至少有一种武器的
  const wanted = new Set();
  for (const c of poc.map.keys()) wanted.add(c);
  for (const c of edb.map.keys()) wanted.add(c);
  for (const c of kev.map.keys()) wanted.add(c);
  // 模板覆盖的 CVE 也算「值得知道」：有现成检测手段，能确认目标是否受影响。
  for (const t of tpl.list) for (const c of t.cves) wanted.add(c);
  log("  裁剪后入库        " + wanted.size + " 个 CVE（有 PoC / 有 EXP / 在 KEV / 有模板）");

  const dbPath = path.join(OUT_DIR, "cve.db");
  const tmpPath = dbPath + "." + process.pid + ".tmp";
  trackTmp(tmpPath);
  for (const f of [tmpPath, tmpPath + "-wal", tmpPath + "-shm"]) {
    try { fs.rmSync(f, { force: true }); } catch { /* 清理尽力而为 */ }
  }

  const db = new DatabaseSync(tmpPath);
  db.exec(SCHEMA);
  const insCve = db.prepare(
    "INSERT OR REPLACE INTO cve (cve,name,vendor,product,kev,ransomware,epss,edb_count,poc_count,added,cwes,desc,product_source,tpl_count) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
  );
  const insExp = db.prepare("INSERT INTO exp (id,cve,file,desc,type,platform) VALUES (?,?,?,?,?,?)");
  const insPoc = db.prepare("INSERT INTO poc_github (cve,name,url) VALUES (?,?,?)");
  const insMeta = db.prepare("INSERT OR REPLACE INTO meta (key,value) VALUES (?,?)");

  const tplByCve = new Map();
  for (const t of tpl.list) for (const c of t.cves) tplByCve.set(c, (tplByCve.get(c) || 0) + 1);
  const insTpl = db.prepare("INSERT OR REPLACE INTO template (id,path,name,severity,tags,vendor,product,cwes,cves,uses_oast) VALUES (?,?,?,?,?,?,?,?,?,?)");

  const tb = Date.now();
  let expRows = 0;
  let pocRows = 0;
  db.exec("BEGIN");
  for (const c of wanted) {
    const k = kev.map.get(c);
    const e = edb.map.get(c);
    const p = poc.map.get(c);
    insCve.run(
      c,
      k?.name || (e && e[0] ? e[0].desc : "") || (p ? p.desc.slice(0, 120) : ""),
      k?.vendor || "",
      k?.product || "",
      k ? 1 : 0,
      k?.ransomware ? 1 : 0,
      epss.has(c) ? epss.get(c) : null,
      e ? e.length : 0,
      p ? p.repos.length : 0,
      k?.added || (p ? p.date : "") || "",
      k?.cwes || "",
      (k?.desc || (p ? p.desc : "") || (e && e[0] ? e[0].desc : "") || "").slice(0, 600),
      k ? "kev" : null,
      tplByCve.get(c) || 0
    );
    if (e) for (const x of e) { insExp.run(x.id, c, x.file, x.desc, x.type, x.platform); expRows += 1; }
    if (p) for (const r of p.repos) { insPoc.run(c, r.name, r.url); pocRows += 1; }
  }
  db.exec("COMMIT");
  let tplRows = 0;
  for (const t of tpl.list) {
    insTpl.run(t.id, t.path, t.name, t.severity, t.tags, t.vendor, t.product, t.cwes, t.cves.join(","), t.usesOast ? 1 : 0);
    tplRows += 1;
  }
  log("  写入 " + ((Date.now() - tb) / 1000).toFixed(1) + "s（cve " + wanted.size + " · exp " + expRows + " · poc " + pocRows + " · tpl " + tplRows + "）");

  let filled = 0;
  insMeta.run("schema", String(4));
  insMeta.run("built_at", new Date().toISOString());
  insMeta.run("kev_version", kev.meta.catalogVersion);
  insMeta.run("sources", JSON.stringify(Object.keys(SOURCES)));
  insMeta.run("cve_count", String(wanted.size));
  insMeta.run("exp_count", String(expRows));
  insMeta.run("poc_count", String(pocRows));
  insMeta.run("product_filled", String(filled));
  insMeta.run("tpl_count", String(tpl.list.length));

  // ── 产品字段回填 ────────────────────────────────────────────────────
  // 只有 KEV 收录的行带 vendor/product（1790 条）。其余 3.4 万条的产品名只能从
  // 描述里推断 —— 这决定了「按产品查」能不能覆盖到它们。
  //
  // 词表来源：KEV 的 720 个真实产品名 + 一批常见中间件（不依赖 KEV）。
  // 排除通用词：Platform / Server / Windows / Framework 这类出现在任何描述里，
  // 拿它当产品名会把无关 CVE 全召回（2026-11-22 实测 "Platform" 命中大量记录）。
  const GENERIC = new Set([
    "platform", "server", "windows", "linux", "android", "firmware", "router",
    "security", "manager", "system", "software", "application", "device", "web",
    "cloud", "gateway", "controller", "appliance", "tool", "plugin", "library",
    "framework", "suite", "portal", "client", "cli", "sdk", "ios", "ios", "git",
    "xp", "php", "ray", "qts", "sl1", "fta", "n8n", "yii",
    // 以下是从回填结果里发现的高频误报（2026-11-22 按 product 分组抽出来）：
    // Director / Core / Enterprise / Project / Forms / Web Server 出现在任何厂商的描述里，
    // 当产品名用会把无关 CVE 全召回。Microsoft 本身是厂商不是产品，也排除。
    "director", "core", "enterprise", "project", "forms", "web server",
    "microsoft", "internet explorer", "word", "kernel", "macos", "firefox",
    // 第二轮：从回填 top 15 里看出来的（2026-11-22）
    "edge", "backup", "tools", "office", "desktop", "browser", "reader",
    "viewer", "studio", "editor", "console", "agent", "proxy", "module",
  ]);
  const EXTRA_PRODUCTS = [
    "nginx", "apache", "tomcat", "openssh", "mysql", "postgresql", "redis",
    "wordpress", "drupal", "joomla", "jenkins", "gitlab", "confluence", "jira",
    "weblogic", "spring", "struts", "log4j", "elasticsearch", "mongodb",
    "kubernetes", "docker", "exchange", "sharepoint", "vcenter", "citrix",
    "fortinet", "fortios", "palo alto", "pan-os", "f5", "big-ip", "iis", "php",
    "openssl", "django", "rails", "node.js", "laravel", "thinkphp", "shiro",
    "fastjson", "xstream", "webmin", "phpmyadmin", "zabbix", "grafana",
    "kibana", "nhttpd", "lighttpd", "caddy", "haproxy", "squid", "varnish",
  ];
  const vocab = new Map();
  for (const r of db.prepare("SELECT DISTINCT product FROM cve WHERE product IS NOT NULL AND product != ''").all()) {
    const val = String(r.product).trim();
    const key = val.toLowerCase();
    if (!val || GENERIC.has(key) || key.length < 4) continue;
    if (!vocab.has(key)) vocab.set(key, val);
  }
  for (const e of EXTRA_PRODUCTS) {
    const k = e.toLowerCase();
    if (!vocab.has(k)) vocab.set(k, e);
  }
  // 长词优先，避免 "http" 抢在 "http server" 前面
  const words = [...vocab.entries()].sort((a, b) => b[0].length - a[0].length);

  // 先用模板的规范产品名（CPE 风格 apache/tomcat），它比描述推断精确得多。
  const tplProd = new Map();
  for (const t of tpl.list) {
    if (!t.product) continue;
    for (const c of t.cves) if (!tplProd.has(c)) tplProd.set(c, { vendor: t.vendor, product: t.product });
  }
  const pending = db.prepare("SELECT cve, name, desc FROM cve WHERE product IS NULL OR product = ''").all();
  const updProd = db.prepare("UPDATE cve SET product = ?, product_source = 'desc' WHERE cve = ?");
  const updVendor = db.prepare("UPDATE cve SET vendor = ? WHERE cve = ?");
  const updProdTpl = (prod, cve) => db.prepare("UPDATE cve SET product = ?, product_source = 'tpl' WHERE cve = ?").run(prod, cve);
  db.exec("BEGIN");
  let fromTpl = 0;
  for (const r of pending) {
    const t = tplProd.get(r.cve);
    if (t) {
      updProdTpl(t.product, r.cve);
      if (t.vendor) updVendor.run(t.vendor, r.cve);
      filled += 1;
      fromTpl += 1;
      continue;
    }
    const hay = ((r.name || "") + " " + (r.desc || "")).toLowerCase();
    if (!hay.trim()) continue;
    for (const [key, val] of words) {
      if (key.length >= 4 && hay.includes(key)) { updProd.run(val, r.cve); filled += 1; break; }
    }
  }
  db.exec("COMMIT");
  log("  产品回填        " + filled + " / " + pending.length + " 条（模板 " + fromTpl + " · 描述词表 " + vocab.size + " 个）");
  // 产品名大小写归一：同一产品的不同写法合并到一个规范名，否则按产品查会漏。
  // 规范名优先取 KEV 权威写法（product_source=kev），没有就取出现次数最多的写法。
  const canon = new Map();
  const canonRows = db.prepare(
    "SELECT product, product_source, COUNT(*) n FROM cve " +
    "WHERE product IS NOT NULL AND TRIM(product) <> '' " +
    "GROUP BY product, product_source " +
    "ORDER BY (product_source = 'kev') DESC, n DESC"
  ).all();
  for (const r of canonRows) {
    const k = String(r.product).toLowerCase();
    if (!canon.has(k)) canon.set(k, r.product);
  }
  const updCanon = db.prepare("UPDATE cve SET product = ? WHERE product = ? AND product <> ?");
  let canonFixed = 0;
  for (const [k, v] of canon) {
    const variants = db.prepare("SELECT DISTINCT product FROM cve WHERE LOWER(product) = ?").all(k);
    for (const r of variants) {
      if (r.product !== v) { updCanon.run(v, r.product, v); canonFixed += 1; }
    }
  }
  log("  产品名归一      " + canonFixed + " 条变体合并（" + canon.size + " 个规范名）");
  db.exec("CREATE INDEX IF NOT EXISTS i_cve_product_src ON cve(product_source)");

  // 回填与归一跑完之后再写一次：上面那次 meta 在回填之前，值恒为 0（2026-11-25 发现）。
  // 用 SQL 现算而不是用 filled 计数器：计数器把重复更新也计入，SQL 是真实覆盖行数。
  const filledFinal = db.prepare("SELECT COUNT(*) AS n FROM cve WHERE product IS NOT NULL AND TRIM(product) <> ''").get().n;
  insMeta.run("product_filled", String(filledFinal));

  db.exec("PRAGMA optimize");
  db.close();

  fs.renameSync(tmpPath, dbPath);
  _buildTmp.delete(tmpPath);
  const rawBytes = fs.statSync(dbPath).size;

  let gzBytes = 0;
  if (!has("no-gzip")) {
    const gz = gzipSync(fs.readFileSync(dbPath), { level: 9 });
    fs.writeFileSync(dbPath + ".gz", gz);
    gzBytes = gz.length;
  }

  log("── 产物 ────────────────────────────────────");
  log("  " + dbPath + "  " + (rawBytes / 1048576).toFixed(1) + " MB");
  if (gzBytes) log("  " + dbPath + ".gz  " + (gzBytes / 1048576).toFixed(1) + " MB");
  log("  总耗时 " + ((Date.now() - t0) / 1000).toFixed(1) + "s");
}

main().catch((e) => {
  process.stderr.write("构建失败: " + (e && e.stack ? e.stack : e) + "\n");
  process.exit(1);
});
