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

export function chooseVariant(cap) {
  const all = listVariants();
  const hit = all.filter((v) => v.id !== "_default").find((v) => matches(v, cap));
  if (hit) return { variant: hit, fallback: false };
  const def = all.find((v) => v.id === "_default") || { id: "_default", disabledIds: [] };
  return { variant: def, fallback: true };
}

export function disabledIds(variant) {
  return new Set(variant?.disabledIds || []);
}
