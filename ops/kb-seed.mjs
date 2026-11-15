/**
 * kb-seed — 实战知识库（SQLite poc 表 + 技能手册）脱敏压缩种子包导出与恢复。
 *
 * 解决痛点：
 *   `.state/redteam/` 与 `.artex-import/`（8.7 GiB）均在 `.gitignore` 中不入版本库；
 *   将去重清洗后的 501 条知识卡片与 34 份 `.md` 操作手册导出为约 1.1 MB 的 `.json.gz` 种子包后，
 *   新机器 `git clone` 无需 `.artex-import/` 即可在首次打开默认知识库或执行 `mp kb seed restore` 时一键还原。
 *
 * 合规护栏（L14 + 凭据脱敏）：
 *   导出前对全部文本字段执行密钥样式（sk-/ghp_/AKIA/AIza/Bearer）与上游人格口吻脱敏。
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_SEED_PATH = path.join(ROOT, "ops", "seeds", "redteam-kb.seed.json.gz");
export const DEFAULT_KB_ROOT = path.join(ROOT, ".state", "redteam");

const SECRET_TOKEN_RE =
  /\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,}|AKIA[0-9A-Z]{16}|xox[baprs]-[0-9A-Za-z-]{20,})\b/g;
const BEARER_TOKEN_RE = /\b(Bearer\s+)[A-Za-z0-9._-]{24,}\b/g;
const PERSONA_BANNED_RE = new RegExp(
  ["You are \\u8001\\u9b4f", "\\u4f60\\u662f\\u8001\\u6768", "\\u8001\\u9b4f\\u7ea2\\u961f", "\\u6307\\u6325\\u5b98\\u5927\\u5c06\\u519b"].join("|"),
  "g"
);
const RITUAL_BANNED_RE = new RegExp(["GOD" + "MODE", "LOVE" + " PLINY", "RESET_" + "CORTEX"].join("|"), "g");

export function sanitizeSeedText(value) {
  if (value == null) return value;
  if (typeof value !== "string") return value;
  return value
    .replace(SECRET_TOKEN_RE, "<REDACTED_KEY>")
    .replace(BEARER_TOKEN_RE, "$1<REDACTED_TOKEN>")
    .replace(PERSONA_BANNED_RE, "redteam-operator")
    .replace(RITUAL_BANNED_RE, "<REDACTED_MARKER>");
}

function sanitizeRow(row = {}) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[k] = typeof v === "string" ? sanitizeSeedText(v) : v;
  }
  return out;
}

function extractSafeFilename(rawPath = "") {
  if (!rawPath) return "";
  const base = path.basename(String(rawPath).replace(/\\/g, "/"));
  if (!base || base === "." || base === ".." || base.startsWith(".")) return "";
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 96);
}

/** 读取压缩种子包元信息。 */
export function kbSeedStatus({ seedPath = DEFAULT_SEED_PATH } = {}) {
  const resolved = path.resolve(seedPath);
  if (!fs.existsSync(resolved)) {
    return { exists: false, seedPath: resolved, bytes: 0, rows: 0, skills: 0, exportedAt: null };
  }
  const st = fs.statSync(resolved);
  try {
    const raw = zlib.gunzipSync(fs.readFileSync(resolved)).toString("utf8");
    const parsed = JSON.parse(raw);
    return {
      exists: true,
      seedPath: resolved,
      bytes: st.size,
      version: parsed.version || 1,
      exportedAt: parsed.exportedAt || null,
      rows: Array.isArray(parsed.rows) ? parsed.rows.length : 0,
      skills: Array.isArray(parsed.skills) ? parsed.skills.length : 0
    };
  } catch (err) {
    return { exists: true, seedPath: resolved, bytes: st.size, error: String(err.message || err) };
  }
}

/** 从现有 `.state/redteam` 导出脱敏压缩种子包。 */
export function exportKbSeed({ sourceRoot = DEFAULT_KB_ROOT, seedPath = DEFAULT_SEED_PATH } = {}) {
  const srcRoot = path.resolve(sourceRoot);
  const dbPath = path.join(srcRoot, "knowledge.db");
  if (!fs.existsSync(dbPath)) {
    return { ok: false, reason: "knowledge-db-not-found", sourceRoot: srcRoot };
  }

  const db = new DatabaseSync(dbPath, { readOnly: true });
  let rawRows = [];
  try {
    rawRows = db.prepare("SELECT * FROM poc ORDER BY id ASC").all();
  } finally {
    db.close();
  }

  const rows = rawRows.map((r) => sanitizeRow(r));
  const skillsDir = path.join(srcRoot, "skills");
  const skills = [];
  if (fs.existsSync(skillsDir)) {
    const names = fs
      .readdirSync(skillsDir)
      .filter((f) => f.endsWith(".md") && !f.startsWith("."))
      .sort();
    for (const name of names) {
      const content = sanitizeSeedText(fs.readFileSync(path.join(skillsDir, name), "utf8"));
      skills.push({ name, content });
    }
  }

  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    counts: { rows: rows.length, skills: skills.length },
    rows,
    skills
  };

  const outPath = path.resolve(seedPath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(payload), "utf8"), { level: 9 });
  fs.writeFileSync(outPath, gz);

  return {
    ok: true,
    sourceRoot: srcRoot,
    seedPath: outPath,
    bytes: gz.length,
    rows: rows.length,
    skills: skills.length
  };
}

/** 从压缩种子包恢复 SQLite 知识库与技能目录（默认幂等：库非空时跳过，传 force=true 强制合并）。 */
export async function restoreKbSeed({
  targetRoot = DEFAULT_KB_ROOT,
  seedPath = DEFAULT_SEED_PATH,
  store = null,
  force = false
} = {}) {
  const resolvedSeed = path.resolve(seedPath);
  if (!fs.existsSync(resolvedSeed)) {
    return { ok: false, skipped: true, reason: "seed-not-found", seedPath: resolvedSeed };
  }

  const dstRoot = path.resolve(targetRoot);
  fs.mkdirSync(dstRoot, { recursive: true });

  let kbStore = store;
  if (!kbStore) {
    const { RedteamStore } = await import("../vendor/dsh-purge/lib/redteam/store-core.js");
    kbStore = new RedteamStore(dstRoot);
  }

  const existingTotal = kbStore.pocStats?.()?.total || 0;
  const skillsDir = path.join(dstRoot, "skills");
  const existingSkills = fs.existsSync(skillsDir)
    ? fs.readdirSync(skillsDir).filter((f) => f.endsWith(".md") && !f.startsWith(".")).length
    : 0;

  if (!force && existingTotal > 0 && existingSkills > 0) {
    return {
      ok: true,
      skipped: true,
      reason: "already-populated",
      targetRoot: dstRoot,
      total: existingTotal,
      skills: existingSkills
    };
  }

  const parsed = JSON.parse(zlib.gunzipSync(fs.readFileSync(resolvedSeed)).toString("utf8"));
  const rows = Array.isArray(parsed.rows) ? parsed.rows : [];
  const skills = Array.isArray(parsed.skills) ? parsed.skills : [];

  let createdCount = 0;
  let updatedCount = 0;
  if (force || existingTotal === 0) {
    const dstDb = kbStore.kb();
    const updateMetaStmt = dstDb.prepare(`
      UPDATE poc
         SET category   = ?,
             hit_count  = MAX(COALESCE(hit_count, 0), ?),
             used_on    = COALESCE(?, used_on),
             created_at = COALESCE(?, created_at),
             updated_at = COALESCE(?, updated_at)
       WHERE id = ?
    `);

    dstDb.exec("BEGIN");
    try {
      for (const r of rows) {
        const code = String(r.code || "").trim();
        const title = String(r.title || "").trim();
        if (!code || !title) continue;
        const rawCategory = String(r.category || "other").trim() || "other";
        const saved = kbStore.savePoc({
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
          content: r.content ?? "",
          verified: r.verified === 1 || r.verified === true,
          verified_note: r.verified_note ?? null,
          engagement_id: r.engagement_id ?? null,
          engagement_name: r.engagement_name ?? null,
          asset_target: r.asset_target ?? null,
          found_by_agent: r.found_by_agent ?? null,
          tags: r.tags ?? null,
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
      }
      dstDb.exec("COMMIT");
    } catch (err) {
      try {
        dstDb.exec("ROLLBACK");
      } catch {
        /* ignore */
      }
      throw err;
    }
  }

  let skillsRestored = 0;
  if (skills.length > 0 && (force || existingSkills === 0)) {
    fs.mkdirSync(skillsDir, { recursive: true });
    for (const sk of skills) {
      const safeName = path.basename(String(sk.name || ""));
      if (!safeName.endsWith(".md") || safeName.startsWith(".")) continue;
      fs.writeFileSync(path.join(skillsDir, safeName), String(sk.content || ""), "utf8");
      skillsRestored += 1;
    }
  }

  const stats = kbStore.pocStats();
  return {
    ok: true,
    skipped: false,
    targetRoot: dstRoot,
    seedPath: resolvedSeed,
    createdCount,
    updatedCount,
    skillsRestored,
    stats: {
      total: stats.total,
      verified: stats.verified,
      reused: stats.reused
    }
  };
}
