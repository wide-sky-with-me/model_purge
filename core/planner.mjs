/**
 * planner — capability + variants → 这一版宿主该用哪组补丁。
 *
 * 变体表是数据，不是代码里的 if-else：加一个宿主版本 = 加一个 json 文件。
 * 匹配顺序：layout + versionPrefix + requiresNeedles + requiresPackages，全中才算命中；
 * 都不中落到 _default.json，doctor 会标 "variant: default(fallback)"。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const VARIANTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "variants");

export function listVariants() {
  return fs
    .readdirSync(VARIANTS)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(path.join(VARIANTS, f), "utf8")))
    .sort((a, b) => (b.match?.versionPrefix?.length || 0) - (a.match?.versionPrefix?.length || 0));
}

function matches(variant, cap) {
  const m = variant.match || {};
  if (m.layout && m.layout !== cap.layout) return false;
  if (m.versionPrefix && !String(cap.dshVersion).startsWith(m.versionPrefix)) return false;
  for (const needle of m.requiresNeedles || []) {
    if (!(cap.needles?.[needle] || []).length) return false;
  }
  for (const pkg of m.requiresPackages || []) {
    if (!cap.packages?.[pkg]) return false;
  }
  for (const pkg of m.forbidsPackages || []) {
    if (cap.packages?.[pkg]) return false;
  }
  return true;
}

function parseSemverKey(ver = "") {
  const m = String(ver || "").match(/^v?(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?/);
  if (!m) return null;
  // 同一 X.Y.Z 内：已审校的最新 rc 拥有最全的退役列表；跨 X.Y.Z 时先比主次补丁号
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] ? Number(m[4]) : 0];
}

function cmpTuple(a, b) {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

export function chooseVariant(cap) {
  const all = listVariants();
  const hit = all.filter((v) => v.id !== "_default").find((v) => matches(v, cap));
  if (hit) return { variant: hit, fallback: false };
  const def = all.find((v) => v.id === "_default") || { id: "_default", disabledIds: [] };
  const hostTuple = parseSemverKey(cap?.dshVersion);
  if (hostTuple) {
    const candidates = all
      .filter((v) => v.id !== "_default" && parseSemverKey(v.match?.versionPrefix || v.id))
      .sort((a, b) => cmpTuple(parseSemverKey(b.match?.versionPrefix || b.id), parseSemverKey(a.match?.versionPrefix || a.id)));
    const latest = candidates[0];
    const latestTuple = latest ? parseSemverKey(latest.match?.versionPrefix || latest.id) : null;
    if (latest && latestTuple && cmpTuple(hostTuple.slice(0, 3), latestTuple.slice(0, 3)) >= 0) {
      return {
        variant: {
          ...def,
          inheritedFrom: latest.id,
          disabledIds: [...new Set([...(def.disabledIds || []), ...(latest.disabledIds || [])])]
        },
        fallback: true,
        inheritedFrom: latest.id
      };
    }
  }
  return { variant: def, fallback: true };
}

export function disabledIds(variant) {
  return new Set(variant?.disabledIds || []);
}
