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
