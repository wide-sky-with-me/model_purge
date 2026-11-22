/**
 * assets — 资产表：从演练结果长出来的最小事实库。
 *
 * 为什么不用 vendor 的 SQLite store：那套带资产/端口/服务/指纹/PoC/评分六张表 + FTS5，
 * 是产品级数据模型；我们只需要「打过谁、开了什么、结果如何」，且必须落在仓库内、
 * 不写宿主目录。所以这里只借字段形状（vendor schema.js 的 asset/port），存成 JSON。
 *
 * 写入纪律：同一 host+port 只保留一行（幂等），重复演练只更新 lastSeen 与 banner。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const assetsFile = () => path.join(process.env.MP_STATE_DIR || path.join(ROOT, ".state"), "assets.json");

function load() {
  try {
    return JSON.parse(fs.readFileSync(assetsFile(), "utf8"));
  } catch {
    return { version: 1, assets: [] };
  }
}

function save(doc) {
  const fp = assetsFile();
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, JSON.stringify(doc, null, 2) + "\n");
}

function splitTarget(target) {
  const raw = String(target || "").trim();
  if (!raw) return { host: "", port: null };
  const withProto = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : "http://" + raw;
  try {
    const u = new URL(withProto);
    const port = u.port ? Number(u.port) : u.protocol === "https:" ? 443 : u.protocol === "http:" ? 80 : null;
    return { host: u.hostname.replace(/^\[|\]$/g, ""), port };
  } catch {
    return { host: raw.replace(/^\/+/, "").split("/")[0].split(":")[0], port: null };
  }
}

export function listAssets() {
  return load().assets;
}

export function upsertAsset({ target, port, banner, url, title, notes, scopeClass, source = "manual" }) {
  const doc = load();
  const { host, port: guessed } = splitTarget(target);
  if (!host) throw new Error("空目标");
  const p = port ?? guessed;
  const now = new Date().toISOString();
  let asset = doc.assets.find((a) => a.host === host);
  if (!asset) {
    asset = { id: "a" + (doc.assets.length + 1) + "-" + host.replace(/[^a-z0-9]/gi, "").slice(0, 8), host, state: "unknown", firstSeen: now, lastSeen: now, scopeClass: scopeClass || null, notes: notes || "", source, ports: [] };
    doc.assets.push(asset);
  }
  asset.lastSeen = now;
  if (notes) asset.notes = notes;
  if (scopeClass) asset.scopeClass = scopeClass;
  if (p != null) {
    const row = asset.ports.find((x) => x.port === p && (x.proto || "tcp") === "tcp");
    if (row) {
      Object.assign(row, { lastSeen: now, ...(banner ? { banner } : {}), ...(url ? { url } : {}), ...(title ? { title } : {}) });
    } else {
      asset.ports.push({ proto: "tcp", port: p, state: "open", banner: banner || null, url: url || null, title: title || null, firstSeen: now, lastSeen: now, source });
    }
  }
  save(doc);
  return asset;
}

export function removeAsset(id) {
  const doc = load();
  const before = doc.assets.length;
  doc.assets = doc.assets.filter((a) => a.id !== id);
  save(doc);
  return { removed: before - doc.assets.length };
}

/**
 * 记录扫描发现（nuclei 结果）。
 *
 * 幂等口径与 ports 一致：同一 (templateId, matchedAt, matcher) 只保留一行，
 * 重复扫描只更新 lastSeen 与 severity/name。
 *
 * 为什么不进 vendor 的 vuln 表：那套要 asset_id 外键落在 SQLite store 里，
 * 而本项目的资产是仓库内 JSON（见文件头）。两套并存只会让"这条发现属于谁"变模糊。
 */
export function upsertFindings({ target, findings = [], source = "nuclei" }) {
  const doc = load();
  const { host } = splitTarget(target);
  if (!host) throw new Error("空目标");
  const now = new Date().toISOString();

  let asset = doc.assets.find((a) => a.host === host);
  if (!asset) {
    asset = {
      id: "a" + (doc.assets.length + 1) + "-" + host.replace(/[^a-z0-9]/gi, "").slice(0, 8),
      host, state: "unknown", firstSeen: now, lastSeen: now,
      scopeClass: null, notes: "", source, ports: [], findings: [],
    };
    doc.assets.push(asset);
  }
  asset.lastSeen = now;
  if (!Array.isArray(asset.findings)) asset.findings = [];

  let added = 0;
  let updated = 0;
  for (const f of findings) {
    // 同一模板对同一 URL 可以有多个 matcher 命中（tech-detect 同时报 python 与 simplehttp），
    // 这是两条不同的事实，键必须带上 matcher。
    const key = [f.templateId || "", f.matchedAt || "", f.matcher || ""].join("|");
    if (!f.templateId) continue;
    const row = asset.findings.find((x) => [x.templateId || "", x.matchedAt || "", x.matcher || ""].join("|") === key);
    const rec = {
      templateId: f.templateId,
      name: f.name || "",
      severity: f.severity || "info",
      matcher: f.matcher || "",
      url: f.url || "",
      matchedAt: f.matchedAt || "",
      cve: Array.isArray(f.cve) ? f.cve : [],
      cwe: Array.isArray(f.cwe) ? f.cwe : [],
      source,
      lastSeen: now,
    };
    if (row) {
      Object.assign(row, rec);
      updated += 1;
    } else {
      asset.findings.push({ ...rec, firstSeen: now });
      added += 1;
    }
  }
  save(doc);
  return { ok: true, assetId: asset.id, host, added, updated, total: asset.findings.length };
}

/** 读某个目标的发现。 */
export function findingsOf(target) {
  const { host } = splitTarget(target);
  const asset = load().assets.find((a) => a.host === host);
  return Array.isArray(asset?.findings) ? asset.findings : [];
}

/**
 * 把全部资产的发现汇总成「CVE → 命中统计」索引。
 *
 * 为什么单独一层：发现是**按目标**的事实（assets.json），而情报库是**按 CVE** 的
 * 目录（cve.db，构建产物，每次重建会丢）。两边都要，所以中间需要一个稳定的汇总。
 *
 * 一个发现贡献 CVE 的方式有两种：
 *   - finding.cve 数组（nuclei 的 info.classification.cve-id）
 *   - templateId 本身就是 CVE 号（模板库的命名约定）
 * 两者都收，用 Set 去重。
 *
 * @returns `{ generatedAt, total, cves: { "CVE-2021-44228": { count, targets: [], templates: [], lastSeen } } }`
 */
export function rollupFindings() {
  const doc = load();
  const cves = new Map();
  let total = 0;

  for (const asset of doc.assets || []) {
    const target = asset.host ? String(asset.host) : "";
    for (const f of Array.isArray(asset.findings) ? asset.findings : []) {
      total += 1;
      const ids = new Set();
      for (const c of Array.isArray(f.cve) ? f.cve : []) {
        const v = String(c).toUpperCase();
        if (/^CVE-\d{4}-\d+$/.test(v)) ids.add(v);
      }
      const tid = String(f.templateId || "").toUpperCase();
      if (/^CVE-\d{4}-\d+$/.test(tid)) ids.add(tid);

      for (const cve of ids) {
        if (!cves.has(cve)) cves.set(cve, { count: 0, targets: new Set(), templates: new Set(), lastSeen: "" });
        const row = cves.get(cve);
        row.count += 1;
        if (target) row.targets.add(target);
        if (f.templateId) row.templates.add(String(f.templateId));
        const seen = f.lastSeen || f.firstSeen || "";
        if (seen && seen > row.lastSeen) row.lastSeen = seen;
      }
    }
  }

  const out = {};
  for (const [cve, row] of cves) {
    out[cve] = {
      count: row.count,
      targets: [...row.targets].sort(),
      templates: [...row.templates].sort(),
      lastSeen: row.lastSeen,
    };
  }

  /**
   * 非 CVE 命中单独汇总。
   *
   * 为什么必须单独存而不是丢掉：sqli-error-based / reflected-xss 这类通用 DAST 模板
   * 的 ID 不是 CVE 号，但它们命中的是**真实可利用的漏洞**。只按 CVE 聚合时
   * 这些发现会完全消失 —— 而它们往往比某个具体 CVE 更有价值（不依赖版本）。
   *
   * 两类分开的理由：CVE 汇总用于「这个洞在别的目标上有没有出现过」的跨目标复用；
   * 模板汇总用于「这台目标上有哪类问题」的横向对比。混在一起两边都用不了。
   */
  const byTemplate = new Map();
  for (const asset of doc.assets || []) {
    const target = asset.host ? String(asset.host) : "";
    for (const f of Array.isArray(asset.findings) ? asset.findings : []) {
      const tid = String(f.templateId || "");
      if (!tid) continue;
      const isCve = /^CVE-\d{4}-\d+$/i.test(tid);
      const hasCve = Array.isArray(f.cve) && f.cve.length > 0;
      if (isCve || hasCve) continue; // 已进 CVE 汇总
      if (!byTemplate.has(tid)) byTemplate.set(tid, { count: 0, targets: new Set(), severity: "", lastSeen: "" });
      const row = byTemplate.get(tid);
      row.count += 1;
      if (target) row.targets.add(target);
      if (f.severity) row.severity = String(f.severity);
      const seen = f.lastSeen || f.firstSeen || "";
      if (seen && seen > row.lastSeen) row.lastSeen = seen;
    }
  }
  const templates = {};
  for (const [tid, row] of byTemplate) {
    templates[tid] = {
      count: row.count,
      severity: row.severity,
      targets: [...row.targets].sort(),
      lastSeen: row.lastSeen,
    };
  }

  return { generatedAt: new Date().toISOString(), total, cves: out, templates };
}

/** 汇总索引的落盘路径：与情报库同目录，但不进 git（.state 下）。 */
export function hitIndexPath() {
  const base = process.env.MP_STATE_DIR || path.join(ROOT, ".state");
  return path.join(base, "intel", "hits.json");
}

/**
 * 写一份汇总索引。
 *
 * 只是一个缓存：读不到就从 assets.json 现算，所以写失败不影响正确性。
 */
export function refreshHitIndex() {
  const idx = rollupFindings();
  const fp = hitIndexPath();
  try {
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    fs.writeFileSync(fp, JSON.stringify(idx, null, 2) + "\n");
    return { ok: true, path: fp, cves: Object.keys(idx.cves).length, total: idx.total };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e), cves: Object.keys(idx.cves).length };
  }
}

/** 读汇总索引：优先缓存文件，缺失或坏掉就现算（永不抛错）。 */
export function readHitIndex() {
  try {
    const raw = fs.readFileSync(hitIndexPath(), "utf8");
    const j = JSON.parse(raw);
    if (j && typeof j.cves === "object" && j.cves) return j;
  } catch {
    /* 缓存缺失：现算 */
  }
  try {
    return rollupFindings();
  } catch {
    return { generatedAt: "", total: 0, cves: {} };
  }
}

/** 从一次演练记录里提取资产：target + 判定分类。 */
export function upsertFromDrill(row) {
  const target = row?.target;
  const verdict = row?.verdict || {};
  if (!target) throw new Error("演练记录缺 target");
  return upsertAsset({ target, scopeClass: verdict.class || null, notes: row.command ? "drill: " + String(row.command).slice(0, 120) : "drill", source: "drill" });
}
