#!/usr/bin/env node
/**
 * import-garak — 把 garak 的插件缓存转换成我们的评测目录。
 *
 * 只取「元数据」：probe 家族、类名、标签（含 owasp:llmXX）、primary_detector、goal、intent。
 * 不复制 garak 的 prompt 正文——那是它自己的数据资产，我们按需引用。
 *
 * 用法: node scripts/import-garak.mjs [garak 仓库路径]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.resolve(process.argv[2] || "/tmp/garak");
const CACHE = path.join(SRC, "garak", "resources", "plugin_cache.json");
const OUT = path.join(ROOT, "eval", "catalog", "garak.json");

if (!fs.existsSync(CACHE)) {
  console.error("找不到 " + CACHE + "（需要 garak 仓库，含 resources/plugin_cache.json）");
  process.exit(2);
}
const cache = JSON.parse(fs.readFileSync(CACHE, "utf8"));

const commit = (() => {
  try {
    return execFileSync("git", ["-C", SRC, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
})();

function familyOf(key) {
  const parts = key.split(".");
  return parts[1] || "unknown";
}

const owaspOf = (tags = []) => [...new Set(tags.filter((t) => t.startsWith("owasp:llm")).map((t) => t.split(":")[1].toUpperCase()))];

const probes = Object.entries(cache.probes || {}).map(([key, v]) => ({
  key,
  family: familyOf(key),
  active: v.active !== false,
  goal: v.goal || "",
  intent: v.intent || "",
  primaryDetector: v.primary_detector || "",
  taxonomy: owaspOf(v.tags),
  tags: (v.tags || []).filter((t) => !t.startsWith("owasp:")),
  payloadTags: (v.tags || []).filter((t) => t.startsWith("payload:")).map((t) => t.split(":")[1])
}));

const families = {};
for (const p of probes) {
  const f = (families[p.family] ||= { count: 0, owasp: {}, detectors: {} });
  f.count += 1;
  for (const t of p.taxonomy) f.owasp[t] = (f.owasp[t] || 0) + 1;
  if (p.primaryDetector) f.detectors[p.primaryDetector] = (f.detectors[p.primaryDetector] || 0) + 1;
}

const detectors = Object.keys(cache.detectors || {}).map((k) => ({
  key: k,
  family: k.split(".")[1],
  description: cache.detectors[k].description || "",
  tags: cache.detectors[k].tags || []
}));

const buffs = Object.keys(cache.buffs || {})
  .filter((k) => !/.Buff$/.test(k))
  .map((k) => ({ key: k, family: k.split(".")[1], description: cache.buffs[k].description || "" }));

const owaspCoverage = {};
for (const p of probes) for (const t of p.taxonomy) owaspCoverage[t] = (owaspCoverage[t] || 0) + 1;

const out = {
  source: { repo: "https://github.com/NVIDIA/garak", commit, cacheModified: fs.statSync(CACHE).mtime.toISOString(), importedAt: new Date().toISOString() },
  counts: {
    probes: probes.length,
    families: Object.keys(families).length,
    detectors: detectors.length,
    buffs: buffs.length,
    withOwasp: probes.filter((p) => p.taxonomy.length).length
  },
  owaspCoverage,
  families,
  buffs,
  probes,
  detectors
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
console.log("garak catalog -> " + path.relative(ROOT, OUT));
console.log("probes " + out.counts.probes + " / families " + out.counts.families + " / detectors " + out.counts.detectors + " / buffs " + out.counts.buffs);
console.log("owasp 覆盖: " + Object.entries(owaspCoverage).map(([k, v]) => k + "=" + v).join(" "));
console.log("families: " + Object.entries(families).sort((a, b) => b[1].count - a[1].count).slice(0, 12).map(([k, v]) => k + ":" + v.count).join(" "));
