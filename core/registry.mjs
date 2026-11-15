/**
 * registry — 核心补丁集 ↔ vendor 注册表的唯一接口。
 *
 * 边界（docs/PATCH-POLICY.md）：
 *   - vendor/ 提供补丁「定义」和应用引擎，永不编辑；
 *   - core/core-set.json 决定「我们维护哪 24 条」，每条带 why / risk；
 *   - 两边用 id 对齐。id 在 vendor 里消失 = 上游把这条删了，doctor 报 missing-in-vendor。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { EXTRA_PATCHES } from "./extra-patches.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VENDOR_ENTRY = path.join(ROOT, "vendor", "dsh-purge", "lib", "core.js");

let cache = null;

export async function vendorCore() {
  if (!cache) cache = await import(pathToFileURL(VENDOR_ENTRY).href);
  return cache;
}

export function vendorPin() {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, "vendor", "dsh-purge", "PIN.json"), "utf8"));
  } catch {
    return null;
  }
}

export function readCoreSet(setId = "core") {
  const file = setId === "core" ? path.join(ROOT, "core", "core-set.json") : path.join(ROOT, "core", "sets", setId + ".json");
  if (!fs.existsSync(file)) throw new Error("unknown patch set: " + setId);
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function listSets() {
  const dir = path.join(ROOT, "core", "sets");
  const ids = ["core"];
  if (fs.existsSync(dir)) ids.push(...fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")));
  return ids.map((id) => {
    try {
      const s = readCoreSet(id);
      return { id, count: s.patches.length, budget: s.budget, note: s.note };
    } catch {
      return { id, count: 0 };
    }
  });
}

export async function corePatches({ ids, set: setId = "core" } = {}) {
  const { ALL_PATCHES } = await vendorCore();
  const set = readCoreSet(setId);
  const wanted = ids && ids.length ? set.patches.filter((p) => ids.includes(p.id)) : set.patches;
  const byId = new Map([...ALL_PATCHES, ...EXTRA_PATCHES].map((p) => [p.id, p]));
  return wanted.map((meta) => {
    const def = byId.get(meta.id);
    if (!def) {
      return { id: meta.id, name: "MISSING_IN_VENDOR", missing: true, ...meta };
    }
    return { ...def, group: meta.group, risk: meta.risk, why: meta.why };
  });
}

export function groupsOf(patches) {
  const out = {};
  for (const p of patches) (out[p.group] ||= []).push(p.id);
  return out;
}
