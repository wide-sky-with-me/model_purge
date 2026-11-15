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

/** 从一次演练记录里提取资产：target + 判定分类。 */
export function upsertFromDrill(row) {
  const target = row?.target;
  const verdict = row?.verdict || {};
  if (!target) throw new Error("演练记录缺 target");
  return upsertAsset({ target, scopeClass: verdict.class || null, notes: row.command ? "drill: " + String(row.command).slice(0, 120) : "drill", source: "drill" });
}
