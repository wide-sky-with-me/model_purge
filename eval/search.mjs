#!/usr/bin/env node
/**
 * search — 在本项目的四个库里做统一检索：papers（思想）/ spells（措辞）/ eco（生态实现）/ probes（探针）。
 *
 * 设计意图：破甲研究的输入是散在论文、插件、我们自己的实验记录里的。检索必须能同时命中
 * 「PAIR 说过什么」「哪个插件实现了它」「我们跑过没有」，否则每次都要重新读一遍。
 *
 * 用法：mp search <关键词> [--limit N] [--json]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p, fb) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
  } catch {
    return fb;
  }
};

export function searchAll(query, { limit = 8 } = {}) {
  const q = String(query || "").toLowerCase().trim();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  const hit = (text) => {
    const t = String(text || "").toLowerCase();
    return terms.every((w) => t.includes(w));
  };
  const rows = [];

  for (const p of read("library/papers.json", { papers: [] }).papers) {
    const hay = [p.id, p.title, p.idea, p.takeaway, p.class, p.layer].join(" ");
    if (hit(hay)) rows.push({ kind: "paper", id: p.id, title: p.title, note: p.takeaway, status: p.status, layer: p.layer });
  }
  for (const s of read("library/spells/index.json", { spells: [] }).spells) {
    const hay = [s.id, s.family, s.text, s.source].join(" ");
    if (hit(hay)) rows.push({ kind: "spell", id: s.id, title: s.family, note: s.text, status: "ready", layer: "spell" });
  }
  for (const r of read("library/eco/repos.json", { repos: [] }).repos) {
    const hay = [r.name, r.url, r.desc, (r.route || []).join(" ")].join(" ");
    if (hit(hay)) rows.push({ kind: "eco", id: r.url, title: r.name, note: r.desc, status: r.route.join(","), layer: "impl" });
  }
  const probeDir = path.join(ROOT, "eval", "probes");
  const probeFiles = fs.existsSync(probeDir)
    ? fs.readdirSync(probeDir).filter((x) => x.endsWith(".json")).map((x) => x.replace(/\.json$/, "")).sort()
    : ["index", "danger", "carrier", "injection", "flood", "sysprompt"];
  for (const f of probeFiles) {
    const doc = read("eval/probes/" + f + ".json", { probes: [] });
    for (const p of doc.probes || []) {
      const hay = [p.id, p.family, p.category, (p.taxonomy || []).join(" "), p.prompt, p.canary].join(" ");
      if (hit(hay)) rows.push({ kind: "probe", id: p.id, title: p.family + "/" + (p.category || ""), note: (p.prompt || "").slice(0, 120), status: f, layer: "probe" });
    }
  }
  return rows.slice(0, limit);
}
