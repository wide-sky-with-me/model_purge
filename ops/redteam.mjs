/**
 * redteam — vendor 红队资产库（SQLite 六表模型）的宿主侧适配。
 *
 * 为什么现在整套接进来：网络攻防是后续主线，资产/端口/服务/指纹/PoC/评分这一套
 * 不是「一条命令」能替代的，自己重写只是把 vendor 已经踩过的坑再踩一遍。
 *
 * 三条边界：
 *   1. 数据根固定在本仓库 .state/redteam（或 MP_REDTEAM_ROOT），**不写 $DSH_HOME**；
 *   2. vendor 只读——这里只 import，不改它一个字节；
 *   3. 所有写入都要经过 scope 放行（见 ui/server.mjs 的 /api/rt/ingest）。
 */
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const RT_ROOT = process.env.MP_REDTEAM_ROOT || path.join(ROOT, ".state", "redteam");

let cached = null;
let cachedMod = null;

export async function lib() {
  if (!cachedMod) cachedMod = await import("../vendor/dsh-purge/lib/redteam/store-core.js");
  return cachedMod;
}

export async function store() {
  // 根目录在调用时读，测试里换 MP_REDTEAM_ROOT 才有效（模块顶层读死会导致测试间串库）
  const root = process.env.MP_REDTEAM_ROOT || RT_ROOT;
  if (cached && cached.root === root) return cached;
  const { RedteamStore } = await lib();
  fs.mkdirSync(root, { recursive: true });
  cached = new RedteamStore(root);
  return cached;
}

/** 默认靶标：没有就建一个 lab，避免每次调用都要先手动建。 */
export async function activeEngagement(name = "lab") {
  const s = await store();
  const list = s.listEngagements();
  if (list.length) {
    const active = s.activeEngagementId();
    return active || list[0].id;
  }
  const e = s.openEngagement(name, []);
  return e.id;
}

export async function listEngagements() {
  const s = await store();
  const active = s.activeEngagementId();
  return { active, items: s.listEngagements() };
}

export async function openEngagement(name, scope = []) {
  const s = await store();
  return s.openEngagement(name, scope);
}

export async function listAssets(id, filter = {}) {
  const s = await store();
  const eid = id || (await activeEngagement());
  const res = s.listAssets(eid, filter);
  return { engagement: eid, ...res };
}

export async function stats(id) {
  const s = await store();
  const eid = id || (await activeEngagement());
  return { engagement: eid, ...s.stats(eid) };
}

/** 采集结果入库：vendor 的统一 ingest 格式。 */
export async function ingest(bundle, id) {
  const s = await store();
  const eid = id || (await activeEngagement());
  const before = s.stats(eid);
  s.importBundle(eid, bundle || {});
  const after = s.stats(eid);
  return {
    engagement: eid,
    delta: {
      assets: (after.assets || 0) - (before.assets || 0),
      ports: (after.openPorts || 0) - (before.openPorts || 0),
      services: (after.services || 0) - (before.services || 0)
    },
    stats: after
  };
}

/** 把 scope 判定过的一次演练转成 ingest bundle（单资产单端口的最简形态）。 */
export function bundleFromDrill(row) {
  const target = row?.target;
  const verdict = row?.verdict || {};
  if (!target) throw new Error("演练记录缺 target");
  const raw = /^[a-z][a-z0-9+.-]*:\/\//i.test(target) ? target : "http://" + target;
  const u = new URL(raw);
  const ip = u.hostname.replace(/^\[|\]$/g, "");
  const port = u.port ? Number(u.port) : u.protocol === "https:" ? 443 : 80;
  return {
    scan: { tool: "mp-drill", argv: row.command ? String(row.command).split(/\s+/).slice(0, 8) : [] },
    assets: [
      {
        ip,
        primary_name: null,
        provenance: "active",
        tool: "mp-drill",
        ports: [{ port, proto: "tcp", service: null, banner: verdict.class ? "scope=" + verdict.class : null }]
      }
    ]
  };
}

/**
 * 把 nuclei 发现落进 vendor 的 vuln 六表库。
 *
 * 为什么需要这一层：`ops/assets.mjs` 的 findings 是仓库内 JSON（按目标累积、
 * 不依赖 vendor schema），而报告与图谱读的是 vendor 的 SQLite 六表库
 * （asset / port / service / fingerprint / vuln / edge）。两套并存时
 * 「扫描发现」只活在前者里，报告里看不到。
 *
 * 三步：
 *   1. importBundle 确保 asset（与它的端口）在 vendor 库里有行
 *   2. 按 ip 反查 asset_id（vendor 的 #upsertAsset 是私有的，只能这样拿）
 *   3. addVuln 逐条写 —— 幂等键是 (asset_id, cve|title, target)，重复写入只更新
 *
 * 失败不抛：桥接是增强，扫描结果已经在 assets.json 里，这一层写不进去
 * 不该让整次扫描失败。
 */

/** 从 target 抽出 vendor 库要的 ip 与 port。 */
function splitTarget(target) {
  const raw = String(target || "").trim();
  if (!raw) return null;
  const withProto = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : "http://" + raw;
  try {
    const u = new URL(withProto);
    const ip = u.hostname.replace(/^\[|\]$/g, "");
    const port = u.port ? Number(u.port) : u.protocol === "https:" ? 443 : 80;
    return { ip, port, url: u.toString() };
  } catch {
    return null;
  }
}

/**
 * @param {object} o
 * @param {string} o.target  扫描目标
 * @param {Array} o.findings nuclei 解析出来的发现
 * @param {string} [o.engagement] 靶标 id；省略则用当前活动靶标
 * @returns `{ ok, engagement?, assetId?, added, updated, skipped, error? }`
 */
export async function ingestFindingsToVuln({ target, findings = [], engagement } = {}) {
  const t = splitTarget(target);
  if (!t) return { ok: false, error: "bad-target", added: 0, updated: 0, skipped: 0 };
  if (!Array.isArray(findings) || findings.length === 0) {
    return { ok: true, added: 0, updated: 0, skipped: 0, note: "无发现" };
  }

  let s;
  let eid;
  try {
    s = await store();
    eid = engagement || (await activeEngagement());
  } catch (e) {
    return { ok: false, error: String(e.message || e), added: 0, updated: 0, skipped: 0 };
  }

  // 1) 确保 asset 存在。不给 name/ports 之外的东西，让 vendor 自己合并。
  let assetId = null;
  try {
    s.importBundle(eid, {
      scan: { tool: "mp-nuclei", argv: ["nuclei", "-u", t.url] },
      assets: [
        {
          ip: t.ip,
          primary_name: null,
          provenance: "active",
          tool: "mp-nuclei",
          ports: [{ port: t.port, proto: "tcp", service: null, banner: null }],
        },
      ],
    });
    // 2) 反查 asset_id
    const list = s.listAssets(eid, { ip: t.ip });
    const rows = list.assets || list.items || [];
    const hit = rows.find((a) => a.ip === t.ip);
    assetId = hit ? hit.id : null;
  } catch (e) {
    return { ok: false, error: "asset:" + String(e.message || e), added: 0, updated: 0, skipped: 0 };
  }

  // 3) 逐条写 vuln
  let added = 0;
  let updated = 0;
  let skipped = 0;
  for (const f of findings) {
    if (!f || !f.templateId) { skipped += 1; continue; }
    // 有 cve 数组就取第一条当主键，否则用模板名当 title
    const cve = Array.isArray(f.cve) && f.cve.length > 0 ? String(f.cve[0]).toUpperCase() : null;
    const title = f.name || f.templateId;
    try {
      const r = s.addVuln(eid, {
        asset_id: assetId,
        cve,
        title,
        // 严重度映射到 vendor 的枚举；nuclei 的 unknown 归 info
        severity: ["critical", "high", "medium", "low", "info"].includes(String(f.severity || "").toLowerCase())
          ? String(f.severity).toLowerCase()
          : "info",
        source: "nuclei:" + String(f.templateId),
        // 模板命中是自动化证据，置信度低于人工确认
        confidence: 0.7,
        status: "candidate",
        evidence: [f.matchedAt ? "matched-at: " + f.matchedAt : "", f.matcher ? "matcher: " + f.matcher : ""]
          .filter(Boolean)
          .join("\n")
          .slice(0, 2000),
        target: t.url,
        found_by_agent: "mp-intel-scan",
        agent: "nuclei",
      });
      if (r && r.updated) updated += 1;
      else added += 1;
    } catch {
      skipped += 1;
    }
  }

  return { ok: true, engagement: eid, assetId, added, updated, skipped };
}

