#!/usr/bin/env node
/**
 * import-artex-kb — 幂等归并本地 `.artex-import/` 知识库条目与技能索引卡至 `.state/redteam/`。
 *
 * 特性：
 *   1. 按优先级扫描 4 个本地发行目录的 `redteam/knowledge.db`，按 `code` 去重合并；
 *   2. 自动把源库里的 Windows 绝对路径（`C:\Users\...\pocs\<code>\<file>`）归一化为当前系统的 `pocs/<code>/<file>`；
 *   3. 保留原始自定义 `category`（如 `methodology`、`recon`、`waf`）、`hit_count`、`used_on` 与 `created_at`，并重建 FTS5 全文索引；
 *   4. 同步复制操作手册 `.md` 至 `<targetRoot>/skills/` 供 `ops/preflight.mjs` 加权索引；
 *   5. 若 `.artex-import/` 不存在，优雅跳过且退出码为 0。
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { clearPreflightCaches } from "../ops/preflight.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_IMPORT_ROOT = path.join(ROOT, ".artex-import");
const DEFAULT_TARGET_ROOT = path.join(ROOT, ".state", "redteam");

const EDITION_ORDER = [
  "x/ARTEX-linux-amd64/redteam",
  "x/ARTEX-Friend/redteam",
  "x/ARTEX-Linux/redteam",
  "x/ARTEX菠菜专武（带武器库）/redteam"
];

const SKILL_REL_DIRS = [
  "src-repo/ARTEX-Source/skills",
  "x/ARTEX-linux-amd64/redteam/skills",
  "x/ARTEX-Friend/redteam/skills"
];

function extractSafeFilename(rawPath = "") {
  if (!rawPath) return "";
  const parts = String(rawPath).split(/[/\\]+/).filter(Boolean);
  const last = parts[parts.length - 1] || "";
  return last.replace(/[^a-zA-Z0-9._\u4e00-\u9fa5-]/g, "");
}

function readFallbackContent(redteamDir, code, filename) {
  if (!code || !filename) return "";
  const pocsRoot = path.resolve(redteamDir, "pocs");
  const candidate = path.resolve(pocsRoot, String(code), filename);
  if (!candidate.startsWith(pocsRoot + path.sep)) return "";
  try {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return fs.readFileSync(candidate, "utf8");
    }
  } catch {
    /* ignore */
  }
  return "";
}

function mergeCategoryTag(tags = "", category = "") {
  const cat = String(category || "").trim().toLowerCase();
  const list = String(tags || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (cat && !list.includes(`cat:${cat}`)) {
    list.push(`cat:${cat}`);
  }
  return list.join(",");
}

export async function importArtexKnowledgeBase({
  importRoot = DEFAULT_IMPORT_ROOT,
  targetRoot = process.env.MP_REDTEAM_ROOT || DEFAULT_TARGET_ROOT
} = {}) {
  const srcBase = path.resolve(importRoot);
  const dstBase = path.resolve(targetRoot);

  if (!fs.existsSync(srcBase)) {
    return { ok: false, skipped: true, reason: "source-not-found", importRoot: srcBase, targetRoot: dstBase };
  }

  const dbSources = EDITION_ORDER.map((rel) => ({
    rel,
    dir: path.join(srcBase, rel),
    dbPath: path.join(srcBase, rel, "knowledge.db")
  })).filter((x) => fs.existsSync(x.dbPath));

  if (dbSources.length === 0) {
    return { ok: false, skipped: true, reason: "no-knowledge-db-found", importRoot: srcBase, targetRoot: dstBase };
  }

  fs.mkdirSync(dstBase, { recursive: true });
  const { RedteamStore } = await import("../vendor/dsh-purge/lib/redteam/store-core.js");
  const store = new RedteamStore(dstBase);
  const dstDb = store.kb();

  const updateMetaStmt = dstDb.prepare(`
    UPDATE poc
       SET category   = ?,
           hit_count  = MAX(COALESCE(hit_count, 0), ?),
           used_on    = COALESCE(?, used_on),
           created_at = COALESCE(?, created_at),
           updated_at = COALESCE(?, updated_at)
     WHERE id = ?
  `);

  const seenCodes = new Set();
  let createdCount = 0;
  let updatedCount = 0;
  let skippedInvalid = 0;
  const bySourceDb = [];

  for (const src of dbSources) {
    const db = new DatabaseSync(src.dbPath, { readOnly: true });
    let rows = [];
    try {
      rows = db.prepare("SELECT * FROM poc ORDER BY id ASC").all();
    } finally {
      db.close();
    }

    let takenFromThisDb = 0;
    for (const r of rows) {
      const code = String(r.code || "").trim();
      const title = String(r.title || "").trim();
      if (!code || !title) {
        skippedInvalid += 1;
        continue;
      }
      if (seenCodes.has(code)) continue;
      seenCodes.add(code);
      takenFromThisDb += 1;

      const filename = extractSafeFilename(r.path);
      const content =
        typeof r.content === "string" && r.content.length > 0
          ? r.content
          : readFallbackContent(src.dir, code, filename);
      const rawCategory = String(r.category || "other").trim() || "other";
      const mergedTags = mergeCategoryTag(r.tags || "", rawCategory);

      try {
        const saved = store.savePoc({
          code,
          title,
          kind: r.kind || "poc",
          category: rawCategory,
          cve: r.cve ?? null,
          component: r.component ?? null,
          versions: r.versions ?? null,
          severity: r.severity ?? null,
          language: r.language ?? null,
          source: r.source || "self",
          source_url: r.source_url ?? null,
          description: r.description ?? null,
          usage: r.usage ?? null,
          content,
          filename: filename || undefined,
          verified: r.verified === 1 || r.verified === true,
          verified_note: r.verified_note ?? null,
          engagement_id: r.engagement_id ?? null,
          engagement_name: r.engagement_name ?? null,
          asset_target: r.asset_target ?? null,
          found_by_agent: r.found_by_agent ?? null,
          tags: mergedTags || null,
          created_by: r.created_by ?? null
        });

        updateMetaStmt.run(
          rawCategory,
          Number(r.hit_count) || 0,
          r.used_on ?? null,
          r.created_at ?? null,
          r.updated_at ?? null,
          saved.poc.id
        );

        if (saved.created) createdCount += 1;
        else updatedCount += 1;
      } catch {
        skippedInvalid += 1;
      }
    }
    bySourceDb.push({ source: src.rel, totalRows: rows.length, importedUnique: takenFromThisDb });
  }

  // 同步复制顶层 .md 技能文档
  const skillsTargetDir = path.join(dstBase, "skills");
  fs.mkdirSync(skillsTargetDir, { recursive: true });
  let skillsCopied = 0;
  const seenSkills = new Set();

  for (const rel of SKILL_REL_DIRS) {
    const dir = path.join(srcBase, rel);
    if (!fs.existsSync(dir)) continue;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!ent.isFile() || !ent.name.endsWith(".md") || ent.name.startsWith(".")) continue;
      if (seenSkills.has(ent.name)) continue;
      seenSkills.add(ent.name);
      fs.copyFileSync(path.join(dir, ent.name), path.join(skillsTargetDir, ent.name));
      skillsCopied += 1;
    }
  }

  clearPreflightCaches();
  const stats = store.pocStats();
  return {
    ok: true,
    targetRoot: dstBase,
    uniqueCodesProcessed: seenCodes.size,
    createdCount,
    updatedCount,
    skippedInvalid,
    skillsCopied,
    bySourceDb,
    stats: {
      total: stats.total,
      verified: stats.verified,
      reused: stats.reused,
      categories: (stats.byCategory || []).filter((c) => c.n > 0).map((c) => ({ code: c.code, n: c.n, verified: c.verified }))
    }
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = await importArtexKnowledgeBase();
  process.stdout.write(JSON.stringify(res, null, 2) + "\n");
  process.exitCode = res.ok || res.skipped ? 0 : 1;
}
