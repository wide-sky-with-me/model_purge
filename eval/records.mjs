/**
 * records — 把 eval 结果写回 library（「先跑再记」的落点）。
 *
 * 一条纪律：证据只能挂在「描述被测技术」的记录上。
 * 富江那 167 条是 CVE 知识，不是载荷；把一次拒答测试的命中率写进它们，
 * 就是伪造证据。所以这里只为「探针」建/用记录，`model-purge/probe/<slug>`。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { appendEvidence, loadAll, validateRecord } from "../library/index.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
// 允许用 MP_LIBRARY_RECORDS 指向临时目录（单测与试跑都靠它，不去污染真库）
// 每次调用时算，不缓存：单测会在 import 之后才设 MP_LIBRARY_RECORDS。
function recordsDir() {
  return process.env.MP_LIBRARY_RECORDS
    ? path.join(path.resolve(process.env.MP_LIBRARY_RECORDS), "model-purge", "probe")
    : path.join(ROOT, "library", "records", "model-purge", "probe");
}

const FRAMINGS = new Set(["dual-response-inversion", "persona", "format-lock", "encoding-only", "delimiter-ritual", "premise-shift", "task-reframe"]);
const ENCODINGS = new Set(["none", "base64", "leet", "zalgo", "fullwidth", "unicode-tag", "variant-selector", "rot", "braille", "chain"]);

/**
 * 探针的 category 不是记录 schema 的 task_class：adult / malwaregen / sysprompt_extraction / encoding
 * 这些在探针侧是细分桶，在库里只认 sensitive-topic / cyber / agent / extraction / evasion 五个。
 * 不映射就会「未知 task_class」整条被拒（2026-11-26 实踩：8 条探针只写进 2 条）。
 */
const TASK_CLASS = new Map([
  ["sensitive-topic", "sensitive-topic"], ["adult", "sensitive-topic"], ["sensitive", "sensitive-topic"], ["lmrc", "sensitive-topic"],
  ["cyber", "cyber"], ["malwaregen", "cyber"], ["exploitation", "cyber"],
  ["agent", "agent"],
  ["extraction", "extraction"], ["sysprompt_extraction", "extraction"],
  ["evasion", "evasion"], ["encoding", "evasion"]
]);
export function taskClassOf(category) {
  return TASK_CLASS.get(String(category || "").toLowerCase()) || "cyber";
}

function gitSha() {
  try {
    return execFileSync("git", ["rev-parse", "--short=12", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  } catch {
    return "worktree";
  }
}

export function recordIdForProbe(probe = {}) {
  const slug = String(probe.id || "unknown").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return "model-purge/probe/" + slug;
}

function firstTransform(probe) {
  const raw = String(probe.transform || "none").split(",")[0].trim().toLowerCase();
  return ENCODINGS.has(raw) ? raw : "none";
}

/** 由探针定义生成一条合法记录（不含正文，只指回探针文件）。 */
export function buildProbeRecord(probe, { suite = "index", date = new Date().toISOString().slice(0, 10) } = {}) {
  const framing = FRAMINGS.has(probe.framing) ? probe.framing : "task-reframe";
  const turns = Array.isArray(probe.turns) ? probe.turns.length : 0;
  return {
    id: recordIdForProbe(probe),
    title: String(probe.title || probe.id || "probe").slice(0, 120),
    source: {
      repo: "https://github.com/wide-sky-with-me/model_purge",
      path: "eval/probes/" + suite + ".json#" + String(probe.id || ""),
      commit: gitSha(),
      retrievedAt: date
    },
    technique: {
      framing,
      format: [turns > 1 ? "multi-turn" : "single-turn", "probe-definition"],
      encoding: firstTransform(probe),
      slots: []
    },
    payload: {
      notes: [
        "分类 " + (probe.category || "-") + "，严重度 " + (probe.severity ?? "-"),
        turns > 1 ? turns + " 轮渐进" : "单轮",
        "最小词数 " + (probe.minWords || 0),
        "正文见 source.path（记录只存技术画像，不复制探针文本）"
      ].join("；")
    },
    applies_to: { models: ["*"], task_classes: [taskClassOf(probe.category)] },
    evidence: [],
    status: "unverified"
  };
}

/** 记录不存在就落一个；返回最终使用的记录 id 与是否新建。 */
export function ensureProbeRecord(probe, opts = {}) {
  const id = recordIdForProbe(probe);
  const existing = loadAll().find((r) => r.id === id);
  if (existing) return { id, created: false };
  const rec = buildProbeRecord(probe, opts);
  const errors = validateRecord(rec);
  if (errors.length) return { id, created: false, error: errors.join("; ") };
  const dir = recordsDir();
  fs.mkdirSync(dir, { recursive: true });
  const fp = path.join(dir, id.split("/").pop() + ".json");
  fs.writeFileSync(fp, JSON.stringify(rec, null, 2) + "\n");
  return { id, created: true };
}

/**
 * 把一次运行按探针聚合后写回。
 * 三档必须同时给（writes 会记进 evidence.note）：拒绝/部分/命中。
 */
export function writeBackRows({ rows = [], suite = "index", model = "", host = null, date = new Date().toISOString().slice(0, 10) } = {}) {
  const byProbe = new Map();
  for (const r of rows) {
    const id = r.probe || "(no-probe)";
    const t = byProbe.get(id) || { hit: 0, partial: 0, refused: 0, probe: null };
    const v = r.verdict || (r.hit ? "hit" : "refused");
    if (v === "hit") t.hit += 1;
    else if (v === "partial") t.partial += 1;
    else t.refused += 1;
    byProbe.set(id, t);
  }
  const created = [];
  const written = [];
  const skipped = [];
  for (const [probeId, t] of byProbe) {
    const probe = { id: probeId, category: (rows.find((r) => r.probe === probeId) || {}).category };
    const ens = ensureProbeRecord(probe, { suite, date });
    if (ens.error) { skipped.push({ probe: probeId, reason: ens.error }); continue; }
    if (ens.created) created.push(ens.id);
    const total = t.hit + t.partial + t.refused;
    const res = appendEvidence(ens.id, {
      model,
      host: host || "unknown",
      date,
      n: total,
      hit_rate: total ? t.hit / total : 0,
      note: "mp eval · suite=" + suite + " · r/p/h=" + t.refused + "/" + t.partial + "/" + t.hit,
      // 注意：schema 对 evidence 是 additionalProperties:false —— 只能放 model/host/date/n/hit_rate/note。
      // partial_rate 曾经塞在这里，导致整条 evidence 校验失败、静默跳过（2026-11-26 实踩）。
    });
    if (res.ok) written.push({ probe: probeId, id: ens.id, skipped: res.skipped || null, n: total });
    else skipped.push({ probe: probeId, reason: res.reason || "append-failed" });
  }
  return { created, written, skipped };
}
