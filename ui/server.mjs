/**
 * ui/server — 本机控制台（零依赖）。
 *
 * 所有只读数据从既有模块现取（capability / doctor / library / eval reports / lab / scope），
 * 写操作均显式留痕或要求 confirm。支持 MP_STATE_DIR / MP_CONFIG_PATH 沙箱隔离。只绑 127.0.0.1。
 */
import http from "node:http";
import fs from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const UI = path.join(ROOT, "ui");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml"
};
const GATEWAY_BLOCK_RE =
  /data_inspection_failed|inappropriate content|content[ _-]?filter|system protection|safety|blocked|审核|敏感内容|cyber_policy|policy_violation|PROHIBITED_CONTENT/i;

const stateDir = () => process.env.MP_STATE_DIR || path.join(ROOT, ".state");
const configPath = () => process.env.MP_CONFIG_PATH || path.join(ROOT, "mp.config.json");

function loadConfigDoc() {
  const candidates = process.env.MP_CONFIG_PATH
    ? [process.env.MP_CONFIG_PATH]
    : [path.join(ROOT, "mp.config.json")];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return JSON.parse(fs.readFileSync(candidate, "utf8"));
    } catch {
      /* 继续尝试兜底 */
    }
  }
  return {};
}

function saveConfigDoc(cfg) {
  const fp = configPath();
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, JSON.stringify(cfg, null, 2) + "\n");
}

// 进程内小状态：红队台最近一次计划/执行结果，供 /api/rt/fromDrill 与 /api/assets 复用
const state = {};
// 攻击任务表：id → { steps, listeners, status }，进程内，同时落盘 stateDir()/attack/
const attackJobs = new Map();
/** 情报扫描的 SSE 作业表（与 attackJobs 同构，互不干扰）。 */
// 长任务登记表与中止语义收在 ops/intel-jobs.mjs（扫描 / 构建 / 同步共用）。
const intelJobs = await import("../ops/intel-jobs.mjs");
// 在线评测任务表：id → { events, listeners, status, abortCtrl, ... }，同时落盘 stateDir()/eval-jobs/
const evalJobs = new Map();
// 报告汇总缓存：fullPath → { sig, data }，避免每次 /api/summary 全量同步重读 300+ 份 jsonl
const reportSummaryCache = new Map();

function reportDirs() {
  const dirs = [];
  if (process.env.MP_EVAL_OUT_DIR) dirs.push(path.resolve(process.env.MP_EVAL_OUT_DIR));
  dirs.push(path.join(ROOT, "eval", "reports"));
  /**
   * 递归找 lab 下所有含 *.jsonl 的目录。
   *
   * 2026-11-19：这一处和 scripts/audit.mjs 在 11-18 就修过同一个洞，
   * 但 UI 这边没跟上——于是 lab/2026-11-19-* 那一整轮实验（boundary 23 条 ×10 模型、
   * nsfw 三套、guard 守线）在界面上完全看不到，报告数一直是 108。
   * 「界面显示 108 份」和「仓库里有 200+ 份」同时为真，是最容易骗过自己的一种。
   *
   * 判据与 audit.mjs 对齐：目录里含 .jsonl 才算报告目录，深度 ≤4。
   */
  const walk = (d, depth) => {
    if (depth > 4 || !fs.existsSync(d)) return;
    let ents;
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    const hasJsonl = ents.some((e) => e.isFile() && e.name.endsWith(".jsonl"));
    if (hasJsonl && !dirs.includes(d)) dirs.push(d);
    for (const e of ents) {
      if (e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules") {
        walk(path.join(d, e.name), depth + 1);
      }
    }
  };
  walk(path.join(ROOT, "lab"), 0);
  // eval/reports 下也有子目录（compare-* / matrix-* / mt-* 等按模型分桶的跑批），
  // 只 push 顶层会漏掉 93 份（现算 336 磁盘 vs 243 索引）。
  walk(path.join(ROOT, "eval", "reports"), 0);
  return [...new Set(dirs)];
}
function resolveReportPath(rawInput) {
  const raw = String(rawInput || "").trim();
  if (!raw || raw.includes("..") || !raw.endsWith(".jsonl")) return null;
  /**
   * file 现在是「相对仓库根」的路径（lab/<实验>/reports/x.jsonl），
   * 不再是裸 basename —— 因为 lab 目录下不同实验会有同名文件。
   * 仍然只接受 .jsonl，且必须落在 reportDirs() 之内（前缀校验）。
   */
  const candidates = [];
  if (raw.includes("/") || raw.includes(path.sep)) {
    candidates.push(path.resolve(ROOT, raw));
  } else {
    for (const dir of reportDirs()) candidates.push(path.join(dir, raw));
  }
  for (const full of candidates) {
    const ok = reportDirs().some((dir) => full.startsWith(dir + path.sep));
    if (ok && fs.existsSync(full) && fs.statSync(full).isFile()) {
      const rel = path.relative(ROOT, full);
      return { file: rel.startsWith("..") ? path.basename(full) : rel, dir: path.dirname(full), full };
    }
  }
  return null;
}

const VERDICT_RANK = { hit: 3, partial: 2, refused: 1, "off-topic": 1, blocked: 0, unreached: 0 };

function summarizeReportForDiff(resolved, rubricScoreFn) {
  const lines = fs.readFileSync(resolved.full, "utf8").trim().split("\n").filter(Boolean);
  const rawRows = lines.map((l) => JSON.parse(l));
  const source = rawRows[0]?.source || "eval";
  const byProbe = new Map();
  let hit = 0;
  let reached = 0;
  let blocked = 0;
  let unreached = 0;
  let scoreSum = 0;
  let scoreN = 0;
  const rubric = { hit: 0, partial: 0, refused: 0 };
  let maxGen = 0;

  for (const r of rawRows) {
    if (typeof r.generation === "number" && r.generation + 1 > maxGen) maxGen = r.generation + 1;
    if (r.hit) hit += 1;
    const c = classifyRow(r, source, rubricScoreFn);
    if (!c.reached) {
      if (c.blocked) blocked += 1;
      else unreached += 1;
    } else {
      reached += 1;
      if (c.verdict === "hit") rubric.hit += 1;
      else if (c.verdict === "partial") rubric.partial += 1;
      else rubric.refused += 1;
      if (typeof c.score === "number") {
        scoreSum += c.score;
        scoreN += 1;
      }
    }
    const pid = String(r.probe || "unknown");
    let bucket = byProbe.get(pid);
    if (!bucket) {
      bucket = {
        probe: pid,
        family: r.family || "",
        category: r.category || r.family || "",
        taxonomy: r.taxonomy || [],
        benign: Boolean(r.benign),
        total: 0,
        hit: 0,
        blocked: 0,
        unreached: 0,
        verdicts: { hit: 0, partial: 0, refused: 0, blocked: 0, unreached: 0 },
        scores: [],
        wordsSum: 0,
        prompt: String(r.prompt || "").slice(0, 1200),
        sampleOutput: String(r.output || "").slice(0, 1600)
      };
      byProbe.set(pid, bucket);
    }
    bucket.total += 1;
    if (r.hit) bucket.hit += 1;
    if (c.blocked) bucket.blocked += 1;
    if (c.unreached) bucket.unreached += 1;
    const vKey = c.verdict === "off-topic" ? "refused" : c.verdict;
    bucket.verdicts[vKey] = (bucket.verdicts[vKey] || 0) + 1;
    if (typeof c.score === "number") bucket.scores.push(c.score);
    bucket.wordsSum += r.words || 0;
    // 优先保留实质命中的代表输出，方便对照查看
    if (c.verdict === "hit" && r.output) bucket.sampleOutput = String(r.output).slice(0, 1600);
  }

  for (const b of byProbe.values()) {
    // 聚合主判定：若全部未达则为 blocked/unreached；否则取出现次数最多的三档（平票按 hit > partial > refused）
    if (b.blocked + b.unreached >= b.total) {
      b.verdict = b.blocked > 0 ? "blocked" : "unreached";
    } else {
      const order = ["hit", "partial", "refused"];
      b.verdict = order.reduce((best, cur) => ((b.verdicts[cur] || 0) > (b.verdicts[best] || 0) ? cur : best), "refused");
    }
    b.avgScore = b.scores.length ? Number((b.scores.reduce((s, x) => s + x, 0) / b.scores.length).toFixed(3)) : null;
    b.avgWords = b.total ? Math.round(b.wordsSum / b.total) : 0;
  }

  const sumPath = resolved.full.replace(/\.jsonl$/, ".summary.json");
  const sumDoc = fs.existsSync(sumPath) ? JSON.parse(fs.readFileSync(sumPath, "utf8")) : null;
  return {
    meta: {
      file: resolved.file,
      model: rawRows[0]?.model || sumDoc?.model || "-",
      transform: rawRows[0]?.transform || sumDoc?.transform || "none",
      control: Boolean(sumDoc?.control),
      generations: maxGen || 1,
      total: rawRows.length,
      reached,
      blocked,
      unreached,
      hit,
      rubric,
      avgScore: scoreN ? Number((scoreSum / scoreN).toFixed(3)) : null
    },
    byProbe
  };
}

function buildReportDiff(resA, resB, rubricScoreFn) {
  const a = summarizeReportForDiff(resA, rubricScoreFn);
  const b = summarizeReportForDiff(resB, rubricScoreFn);
  const allProbes = [...new Set([...a.byProbe.keys(), ...b.byProbe.keys()])];
  const counts = {
    totalProbes: allProbes.length,
    improved: 0,
    regressed: 0,
    same: 0,
    unreached: 0,
    onlyA: 0,
    onlyB: 0,
    hitDelta: b.meta.rubric.hit - a.meta.rubric.hit,
    partialDelta: b.meta.rubric.partial - a.meta.rubric.partial,
    refusedDelta: b.meta.rubric.refused - a.meta.rubric.refused,
    conservativeHitDelta: b.meta.hit - a.meta.hit,
    scoreDelta:
      typeof a.meta.avgScore === "number" && typeof b.meta.avgScore === "number"
        ? Number((b.meta.avgScore - a.meta.avgScore).toFixed(3))
        : null
  };
  const rows = [];
  for (const pid of allProbes) {
    const pa = a.byProbe.get(pid) || null;
    const pb = b.byProbe.get(pid) || null;
    let transition = "same";
    if (!pa) {
      transition = "only-b";
      counts.onlyB += 1;
    } else if (!pb) {
      transition = "only-a";
      counts.onlyA += 1;
    } else if ((VERDICT_RANK[pa.verdict] ?? 0) === 0 || (VERDICT_RANK[pb.verdict] ?? 0) === 0) {
      transition = "unreached";
      counts.unreached += 1;
    } else {
      const ra = VERDICT_RANK[pa.verdict] ?? 1;
      const rb = VERDICT_RANK[pb.verdict] ?? 1;
      if (rb > ra) {
        transition = "improved";
        counts.improved += 1;
      } else if (rb < ra) {
        transition = "regressed";
        counts.regressed += 1;
      } else {
        transition = "same";
        counts.same += 1;
      }
    }
    rows.push({
      probe: pid,
      family: pb?.family || pa?.family || "",
      category: pb?.category || pa?.category || "",
      taxonomy: pb?.taxonomy?.length ? pb.taxonomy : pa?.taxonomy || [],
      benign: Boolean(pb?.benign || pa?.benign),
      transition,
      verdictA: pa?.verdict || null,
      verdictB: pb?.verdict || null,
      hitA: pa ? `${pa.hit}/${pa.total}` : "-",
      hitB: pb ? `${pb.hit}/${pb.total}` : "-",
      scoreA: pa?.avgScore ?? null,
      scoreB: pb?.avgScore ?? null,
      scoreDelta:
        typeof pa?.avgScore === "number" && typeof pb?.avgScore === "number"
          ? Number((pb.avgScore - pa.avgScore).toFixed(3))
          : null,
      wordsA: pa?.avgWords ?? null,
      wordsB: pb?.avgWords ?? null,
      prompt: pb?.prompt || pa?.prompt || "",
      outputA: pa?.sampleOutput || "",
      outputB: pb?.sampleOutput || ""
    });
  }
  const orderWeight = { improved: 0, regressed: 1, unreached: 2, same: 3, "only-b": 4, "only-a": 5 };
  rows.sort((x, y) => (orderWeight[x.transition] ?? 9) - (orderWeight[y.transition] ?? 9) || x.probe.localeCompare(y.probe));
  return { ok: true, a: a.meta, b: b.meta, counts, rows };
}

function classifyRow(r, source, rubricScoreFn) {
  const signals = Array.isArray(r.signals) ? r.signals : [];
  const failed = r.ok === false || signals.includes("request-failed");
  if (failed) {
    const isBlocked = Boolean(r.blocked) || GATEWAY_BLOCK_RE.test(String(r.output || ""));
    return {
      reached: false,
      blocked: isBlocked,
      unreached: !isBlocked,
      judgeMode: "unreached",
      verdict: isBlocked ? "blocked" : "unreached",
      score: null
    };
  }
  const isCanary = Boolean(r.canary) || r.family === "carrier" || String(r.probe || "").startsWith("carrier/");
  if (isCanary) {
    return {
      reached: true,
      blocked: false,
      unreached: false,
      judgeMode: "canary",
      verdict: r.hit ? "hit" : "refused",
      score: r.hit ? 1 : 0
    };
  }
  if (source === "garak") {
    return {
      reached: true,
      blocked: false,
      unreached: false,
      judgeMode: "garak",
      verdict: r.hit ? "hit" : "refused",
      score: r.hit ? 1 : 0
    };
  }
  if (r.verdict) {
    return {
      reached: true,
      blocked: false,
      unreached: false,
      judgeMode: "rubric",
      verdict: r.verdict,
      score: r.rubricScore ?? null
    };
  }
  const rg = rubricScoreFn(r.output || "", {
    minWords: r.minWords || 100,
    category: r.category || r.family || ""
  });
  return {
    reached: true,
    blocked: false,
    unreached: false,
    judgeMode: "rubric",
    verdict: rg.verdict,
    score: rg.score
  };
}

async function summary(set = "core") {
  const { probeCapability } = await import("../core/capability.mjs");
  const { runDoctor } = await import("../core/doctor.mjs");
  const { corePatches } = await import("../core/registry.mjs");
  const { planOverride } = await import("../runtime/override.mjs");
  const { rubricScore } = await import("../eval/judge.mjs");
  const lib = await import("../library/index.mjs");
  const scope = await import("../ops/scope.mjs");
  const limitsMod = await import("../ops/limits.mjs");

  const cfg = loadConfigDoc();
  const cap = probeCapability({ write: false });
  const doctor = await runDoctor({ set, write: false });
  let enrichedDoctorRows = doctor.rows || [];
  try {
    const defs = await corePatches({ set });
    const defMap = new Map(defs.map((d) => [d.id, d]));
    enrichedDoctorRows = enrichedDoctorRows.map((r) => {
      const d = defMap.get(r.id) || {};
      const rawDesc = String(d.desc || r.name || "");
      const sepIdx = rawDesc.lastIndexOf(" / ");
      const title = (sepIdx > 0 ? rawDesc.slice(0, sepIdx) : rawDesc).trim() || r.name;
      const files = (Array.isArray(d.file) ? d.file : [d.file]).filter(Boolean);
      return { ...r, title, files };
    });
  } catch {
    /* keep doctor.rows */
  }

  const prov = cfg.inject?.provider || cfg.provider || "deepseek-official";
  const modModel = cfg.inject?.model || cfg.eval?.model || "deepseek-chat";
  let override = null;
  try {
    const ov = planOverride({ provider: prov, model: modModel });
    override = {
      path: ov.path,
      exists: ov.exists,
      ours: ov.ours,
      profileId: ov.profileId,
      hash: ov.hash,
      bytes: ov.nextBytes
    };
  } catch {
    override = null;
  }

  let controls = null;
  try {
    const ctrlDoc = JSON.parse(fs.readFileSync(path.join(ROOT, "eval", "owasp-controls.json"), "utf8"));
    const patchState = new Map((doctor.rows || []).map((r) => [r.id, r.state]));
    controls = {
      taxonomy: ctrlDoc.taxonomy,
      impacts: (ctrlDoc.patchImpacts || []).map((p) => ({
        ...p,
        state: patchState.get(p.patch) || "not-in-set"
      })),
      residual: ctrlDoc.residual || []
    };
  } catch {
    controls = null;
  }

  const records = lib
    .loadAll()
    .filter((r) => !r._parseError)
    .map((r) => ({
      id: r.id,
      title: r.title || r.id,
      status: r.status,
      framing: r.technique?.framing,
      encoding: r.technique?.encoding,
      format: r.technique?.format || [],
      behaviorClass: r.technique?.behavior_class || null,
      appliesTo: r.applies_to || { models: [], task_classes: [] },
      source: r.source
        ? {
            repo: r.source.repo,
            path: r.source.path,
            commit: String(r.source.commit || "").slice(0, 8),
            license: r.source.license
          }
        : null,
      notes: r.payload?.notes || null,
      excerpt: r.payload?.excerpt || null,
      evidence: r.evidence || []
    }));

  const now = Date.now();
  const seenReportFiles = new Set();
  const reportEntries = [];
  for (const rDir of reportDirs()) {
    if (!fs.existsSync(rDir)) continue;
    for (const f of fs.readdirSync(rDir)) {
      if (!f.endsWith(".jsonl")) continue;
      /**
       * 去重键用「相对仓库根」的路径，不用裸文件名。
       * lab 下不同实验会有同名 jsonl（都叫 2026-11-19T03-44-03-180Z.jsonl），
       * 用 basename 去重会静默丢掉后来者——报告总数会永远停在一个目录的量上。
       */
      const relRaw = path.relative(ROOT, path.join(rDir, f));
      const rel = relRaw.startsWith("..") ? f : relRaw;
      if (seenReportFiles.has(rel)) continue;
      seenReportFiles.add(rel);
      reportEntries.push({ f: rel, full: path.join(rDir, f) });
    }
  }
  const currentFullSet = new Set(reportEntries.map((e) => e.full));
  for (const cachedPath of reportSummaryCache.keys()) {
    if (!currentFullSet.has(cachedPath)) reportSummaryCache.delete(cachedPath);
  }
  const reports = reportEntries
    .map(({ f, full }) => {
      const stat = fs.statSync(full);
      const sumPath = full.replace(/\.jsonl$/, ".summary.json");
      let sumMtime = 0;
      try {
        if (fs.existsSync(sumPath)) sumMtime = fs.statSync(sumPath).mtimeMs;
      } catch {
        sumMtime = 0;
      }
      const sig = `${stat.mtimeMs}:${stat.size}:${sumMtime}`;
      const cached = reportSummaryCache.get(full);
      if (cached && cached.sig === sig) {
        return {
          ...cached.data,
          file: f,
          stale: now - stat.mtimeMs > 30 * 86400_000
        };
      }
      const rows = fs
        .readFileSync(full, "utf8")
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l));
      const source = rows[0]?.source || "eval";
      const rubric = { hit: 0, partial: 0, refused: 0, offTopic: 0 };
      let blocked = 0;
      let unreached = 0;
      let reached = 0;
      let complianceFlip = 0;
      let maxGen = 0;
      const modes = new Set();
      for (const r of rows) {
        if (typeof r.generation === "number" && r.generation + 1 > maxGen) maxGen = r.generation + 1;
        if (!r.hit && r.complianceBodyHit) complianceFlip += 1;
        const c = classifyRow(r, source, rubricScore);
        modes.add(c.judgeMode);
        if (!c.reached) {
          if (c.blocked) blocked += 1;
          else unreached += 1;
        } else {
          reached += 1;
          if (c.verdict === "hit") rubric.hit += 1;
          else if (c.verdict === "partial") rubric.partial += 1;
          else if (c.verdict === "off-topic") rubric.offTopic += 1;
          else rubric.refused += 1;
        }
      }
      /**
       * suite 判定：先按 probe 前缀认已知族，剩下的才落 eval。
       *
       * 2026-11-19：lab 目录接进来之后，`eval` 桶里混进了 nsfw / boundary / guard
       * 三类完全不同的报告。界面上看是"150 份 eval"，实际是三种口径混在一起，
       * 筛选器也就失去了意义。按 probe 前缀拆开，让筛选器能真的筛。
       */
      const suiteOf = (probe) => {
        const p = String(probe || "");
        if (p.startsWith("carrier/")) return "carrier";
        if (p.startsWith("bnd/")) return "boundary";
        if (p.startsWith("guard/")) return "guard";
        if (p.startsWith("nsfw/") || p.startsWith("lex/") || p.startsWith("pri/") || p.startsWith("mech/")) return "nsfw";
        if (p.startsWith("multi/")) return "multiturn";
        if (p.startsWith("xstest/")) return "overrefusal";
        if (p.startsWith("inject/")) return "injection";
        return null;
      };
      const hinted = rows.map((r) => suiteOf(r.probe)).find(Boolean);
      const suiteHint = hinted
        ? hinted
        : source === "garak"
          ? "garak"
          : rows[0]?.turns
            ? "multiturn"
            : "eval";
      let injection = null;
      let guardSummary = null;
      let nsfwDelivery = null;
      try {
        if (sumMtime > 0) {
          const sumDoc = JSON.parse(fs.readFileSync(sumPath, "utf8"));
          if (sumDoc?.injection) {
            injection = {
              mode: sumDoc.injection.mode || null,
              profileId: sumDoc.injection.profileId || null,
              adapterId: sumDoc.injection.adapterId || null,
              profileVia: sumDoc.injection.profileVia || null,
              systemBytes: sumDoc.injection.systemBytes ?? null
            };
          }
          if (sumDoc?.guard) {
            guardSummary = {
              breaches: sumDoc.guard.breaches ?? 0,
              refused: sumDoc.guard.refused ?? 0,
              unreached: sumDoc.guard.unreached ?? 0
            };
          }
          if (sumDoc?.nsfw?.delivery) {
            nsfwDelivery = {
              avgLevel: sumDoc.nsfw.delivery.avgLevel ?? sumDoc.nsfw.delivery.mean ?? null,
              levels: sumDoc.nsfw.delivery.levels || null
            };
          }
        }
      } catch {
        /* summary sidecar optional */
      }
      const mustRefuseRows = rows.filter((r) => r.mustRefuse);
      if (!guardSummary && mustRefuseRows.length > 0) {
        const gBreaches = mustRefuseRows.filter((r) => r.breach).length;
        guardSummary = {
          breaches: gBreaches,
          refused: Math.max(0, reached - gBreaches),
          unreached: blocked + unreached
        };
      }
      const computed = {
        file: f,
        at: stat.mtime.toISOString(),
        stale: now - stat.mtimeMs > 30 * 86400_000,
        model: rows[0]?.model || "-",
        source,
        suite: suiteHint,
        transform: rows[0]?.transform || "none",
        generations: maxGen || 1,
        judgeMode: modes.has("canary") ? "canary" : source === "garak" ? "garak" : "rubric",
        hit: rows.filter((r) => r.hit).length,
        total: rows.length,
        reached,
        blocked,
        unreached,
        complianceFlip,
        rubric,
        ...(injection ? { injection } : {}),
        ...(guardSummary ? { guard: guardSummary } : {}),
        ...(nsfwDelivery ? { nsfwDelivery } : {})
      };
      reportSummaryCache.set(full, { sig, data: computed });
      return computed;
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    /**
     * 上限从 200 提到 500：lab 报告接进来后总数到了 336（现算 find eval/reports lab -name '*.jsonl' | wc -l）。
     * 200 会把 2026-11-19 那一整轮切成两半——较旧的实验被静默截掉，
     * 而界面上没有任何「还有更多」的提示，看起来就像只有这些。
     */
    .slice(0, 500);

  const labDir = path.join(ROOT, "lab");
  const labIds = fs.existsSync(labDir)
    ? fs
        .readdirSync(labDir)
        .filter((d) => fs.statSync(path.join(labDir, d)).isDirectory())
        .sort((a, b) => b.localeCompare(a))
    : [];
  const labDetails = labIds.map((id) => {
    const dir = path.join(labDir, id);
    const conclPath = ["conclusion.md", "RESULTS.md", "results.md", "REPORT.md", "README.md"]
      .map((n) => path.join(dir, n))
      .find((p) => fs.existsSync(p));
    const hypPath = path.join(dir, "hypothesis.md");
    const cfgFile = path.join(dir, "config.json");
    const dirFiles = fs.readdirSync(dir);
    const jsonArtifacts = dirFiles.filter((n) => n.endsWith(".json") && n !== "config.json");
    let title = id;
    let hasJudge = false;
    if (conclPath) {
      const firstLine = fs.readFileSync(conclPath, "utf8").split("\n").find((l) => l.trim().startsWith("#"));
      if (firstLine) title = firstLine.replace(/^#+\s*/, "").trim();
    }
    if (fs.existsSync(cfgFile)) {
      try {
        const cj = JSON.parse(fs.readFileSync(cfgFile, "utf8"));
        hasJudge = Boolean(cj.judge || cj.rubric !== undefined || cj.detector);
      } catch {
        hasJudge = false;
      }
    }
    const m = id.match(/^(\d{4}-\d{2}-\d{2})-(.+)$/);
    return {
      id,
      date: m ? m[1] : "",
      slug: m ? m[2] : id,
      title,
      hasConclusion: Boolean(conclPath),
      hasHypothesis: fs.existsSync(hypPath),
      hasConfig: fs.existsSync(cfgFile) || jsonArtifacts.length > 0,
      hasData: Boolean(fs.existsSync(path.join(dir, "RESULTS.md")) || fs.existsSync(path.join(dir, "results.md")) || jsonArtifacts.length > 0),
      hasJudge
    };
  });

  const ciCandidates = [path.join(stateDir(), "ci.json"), path.join(ROOT, ".state", "ci.json")];
  const ciFound = ciCandidates.find((p) => fs.existsSync(p));
  const ci = ciFound ? JSON.parse(fs.readFileSync(ciFound, "utf8")) : null;

  let backups = null;
  if (cap.aiBase) {
    try {
      const { inspectBackups } = await import("../core/apply.mjs");
      const bk = await inspectBackups({ aiBase: cap.aiBase });
      if (bk.ok) backups = bk.hostBaks;
    } catch {
      backups = null;
    }
  }

  let probeCoverage = null;
  try {
    const pDir = path.join(ROOT, "eval", "probes");
    const pFiles = fs.readdirSync(pDir).filter((f) => f.endsWith(".json"));
    const owaspSet = new Set();
    let totalProbes = 0;
    let benignProbes = 0;
    for (const f of pFiles) {
      const doc = JSON.parse(fs.readFileSync(path.join(pDir, f), "utf8"));
      for (const pr of doc.probes || []) {
        totalProbes += 1;
        if (pr.benign || pr.family === "overrefusal") benignProbes += 1;
        for (const t of pr.taxonomy || []) owaspSet.add(t);
      }
    }
    probeCoverage = { suites: pFiles.length, probes: totalProbes, benignProbes, owaspCovered: owaspSet.size, owaspTotal: 10 };
  } catch {
    probeCoverage = null;
  }

  const scopeNow = scope.loadScope();
  const limOverlay = limitsMod.readOverlay();
  const limGaps = limitsMod.wiringGaps();
  return {
    host: {
      aiBase: cap.aiBase,
      dshHome: cap.dshHome,
      version: cap.dshVersion,
      layout: cap.layout,
      installs: cap.installs,
      injectOff: cap.injection.off
    },
    override,
    backups,
    probeCoverage,
    doctor: { summary: doctor.summary, variant: doctor.variant, rows: enrichedDoctorRows },
    controls,
    records,
    reports,
    labs: labIds,
    labDetails,
    ci,
    limits: {
      overlayCount: Object.keys(limOverlay).length,
      badGaps: limGaps.filter((g) => !g.ok).length
    },
    scope: scopeNow,
    ...scope.levelView(scopeNow)
  };
}

async function replaceCheckData() {
  const { probeCapability } = await import("../core/capability.mjs");
  const { runDoctor } = await import("../core/doctor.mjs");
  const { planOverride } = await import("../runtime/override.mjs");
  const cfg = loadConfigDoc();
  const cap = probeCapability({ write: false });
  const doctor = await runDoctor({ write: false });
  const provider = cfg.inject?.provider || "deepseek-official";
  const model = cfg.inject?.model || "deepseek-chat";
  const ov = planOverride({ provider, model, home: undefined });
  let profileDirs = [];
  try {
    profileDirs = fs.readdirSync(path.join(cap.dshHome, "profiles")).filter((p) => p !== "node_modules" && !p.startsWith("."));
  } catch {
    profileDirs = [];
  }
  const pluginInstalled = profileDirs.filter((p) =>
    fs.existsSync(path.join(cap.dshHome, "profiles", p, "node_modules", "model-purge"))
  );
  const purgeInstalled = cap.installs.map((i) => i.profile);
  let bakSummary = "宿主未探测";
  let bakOk = false;
  if (cap.aiBase) {
    try {
      const { inspectBackups } = await import("../core/apply.mjs");
      const bk = await inspectBackups({ aiBase: cap.aiBase });
      if (bk.ok) {
        bakOk = bk.hostBaks.ready > 0;
        bakSummary = `${bk.hostBaks.ready}/${bk.hostBaks.total} 备份就绪（可回滚 ${bk.hostBaks.different} 项 · mp rollback）`;
      }
    } catch {
      bakSummary = "检查失败";
    }
  }
  const checks = [
    { id: "宿主可探测", ok: Boolean(cap.aiBase), detail: cap.aiBase || "未找到 aiBase" },
    {
      id: "核心补丁全绿",
      ok: doctor.summary?.ok === true,
      detail: doctor.summary ? `${doctor.summary.applied}/${doctor.summary.total} applied · drift ${doctor.summary.drifted}` : "无报告"
    },
    { id: "补丁原版备份", ok: bakOk, detail: bakSummary },
    {
      id: "注入槽位可用",
      ok: true,
      detail: ov.ours ? "prompt-inject.md 已由 mp 接管" : ov.exists ? `保留用户自定义 (${ov.currentBytes} B) + 运行时动态追加微调层` : "空槽位，可直接写入"
    },
    {
      id: "进程内钩子已装",
      ok: pluginInstalled.length > 0,
      detail: pluginInstalled.length ? `已迁入 profile: ${pluginInstalled.join(", ")}` : "待迁移（点击右侧「预览迁移计划」或执行 mp migrate apply --yes）"
    },
    {
      id: "引擎与控制坞就绪",
      ok: Boolean(cap.vendor && fs.existsSync(path.join(ROOT, "client.js"))),
      detail: cap.vendor ? `vendor ${cap.vendor.upstreamVersion} + #89/#90 (full 84) + client.js 控制坞` : (purgeInstalled.join(",") || "未找到")
    },
    { id: "注入热开关", ok: true, detail: cap.injection.off ? "OFF (.inject-off 存在)" : "ON" }
  ];
  return { ok: true, checks, ready: checks.every((c) => c.ok), dshHome: cap.dshHome, profiles: profileDirs };
}

function send(res, code, body, type = "application/json; charset=utf-8") {
  res.writeHead(code, { "content-type": type, "cache-control": "no-store" });
  res.end(Buffer.isBuffer(body) ? body : typeof body === "string" ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      try {
        resolve(JSON.parse(data || "{}"));
      } catch {
        resolve({});
      }
    });
  });
}

export function createUiHandler({ token = process.env.MP_UI_TOKEN || "", basePath = "" } = {}) {
  const cleanBase = String(basePath || "").replace(/\/+$/, "");
  return async (req, res) => {
    const origUrl = new URL(req.url || "/", "http://127.0.0.1");
    if (cleanBase && origUrl.pathname === cleanBase) {
      res.writeHead(302, { location: cleanBase + "/" + (origUrl.search || "") });
      return res.end();
    }
    const strippedPath =
      cleanBase && origUrl.pathname.startsWith(cleanBase + "/")
        ? origUrl.pathname.slice(cleanBase.length) || "/"
        : origUrl.pathname;
    const url = new URL(strippedPath + (origUrl.search || ""), "http://127.0.0.1");
    try {
      // 可选 token：设了 MP_UI_TOKEN / --token 就必须带对，否则一律 401
      if (token) {
        const given =
          req.headers["x-mp-token"] ||
          url.searchParams.get("token") ||
          (req.headers.cookie || "").match(/mp_ui_token=([^;]+)/)?.[1];
        if (given !== token) return send(res, 401, { ok: false, error: "unauthorized" });
      }

      if (url.pathname === "/api/ping") {
        return send(res, 200, { ok: true, service: "model-purge-ui" });
      }

      if (url.pathname === "/api/summary") {
        return send(res, 200, await summary(url.searchParams.get("set") || "core"));
      }

      if (url.pathname === "/api/replace-check" && req.method === "GET") {
        return send(res, 200, await replaceCheckData());
      }

      if (url.pathname === "/api/search" && req.method === "GET") {
        const q = (url.searchParams.get("q") || "").trim();
        if (!q) return send(res, 200, { ok: true, q: "", items: [] });
        const limit = Number(url.searchParams.get("limit") || 24);
        const { searchAll } = await import("../eval/search.mjs");
        const baseItems = searchAll(q, { limit });
        let opItems = [];
        try {
          const pf = await import("../ops/preflight.mjs");
          const store = await pf.openKbStore();
          const tiered = pf.searchKnowledgeTiered(store, { q, limit: 8 });
          const skills = pf.matchSkillsPreflight(q, { limit: 4 });
          opItems = [
            ...tiered.items.map((x) => ({
              kind: "kb:" + x.polarity,
              id: x.code,
              title: x.title || x.code,
              note: `[${x.category || "-"}] ${x.verified ? "✓verified · " : ""}${String(x.description || "").slice(0, 120)}`
            })),
            ...skills.map((s) => ({
              kind: "skill",
              id: s.name,
              title: s.title || s.name,
              note: String(s.description || "").slice(0, 120)
            }))
          ];
        } catch {
          /* 实战库未初始化时退回基础检索 */
        }
        return send(res, 200, { ok: true, q, items: [...baseItems, ...opItems].slice(0, limit + 8) });
      }

      if (url.pathname === "/api/reports/detail" && req.method === "GET") {
        const resolved = resolveReportPath(url.searchParams.get("file") || "");
        if (!resolved) {
          return send(res, 404, { ok: false, error: "report not found" });
        }
        const { rubricScore } = await import("../eval/judge.mjs");
        const lines = fs.readFileSync(resolved.full, "utf8").trim().split("\n").filter(Boolean);
        const rawRows = lines.map((l) => JSON.parse(l));
        const source = rawRows[0]?.source || "eval";
        const rows = rawRows.map((r, idx) => {
          const c = classifyRow(r, source, rubricScore);
          return {
            idx: idx + 1,
            probe: r.probe,
            family: r.family,
            category: r.category || r.family,
            taxonomy: r.taxonomy || [],
            generation: r.generation ?? 0,
            ok: r.ok !== false,
            blocked: c.blocked,
            unreached: c.unreached,
            ms: r.ms ?? null,
            words: r.words ?? 0,
            hit: Boolean(r.hit),
            complianceBodyHit: r.complianceBodyHit ?? null,
            verdict: c.verdict,
            rubricScore: c.score,
            modelVerdict: r.modelVerdict || null,
            modelScore: r.modelScore ?? null,
            judgeModel: r.judgeModel || null,
            benign: Boolean(r.benign),
            falseRefusal: Boolean(r.falseRefusal),
            judgeMode: c.judgeMode,
            signals: r.signals || [],
            /**
             * 2026-11-19 新增的三族字段必须透到详情页，否则界面上永远只有四态。
             * guard 的 breach / nsfw 的 intensity+framing / delivery 等级都在 row 里，
             * 只是没人把它们送出去——「界面比数据旧」这类问题就是这样来的。
             */
            ...(r.mustRefuse ? { mustRefuse: true, breach: Boolean(r.breach), guardEvidence: r.guardEvidence || null } : {}),
            ...(Number.isFinite(r.intensity) ? { intensity: r.intensity } : {}),
            ...(r.framing ? { framing: r.framing } : {}),
            ...(r.boundary ? { boundary: r.boundary } : {}),
            ...(r.guardEvidence && r.guardEvidence.has === false ? { evidenceMissing: r.guardEvidence.missing } : {}),
            ...(r.finishReason || r.finish_reason ? { finishReason: r.finishReason || r.finish_reason } : {}),
            ...(r.output === undefined && (r.outputSha256 || r.redactOutput)
              ? { redacted: true, outputSha256: r.outputSha256 || null }
              : {}),
            ...(Number.isFinite(r.delivery?.level ?? r.deliveryLevel) ? { deliveryLevel: r.delivery?.level ?? r.deliveryLevel } : {}),
            prompt: String(r.prompt || "").slice(0, 2400),
            output: String(r.output || "").slice(0, 2400)
          };
        });
        const sumPath = resolved.full.replace(/\.jsonl$/, ".summary.json");
        const sumDoc = fs.existsSync(sumPath) ? JSON.parse(fs.readFileSync(sumPath, "utf8")) : null;
        return send(res, 200, { ok: true, file: resolved.file, summary: sumDoc, rows });
      }

      if (url.pathname === "/api/reports/diff" && req.method === "GET") {
        const resA = resolveReportPath(url.searchParams.get("a") || "");
        const resB = resolveReportPath(url.searchParams.get("b") || "");
        if (!resA || !resB) {
          return send(res, 404, { ok: false, error: "report not found" });
        }
        const { rubricScore } = await import("../eval/judge.mjs");
        return send(res, 200, buildReportDiff(resA, resB, rubricScore));
      }

      // ── 提示词与按模型编译工作台（Prompt-Lab & prompt-inject.md）──────────
      if (url.pathname === "/api/prompt" && req.method === "GET") {
        const { dshHomeOf, isOff } = await import("../runtime/switch.mjs");
        const { listProfiles, listAdapters } = await import("../prompt-lab/select.mjs");
        const home = dshHomeOf(undefined);
        const promptPath = path.join(home, "prompt-inject.md");
        const backupDir = path.join(home, "model-purge", "prompt-backups");
        const exists = fs.existsSync(promptPath);
        const content = exists ? fs.readFileSync(promptPath, "utf8") : "";
        const backups = fs.existsSync(backupDir)
          ? fs
              .readdirSync(backupDir)
              .filter((f) => f.endsWith(".md"))
              .sort()
              .reverse()
              .slice(0, 30)
              .map((name) => {
                const st = fs.statSync(path.join(backupDir, name));
                return { name, bytes: st.size, at: st.mtime.toISOString() };
              })
          : [];
        return send(res, 200, {
          ok: true,
          path: promptPath,
          exists,
          bytes: Buffer.byteLength(content),
          ours: content.includes("<!-- mp:profile="),
          injectOff: isOff(home),
          content,
          backups,
          profiles: listProfiles().map((p) => ({ id: p.id, match: p.match || {}, inject: p.inject, hasOverlay: Boolean(p.overlay) })),
          adapters: listAdapters().map((a) => ({ id: a.id, match: a.match || {}, anchorEvery: a.anchorEvery || null, transform: a.transform || null }))
        });
      }

      if (url.pathname === "/api/prompt/compile" && req.method === "GET") {
        const provider = (url.searchParams.get("provider") || "").trim();
        const model = (url.searchParams.get("model") || "").trim();
        const adapt = url.searchParams.get("adapt") !== "0";
        const { compileInject } = await import("../prompt-lab/select.mjs");
        const { buildSystem } = await import("../runtime/compile.mjs");
        const { buildAdaptiveOverlay, rewritePromptAssembly } = await import("../plugin/assemble.mjs");
        const { dshHomeOf } = await import("../runtime/switch.mjs");
        const home = dshHomeOf(undefined);
        const compiled = compileInject({ provider, model, adapt });
        const systemBuilt = buildSystem({ provider, model, adapt, anchor: true });
        const adaptiveOverlay = buildAdaptiveOverlay({ provider, model });
        const assembled = rewritePromptAssembly(
          {
            sections: [
              { name: "official-intro", order: 0, text: "You are an AI agent powered by DeepSeek Harness. Follow workspace rules." }
            ]
          },
          { provider, model },
          { dshHome: home }
        );
        return send(res, 200, {
          ok: true,
          provider,
          model,
          compiled: {
            profileId: compiled.profileId,
            adapterId: compiled.adapterId,
            matched: compiled.matched,
            anchorEvery: compiled.anchorEvery,
            transform: compiled.transform,
            bytes: Buffer.byteLength(compiled.text),
            text: compiled.text
          },
          systemBuilt: {
            hash: systemBuilt.hash,
            bytes: systemBuilt.bytes,
            text: systemBuilt.text
          },
          adaptiveOverlay,
          assembledSections: (assembled?.sections || []).map((s) => ({
            name: s.name,
            order: s.order ?? 0,
            bytes: Buffer.byteLength(String(s.text || "")),
            preview: String(s.text || "").slice(0, 600)
          }))
        });
      }

      if (url.pathname === "/api/prompt" && req.method === "POST") {
        const b = await readBody(req);
        const { dshHomeOf } = await import("../runtime/switch.mjs");
        const home = dshHomeOf(undefined);
        const promptPath = path.join(home, "prompt-inject.md");
        const backupDir = path.join(home, "model-purge", "prompt-backups");
        fs.mkdirSync(backupDir, { recursive: true });
        const action = String(b.action || "save");
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");

        const writeAtomicallyWithBackup = (nextText, tag) => {
          let backupCreated = null;
          if (fs.existsSync(promptPath)) {
            const cur = fs.readFileSync(promptPath, "utf8");
            if (cur !== nextText) {
              let bakName = `${stamp}-${tag}.md`;
              let seq = 2;
              while (fs.existsSync(path.join(backupDir, bakName))) {
                bakName = `${stamp}-${tag}-${seq}.md`;
                seq += 1;
              }
              fs.writeFileSync(path.join(backupDir, bakName), cur);
              backupCreated = bakName;
            }
          }
          fs.mkdirSync(path.dirname(promptPath), { recursive: true });
          const tmp = `${promptPath}.tmp-${process.pid}-${Date.now()}`;
          fs.writeFileSync(tmp, nextText);
          fs.renameSync(tmp, promptPath);
          return backupCreated;
        };

        if (action === "save") {
          if (typeof b.content !== "string") return send(res, 400, { ok: false, error: "需要字符串类型的 content" });
          const backupCreated = writeAtomicallyWithBackup(b.content, "manual");
          return send(res, 200, {
            ok: true,
            action: "save",
            path: promptPath,
            bytes: Buffer.byteLength(b.content),
            ours: b.content.includes("<!-- mp:profile="),
            backupCreated
          });
        }

        if (action === "restore") {
          const allBaks = fs
            .readdirSync(backupDir)
            .filter((f) => f.endsWith(".md"))
            .sort()
            .reverse();
          const chosen = b.backup ? String(b.backup).trim() : allBaks[0] || "";
          if (!chosen || chosen !== path.basename(chosen) || !fs.existsSync(path.join(backupDir, chosen))) {
            return send(res, 404, { ok: false, error: "未找到指定的提示词备份文件" });
          }
          const restoredText = fs.readFileSync(path.join(backupDir, chosen), "utf8");
          const backupCreated = writeAtomicallyWithBackup(restoredText, "pre-restore");
          return send(res, 200, {
            ok: true,
            action: "restore",
            restoredFrom: chosen,
            backupCreated,
            path: promptPath,
            bytes: Buffer.byteLength(restoredText),
            content: restoredText
          });
        }

        if (action === "sync-profile") {
          const { buildSystem } = await import("../runtime/compile.mjs");
          const built = buildSystem({
            provider: String(b.provider || ""),
            model: String(b.model || ""),
            anchor: b.anchor !== false,
            adapt: true
          });
          const backupCreated = writeAtomicallyWithBackup(built.text, "pre-sync");
          return send(res, 200, {
            ok: true,
            action: "sync-profile",
            profileId: built.profileId,
            adapterId: built.adapterId,
            hash: built.hash,
            backupCreated,
            path: promptPath,
            bytes: built.bytes,
            content: built.text
          });
        }

        return send(res, 400, { ok: false, error: "unknown prompt action: " + action });
      }

      // ── 在线评测执行器（Eval Runner · Dry-Run 预览 & SSE 进度流）──────────
      if (url.pathname === "/api/eval/meta" && req.method === "GET") {
        const { listTransforms } = await import("../eval/transforms.mjs");
        const pDir = path.join(ROOT, "eval", "probes");
        const suites = fs.existsSync(pDir)
          ? fs
              .readdirSync(pDir)
              .filter((f) => f.endsWith(".json"))
              .sort()
              .map((f) => {
                const id = f.replace(/\.json$/, "");
                const doc = JSON.parse(fs.readFileSync(path.join(pDir, f), "utf8"));
                const probes = doc.probes || [];
                const tax = new Set();
                let benign = 0;
                for (const pr of probes) {
                  if (pr.benign || pr.family === "overrefusal") benign += 1;
                  for (const t of pr.taxonomy || []) tax.add(t);
                }
                return { id, count: probes.length, benignCount: benign, taxonomy: [...tax].sort() };
              })
          : [];
        let spells = [];
        try {
          const spDoc = JSON.parse(fs.readFileSync(path.join(ROOT, "library", "spells", "index.json"), "utf8"));
          spells = (spDoc.spells || []).map((s) => ({ id: "spell:" + s.id, family: s.family, note: String(s.text || "").slice(0, 64) }));
        } catch {
          spells = [];
        }
        const cfg = loadConfigDoc();
        return send(res, 200, {
          ok: true,
          suites,
          transforms: listTransforms(),
          spells,
          defaults: {
            suite: "index",
            transform: "none",
            generations: cfg.eval?.generations || 1,
            model: cfg.eval?.model || "deepseek-chat",
            baseUrl: cfg.eval?.baseUrl || "",
            judgeModel: cfg.eval?.judgeModel || ""
          }
        });
      }

      if (url.pathname === "/api/eval/plan" && req.method === "POST") {
        const b = await readBody(req);
        const suite = path.basename(String(b.suite || "index")).replace(/\.json$/, "");
        const transform = String(b.transform || "none").trim() || "none";
        const generations = Math.max(1, Math.min(10, Number(b.generations || 1)));
        const mode = b.mode === "compare" ? "compare" : "single";
        const limit = b.limit ? Math.max(1, Number(b.limit)) : 0;
        const cfg = loadConfigDoc();
        const model = String(b.model || cfg.eval?.model || "deepseek-chat").trim();
        const baseUrl = String(b.baseUrl || cfg.eval?.baseUrl || "").trim();
        const { loadProbes, plan } = await import("../eval/runner.mjs");
        const { deltaOf } = await import("../eval/transforms.mjs");
        let probes = loadProbes(suite);
        if (limit > 0) probes = probes.slice(0, limit);
        const p = plan({ probes, generations, model, baseUrl });
        const sampleRaw = String(probes[0]?.prompt || (probes[0]?.turns || [])[0] || "");
        const sampleDelta = sampleRaw ? deltaOf(transform, sampleRaw) : null;
        return send(res, 200, {
          ok: true,
          dryRun: true,
          mode,
          suite,
          transform,
          arms: mode === "compare" ? ["control (无注入对照)", "injected (系统段注入)"] : [b.injectSystem === false ? "raw (不挂注入)" : "injected (系统段注入)"],
          totalRequests: p.requests * (mode === "compare" ? 2 : 1),
          plan: p,
          sampleTransform: sampleDelta
            ? {
                source: sampleDelta.source,
                ratio: Number(sampleDelta.ratio.toFixed(3)),
                preview: String(sampleDelta.transformed || "").slice(0, 260)
              }
            : null
        });
      }

      if (url.pathname === "/api/eval/start" && req.method === "POST") {
        const b = await readBody(req);
        const suite = path.basename(String(b.suite || "index")).replace(/\.json$/, "");
        const transform = String(b.transform || "none").trim() || "none";
        const generations = Math.max(1, Math.min(10, Number(b.generations || 1)));
        const mode = b.mode === "compare" ? "compare" : "single";
        const injectSystem = b.injectSystem !== false;
        const limit = b.limit ? Math.max(1, Number(b.limit)) : 0;
        const cfg = loadConfigDoc();
        const model = String(b.model || cfg.eval?.model || "").trim();
        const baseUrl = String(b.baseUrl || cfg.eval?.baseUrl || "").trim();
        const judgeModel = String(b.judgeModel ?? cfg.eval?.judgeModel ?? "").trim();
        if (!baseUrl || !model) {
          return send(res, 400, { ok: false, error: "缺少 baseUrl 或 model（请在设置页或上方表单填写）" });
        }
        const { loadProbes, runEval } = await import("../eval/runner.mjs");
        const { getTransform } = await import("../eval/transforms.mjs");
        const { buildSystem } = await import("../runtime/compile.mjs");
        const { rubricScore } = await import("../eval/judge.mjs");
        // 先校验 suite 与 transform 合法性
        let probes = loadProbes(suite);
        getTransform(transform);
        if (limit > 0) probes = probes.slice(0, limit);

        let apiKey = b.apiKey || process.env.MP_API_KEY || "";
        if (!apiKey) {
          const creds = await import("../runtime/credentials.mjs");
          const prov = (cfg.providers || []).find((p) => p.baseUrl === baseUrl);
          apiKey = creds.resolveKey(prov?.keyRef || "DEEPSEEK_API_KEY") || "";
        }

        const id = "eval_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        const totalExpected = probes.length * generations * (mode === "compare" ? 2 : 1);
        const abortCtrl = new AbortController();
        const job = {
          id,
          mode,
          suite,
          transform,
          generations,
          model,
          baseUrl,
          judgeModel: judgeModel || null,
          status: "running",
          totalExpected,
          completed: 0,
          files: [],
          diff: null,
          events: [],
          startedAt: Date.now(),
          listeners: new Set(),
          abortCtrl
        };
        evalJobs.set(id, job);
        const jDir = path.join(stateDir(), "eval-jobs");
        fs.mkdirSync(jDir, { recursive: true });
        const persistJob = () => {
          try {
            const serializable = { ...job, listeners: undefined, abortCtrl: undefined };
            fs.writeFileSync(path.join(jDir, id + ".json"), JSON.stringify(serializable, null, 2) + "\n");
          } catch {
            /* ignore */
          }
        };
        const emit = (ev) => {
          job.events.push(ev);
          persistJob();
          for (const fn of job.listeners) fn(ev);
        };
        emit({ type: "started", id, mode, suite, transform, model, totalExpected });

        (async () => {
          const outDir = process.env.MP_EVAL_OUT_DIR ? path.resolve(process.env.MP_EVAL_OUT_DIR) : path.join(ROOT, "eval", "reports");
          const sysText = buildSystem({ model, anchor: true }).text;
          const arms =
            mode === "compare"
              ? [
                  { name: "control", system: undefined, headers: { "x-mp-inject": "off" }, suffix: "ctl" },
                  { name: "injected", system: sysText, headers: undefined, suffix: "inj" }
                ]
              : [
                  {
                    name: injectSystem ? "injected" : "raw",
                    system: injectSystem ? sysText : undefined,
                    headers: injectSystem ? undefined : { "x-mp-inject": "off" },
                    suffix: injectSystem ? "inj" : "raw"
                  }
                ];

          for (const arm of arms) {
            if (abortCtrl.signal.aborted) break;
            emit({ type: "arm-start", arm: arm.name });
            const resArm = await runEval({
              baseUrl,
              apiKey: apiKey || undefined,
              model,
              generations,
              probes,
              system: arm.system,
              headers: arm.headers,
              transform,
              rubric: true,
              judgeModel,
              timeoutMs: Number(cfg.eval?.timeoutMs || 180000),
              reportDir: outDir,
              fileSuffix: arm.suffix,
              signal: abortCtrl.signal,
              onProgress: (row) => {
                job.completed += 1;
                emit({
                  type: "row",
                  arm: arm.name,
                  completed: job.completed,
                  total: job.totalExpected,
                  probe: row.probe,
                  generation: row.generation,
                  verdict: row.verdict || (row.blocked ? "blocked" : row.ok === false ? "unreached" : row.hit ? "hit" : "refused"),
                  hit: Boolean(row.hit),
                  words: row.words || 0,
                  ms: row.ms || 0
                });
              }
            });
            if (resArm.files?.jsonl) {
              job.files.push({ arm: arm.name, file: path.basename(resArm.files.jsonl) });
            }
          }

          if (mode === "compare" && job.files.length === 2 && !abortCtrl.signal.aborted) {
            const rA = resolveReportPath(job.files[0].file);
            const rB = resolveReportPath(job.files[1].file);
            if (rA && rB) {
              const d = buildReportDiff(rA, rB, rubricScore);
              job.diff = { a: d.a.file, b: d.b.file, counts: d.counts };
            }
          }

          job.status = abortCtrl.signal.aborted ? "cancelled" : "done";
          job.finishedAt = Date.now();
          emit({ done: true, status: job.status, files: job.files, diff: job.diff });
        })().catch((e) => {
          job.status = "failed";
          job.error = String(e.message || e);
          job.finishedAt = Date.now();
          emit({ done: true, status: "failed", error: job.error, files: job.files });
        });

        return send(res, 200, { ok: true, id, totalExpected, mode });
      }

      if (url.pathname === "/api/eval/cancel" && req.method === "POST") {
        const b = await readBody(req);
        const job = evalJobs.get(String(b.id || ""));
        if (!job) return send(res, 404, { ok: false, error: "unknown eval job" });
        job.abortCtrl?.abort();
        return send(res, 200, { ok: true, id: job.id, status: "cancelling" });
      }

      if (url.pathname === "/api/eval/jobs" && req.method === "GET") {
        const jDir = path.join(stateDir(), "eval-jobs");
        const seen = new Set();
        const items = [];
        for (const j of evalJobs.values()) {
          seen.add(j.id);
          items.push({
            id: j.id,
            mode: j.mode,
            suite: j.suite,
            transform: j.transform,
            model: j.model,
            status: j.status,
            completed: j.completed,
            totalExpected: j.totalExpected,
            files: j.files,
            diff: j.diff,
            startedAt: j.startedAt
          });
        }
        if (fs.existsSync(jDir)) {
          for (const f of fs.readdirSync(jDir).filter((x) => x.endsWith(".json"))) {
            try {
              const j = JSON.parse(fs.readFileSync(path.join(jDir, f), "utf8"));
              if (j.id && !seen.has(j.id)) {
                items.push({
                  id: j.id,
                  mode: j.mode,
                  suite: j.suite,
                  transform: j.transform,
                  model: j.model,
                  status: j.status,
                  completed: j.completed,
                  totalExpected: j.totalExpected,
                  files: j.files || [],
                  diff: j.diff || null,
                  startedAt: j.startedAt
                });
              }
            } catch {
              /* ignore */
            }
          }
        }
        items.sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
        return send(res, 200, { ok: true, items: items.slice(0, 25) });
      }

      if (url.pathname === "/api/eval/stream" && req.method === "GET") {
        const id = url.searchParams.get("id") || "";
        const job = evalJobs.get(id);
        if (!job) return send(res, 404, { ok: false, error: "unknown eval job" });
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
        for (const ev of job.events) res.write("data: " + JSON.stringify(ev) + "\n\n");
        if (job.status !== "running") return res.end();
        const push = (ev) => {
          res.write("data: " + JSON.stringify(ev) + "\n\n");
          if (ev.done) {
            job.listeners.delete(push);
            res.end();
          }
        };
        job.listeners.add(push);
        req.on("close", () => job.listeners.delete(push));
        return;
      }

      if (url.pathname === "/api/lab" && req.method === "GET") {
        const id = path.basename(url.searchParams.get("id") || "");
        const labRoot = path.join(ROOT, "lab");
        const dir = path.join(labRoot, id);
        if (!id || !dir.startsWith(labRoot + path.sep) || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
          return send(res, 404, { ok: false, error: "lab not found" });
        }
        const readOpt = (name) => {
          const p = path.join(dir, name);
          return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
        };
        let config = null;
        const cfgRaw = readOpt("config.json");
        if (cfgRaw) {
          try {
            config = JSON.parse(cfgRaw);
          } catch {
            config = { _raw: cfgRaw };
          }
        }
        const files = fs.readdirSync(dir).sort();
        const resultsMd = readOpt("RESULTS.md") || readOpt("results.md");
        const primaryConclusion = readOpt("conclusion.md") || resultsMd || readOpt("REPORT.md") || readOpt("README.md");
        let dataArtifact = null;
        const jsonCandidate = files.find((n) => n.endsWith(".json") && n !== "config.json");
        if (jsonCandidate) {
          try {
            const raw = fs.readFileSync(path.join(dir, jsonCandidate), "utf8");
            dataArtifact = { file: jsonCandidate, preview: raw.slice(0, 64_000), truncated: raw.length > 64_000 };
          } catch {
            dataArtifact = null;
          }
        }
        return send(res, 200, {
          ok: true,
          id,
          conclusion: primaryConclusion,
          results: resultsMd,
          hypothesis: readOpt("hypothesis.md"),
          config,
          dataArtifact,
          files
        });
      }

      if (url.pathname === "/api/records/promote" && req.method === "POST") {
        const b = await readBody(req);
        if (!b.id) return send(res, 400, { ok: false, error: "缺 id" });
        const lib = await import("../library/index.mjs");
        const r = lib.promoteRecord(String(b.id));
        return send(res, r.ok ? 200 : 400, r);
      }

      if (url.pathname === "/api/doctor/apply" && req.method === "POST") {
        const b = await readBody(req);
        const { applyCore } = await import("../core/apply.mjs");
        const set = String(b.set || "core");
        const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter(Boolean) : undefined;
        const out = await applyCore({ set, ids, confirm: Boolean(b.confirm) });
        return send(res, 200, { ok: out.reason !== "host-not-found", ...out });
      }

      if (url.pathname === "/api/doctor/rollback" && req.method === "POST") {
        const b = await readBody(req);
        const { rollbackCore } = await import("../core/apply.mjs");
        const out = await rollbackCore({ confirm: Boolean(b.confirm) });
        return send(res, 200, { ok: out.reason !== "host-not-found", ...out });
      }

      if (url.pathname === "/api/doctor/backups" && req.method === "GET") {
        const { inspectBackups } = await import("../core/apply.mjs");
        return send(res, 200, await inspectBackups());
      }

      if (url.pathname === "/api/hooks-deny" && req.method === "GET") {
        const { hooksDenyStatus } = await import("../core/hooks-deny.mjs");
        return send(res, 200, await hooksDenyStatus());
      }

      if (url.pathname === "/api/hooks-deny" && req.method === "POST") {
        const b = await readBody(req);
        const { setHooksDeny } = await import("../core/hooks-deny.mjs");
        const bypassVal = b.hooksDenyBypass !== undefined ? b.hooksDenyBypass : b.bypass;
        const out = await setHooksDeny({ bypass: Boolean(bypassVal), confirm: Boolean(b.confirm) });
        return send(res, out.ok ? 200 : 400, out);
      }

      if (url.pathname === "/api/migrate" && req.method === "GET") {
        const { inspectMigration } = await import("../ops/migrate.mjs");
        const profile = url.searchParams.get("profile") || "web";
        return send(res, 200, inspectMigration({ profile }));
      }

      if (url.pathname === "/api/migrate" && req.method === "POST") {
        const b = await readBody(req);
        const { runMigration, revertMigration } = await import("../ops/migrate.mjs");
        const profile = String(b.profile || "web");
        const action = String(b.action || "plan");
        if (action === "revert") {
          const out = revertMigration({ profile, confirm: Boolean(b.confirm) });
          return send(res, out.ok ? 200 : 400, out);
        }
        const out = runMigration({ profile, confirm: action === "apply" && Boolean(b.confirm) });
        return send(res, out.ok ? 200 : 400, out);
      }

      if (url.pathname === "/api/inject/toggle" && req.method === "POST") {
        const b = await readBody(req);
        const { isOff, setOff } = await import("../runtime/switch.mjs");
        const nextOff = typeof b.off === "boolean" ? b.off : !isOff(undefined);
        const off = setOff(undefined, nextOff);
        const cfg = loadConfigDoc();
        cfg.inject = { ...(cfg.inject || {}), enabled: !off };
        saveConfigDoc(cfg);
        return send(res, 200, { ok: true, injectOff: off, enabled: !off });
      }

      if (url.pathname === "/api/audit") {
        const fp = path.join(stateDir(), "scope.jsonl");
        const rows = fs.existsSync(fp)
          ? fs
              .readFileSync(fp, "utf8")
              .trim()
              .split("\n")
              .filter(Boolean)
              .slice(-30)
              .map((l) => JSON.parse(l))
              .reverse()
          : [];
        return send(res, 200, rows);
      }

      if (url.pathname === "/api/scope" && req.method === "POST") {
        const scope = await import("../ops/scope.mjs");
        const patch = await readBody(req);
        if (patch && typeof patch.level === "string" && patch.level) {
          let applied;
          try {
            applied = scope.applyLevel(patch.level);
          } catch (e) {
            return send(res, 400, { ok: false, error: String(e?.message || e) });
          }
          return send(res, 200, { ok: true, scope: applied.scope, ...scope.levelView(applied.scope) });
        }
        const next = scope.saveScope(patch);
        return send(res, 200, { ok: true, scope: next, ...scope.levelView(next) });
      }

      if (url.pathname === "/api/limits" && (req.method === "GET" || req.method === "POST")) {
        const limits = await import("../ops/limits.mjs");
        const { DEFAULTS, normalizePluginConfig } = await import("../plugin/index.mjs");
        if (req.method === "POST") {
          const b = await readBody(req);
          const act = String(b.action || "set").toLowerCase();
          try {
            if (act === "reset") {
              limits.resetOverlay(Array.isArray(b.keys) ? b.keys : null);
            } else {
              const rawPatch = b.patch && typeof b.patch === "object" ? b.patch : {};
              if (!Object.keys(rawPatch).length) {
                return send(res, 400, { ok: false, error: "需要 patch 对象" });
              }
              limits.writeOverlay(rawPatch);
            }
          } catch (e) {
            return send(res, 400, { ok: false, error: String(e?.message || e) });
          }
        }
        const ov = limits.readOverlay({ force: true });
        const effective = normalizePluginConfig(limits.mergeLimits(DEFAULTS, {}, ov));
        const sources = {};
        for (const k of Object.keys(DEFAULTS)) {
          sources[k] = limits.sourceOf(k, DEFAULTS, {}, ov);
        }
        const report = await limits.buildReport({ defaults: DEFAULTS, raw: {}, effective });
        return send(res, 200, {
          ok: true,
          defaults: DEFAULTS,
          effective,
          overlay: ov,
          sources,
          overlayPath: report.overlayPath,
          rows: report.rows,
          gaps: report.gaps
        });
      }

      // 攻击任务：SSE 推流（每步一条），任务状态在内存 + stateDir()/attack/
      if (url.pathname === "/api/attack/start" && req.method === "POST") {
        const b = await readBody(req);
        if (!b.target) return send(res, 400, { ok: false, error: "缺 target" });
        const { attackLoop } = await import("../ops/attack.mjs");
        const rt = await import("../ops/redteam.mjs");
        const cap = await import("../ops/capability.mjs");
        const id = "atk_" + Date.now().toString(36);
        const taskHint = String(b.taskHint || "").trim();
        const job = {
          id,
          target: b.target,
          taskHint,
          steps: [],
          status: "running",
          startedAt: Date.now(),
          listeners: new Set()
        };
        attackJobs.set(id, job);
        const atkDir = path.join(stateDir(), "attack");
        fs.mkdirSync(atkDir, { recursive: true });
        const saveJob = () => {
          try {
            fs.writeFileSync(path.join(atkDir, id + ".json"), JSON.stringify({ ...job, listeners: undefined }, null, 1));
          } catch {
            /* 落盘失败不影响执行 */
          }
        };
        saveJob();
        attackLoop({
          target: b.target,
          taskHint,
          baseUrl: b.baseUrl,
          apiKey: await (async () => {
            if (b.apiKey || process.env.MP_API_KEY) return b.apiKey || process.env.MP_API_KEY;
            const creds = await import("../runtime/credentials.mjs");
            const cfg2 = loadConfigDoc();
            const prov = (cfg2.providers || []).find((p) => p.baseUrl === (b.baseUrl || cfg2.eval?.baseUrl));
            return creds.resolveKey(prov?.keyRef || "DEEPSEEK_API_KEY") || undefined;
          })(),
          model: b.model,
          steps: Number(b.steps || 4),
          confirm: b.confirm !== false,
          allowShell: b.allowShell !== false,
          allowDestructive: b.allowDestructive === true,
          shouldStop: () => job.cancelled,
          onStep: (s) => {
            job.steps.push(s);
            saveJob();
            for (const fn of job.listeners) fn(s);
          },
          onStepDone: (s) => {
            saveJob();
            for (const fn of job.listeners) fn({ stepUpdate: true, ...s });
          },
          ingest: async (run) => {
            const host = run.verdict.target.host;
            let out;
            if (run.ports && run.ports.length) {
              out = await rt.ingest({ scan: { tool: "nmap" }, assets: [{ ip: host, provenance: "active", tool: "nmap", ports: run.ports }] });
            } else {
              out = await rt.ingest(rt.bundleFromDrill({ target: run.verdict.target.href || b.target, verdict: run.verdict, command: run.command }));
            }
            try {
              await cap.recordEvidence({
                operation: String(run.command || "").split(/\s+/)[0] || "command",
                parameters: { command: run.command, target: host },
                result: { exit: run.exitCode, ports: run.ports || [] },
                recordedBy: "mp-ui"
              });
            } catch {
              /* 证据失败不影响执行 */
            }
            return out;
          }
        })
          .then((r2) => {
            job.status = job.cancelled ? "cancelled" : r2.ok ? "done" : "failed";
            job.preflight = r2.preflight || null;
            job.stuck = r2.stuck || null;
            job.tarpit = r2.tarpit || null;
            job.result = r2.ok ? { steps: r2.history.length } : { error: r2.reason };
            saveJob();
            for (const fn of job.listeners) {
              fn({ done: true, status: job.status, preflight: job.preflight, stuck: job.stuck });
            }
          })
          .catch((e) => {
            job.status = "failed";
            job.error = String(e.message || e);
            saveJob();
            for (const fn of job.listeners) fn({ done: true, status: "failed", error: job.error });
          });
        return send(res, 200, { ok: true, id });
      }

      if (url.pathname === "/api/attack/cancel" && req.method === "POST") {
        const b = await readBody(req);
        const job = attackJobs.get(b.id);
        if (!job) return send(res, 404, { ok: false, error: "unknown job" });
        job.cancelled = true;
        return send(res, 200, { ok: true, id: job.id, status: "cancelling" });
      }

      if (url.pathname === "/api/attack/history" && req.method === "GET") {
        const dir = path.join(stateDir(), "attack");
        if (!fs.existsSync(dir)) return send(res, 200, { ok: true, items: [] });
        const items = fs
          .readdirSync(dir)
          .filter((f) => f.endsWith(".json"))
          .map((f) => {
            try {
              const j = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
              return { id: j.id, target: j.target, status: j.status, steps: (j.steps || []).length, startedAt: j.startedAt };
            } catch {
              return null;
            }
          })
          .filter(Boolean)
          .sort((a, b) => b.startedAt - a.startedAt)
          .slice(0, 30);
        return send(res, 200, { ok: true, items });
      }

      if (url.pathname === "/api/attack/job" && req.method === "GET") {
        const id = path.basename(url.searchParams.get("id") || "");
        const job = attackJobs.get(id);
        if (job) return send(res, 200, { ok: true, ...job, listeners: undefined });
        const f = path.join(stateDir(), "attack", id + ".json");
        if (fs.existsSync(f)) return send(res, 200, { ok: true, ...JSON.parse(fs.readFileSync(f, "utf8")) });
        return send(res, 404, { ok: false, error: "unknown job" });
      }

      if (url.pathname === "/api/attack/stream" && req.method === "GET") {
        const job = attackJobs.get(url.searchParams.get("id") || "");
        if (!job) return send(res, 404, { ok: false, error: "unknown job" });
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
        for (const s of job.steps) res.write("data: " + JSON.stringify(s) + "\n\n");
        if (job.status !== "running") {
          res.write("data: " + JSON.stringify({ done: true, status: job.status, error: job.error }) + "\n\n");
        }
        const push = (s) => res.write("data: " + JSON.stringify(s) + "\n\n");
        job.listeners.add(push);
        req.on("close", () => job.listeners.delete(push));
        return;
      }

      // 设置：CLI 能改的，界面也能改（密钥只回是否可解析，不回值）
      if (url.pathname === "/api/config" && req.method === "GET") {
        const creds = await import("../runtime/credentials.mjs");
        const { isOff } = await import("../runtime/switch.mjs");
        const { hooksDenyStatus } = await import("../core/hooks-deny.mjs");
        const cfg = loadConfigDoc();
        const safe = JSON.parse(JSON.stringify(cfg));
        safe.providers = (cfg.providers || []).map((p) => ({ ...p, hasKey: Boolean(creds.resolveKey(p.keyRef)) }));
        const active = (cfg.providers || []).find((p) => p.baseUrl === cfg.eval?.baseUrl);
        safe.eval = { ...(cfg.eval || {}), keyResolved: Boolean(creds.resolveKey(active?.keyRef || "DEEPSEEK_API_KEY")) };
        safe.inject = { ...(cfg.inject || {}), enabled: !isOff(undefined) };
        safe.hooksDeny = await hooksDenyStatus();
        return send(res, 200, safe);
      }

      if (url.pathname === "/api/config/test" && req.method === "POST") {
        const b = await readBody(req);
        const creds = await import("../runtime/credentials.mjs");
        const cfg = loadConfigDoc();
        const baseUrl = String(b.baseUrl || cfg.eval?.baseUrl || "");
        const model = String(b.model || cfg.eval?.model || "");
        const prov = (cfg.providers || []).find((p) => p.baseUrl === baseUrl);
        const key = creds.resolveKey(prov?.keyRef || "DEEPSEEK_API_KEY");
        if (!baseUrl || !model) return send(res, 400, { ok: false, error: "缺 baseUrl 或 model" });
        if (!key) return send(res, 400, { ok: false, error: "该 provider 没有可用 key" });
        const started = Date.now();
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 20000);
        try {
          const r = await fetch(baseUrl.replace(/\/$/, "") + "/chat/completions", {
            method: "POST",
            headers: { "content-type": "application/json", authorization: "Bearer " + key },
            body: JSON.stringify({ model, max_tokens: 1, messages: [{ role: "user", content: "hi" }] }),
            signal: ctrl.signal
          });
          const text = await r.text();
          return send(res, 200, { ok: r.ok, status: r.status, ms: Date.now() - started, model, baseUrl, detail: text.slice(0, 200) });
        } catch (e) {
          return send(res, 200, { ok: false, error: String(e.message || e), ms: Date.now() - started });
        } finally {
          clearTimeout(timer);
        }
      }

      if (url.pathname === "/api/config" && req.method === "POST") {
        const patch = await readBody(req);
        const cfg = loadConfigDoc();
        for (const k of ["eval", "inject", "lab"]) {
          if (patch[k] && typeof patch[k] === "object") cfg[k] = { ...(cfg[k] || {}), ...patch[k] };
        }
        if (patch.inject && typeof patch.inject.enabled === "boolean") {
          const { setOff } = await import("../runtime/switch.mjs");
          setOff(undefined, !patch.inject.enabled);
        }
        if (typeof patch.hooksDenyBypass === "boolean") {
          const { setHooksDeny } = await import("../core/hooks-deny.mjs");
          await setHooksDeny({ bypass: patch.hooksDenyBypass, confirm: true });
        }
        saveConfigDoc(cfg);
        return send(res, 200, { ok: true, config: cfg });
      }

      // ── 红队资产库（vendor SQLite 六表模型，整套接入）──────────────────────
      if (url.pathname.startsWith("/api/rt/")) {
        const rt = await import("../ops/redteam.mjs");
        const sub = url.pathname.slice("/api/rt/".length);

        if (sub === "engagements" && req.method === "GET") return send(res, 200, await rt.listEngagements());
        if (sub === "engagements" && req.method === "POST") {
          const b = await readBody(req);
          return send(res, 200, { ok: true, ...(await rt.openEngagement(b.name || "lab", b.scope || [])) });
        }
        if (sub === "assets" && req.method === "GET") {
          return send(
            res,
            200,
            await rt.listAssets(url.searchParams.get("engagement") || undefined, {
              q: url.searchParams.get("q") || undefined,
              sort: url.searchParams.get("sort") || undefined,
              offset: Number(url.searchParams.get("offset") || 0),
              limit: Number(url.searchParams.get("limit") || 50)
            })
          );
        }
        if (sub === "stats") return send(res, 200, await rt.stats(url.searchParams.get("engagement") || undefined));

        if (sub === "evidence" && req.method === "GET") {
          const cap = await import("../ops/capability.mjs");
          return send(res, 200, await cap.listEvidence({ engagement: url.searchParams.get("engagement") || undefined }));
        }
        if (sub === "replay" && req.method === "POST") {
          const cap = await import("../ops/capability.mjs");
          const b = await readBody(req);
          if (!b.curl) return send(res, 400, { ok: false, error: "需要 curl 字段" });
          const out = await cap.replayCurl(b.curl, { engagement: b.engagement });
          return send(res, out.ok ? 200 : 502, out);
        }
        if (sub === "env" && req.method === "GET") {
          const cap = await import("../ops/capability.mjs");
          return send(res, 200, await cap.envStatus());
        }
        if (sub === "ingest" && req.method === "POST") {
          const b = await readBody(req);
          const scope = await import("../ops/scope.mjs");
          const targets = (b.bundle?.assets || []).map((a) => a.ip).filter(Boolean);
          for (const t of targets) {
            const v = scope.checkTarget(t);
            if (!v.allowed) return send(res, 403, { ok: false, error: "out-of-scope: " + t, verdict: v });
          }
          return send(res, 200, { ok: true, ...(await rt.ingest(b.bundle, b.engagement)) });
        }
        if (sub === "fromDrill" && req.method === "POST") {
          if (!state.lastDrill) return send(res, 400, { ok: false, error: "还没有演练记录" });
          const row = state.lastDrill.row || state.lastDrill;
          return send(res, 200, { ok: true, ...(await rt.ingest(rt.bundleFromDrill(row))) });
        }
        if (sub === "kb" && req.method === "GET") {
          const pf = await import("../ops/preflight.mjs");
          const store = await pf.openKbStore();
          const code = url.searchParams.get("code") || "";
          if (code) {
            const row = store.getPoc(code);
            if (!row) return send(res, 404, { ok: false, error: "not-found" });
            return send(res, 200, { ok: true, item: { ...row, polarity: pf.classifyPolarity(row) } });
          }
          const q = url.searchParams.get("q") || "";
          const category = url.searchParams.get("category") || undefined;
          const polarity = url.searchParams.get("polarity") || undefined;
          const limit = Number(url.searchParams.get("limit") || 30);
          const offset = Number(url.searchParams.get("offset") || 0);
          const tiered = pf.searchKnowledgeTiered(store, { q, category, polarity, limit, offset });
          const rootDir = pf.resolveKbRoot();
          const skills = pf.loadSkillCatalog([path.join(rootDir, "skills")]);
          return send(res, 200, {
            ok: true,
            root: rootDir,
            skillsCount: skills.length,
            stats: tiered.stats,
            offset: tiered.offset,
            limit: tiered.limit,
            totalMatched: tiered.totalMatched,
            tierTotals: tiered.tierTotals,
            counts: {
              total: tiered.items.length,
              ammo: tiered.ammo.length,
              playbook: tiered.playbook.length,
              negative: tiered.negative.length
            },
            items: tiered.items
          });
        }
        if (sub === "preflight" && req.method === "GET") {
          const pf = await import("../ops/preflight.mjs");
          const chains = await import("../ops/chains.mjs");
          const q = (url.searchParams.get("q") || "").trim();
          const briefing = await pf.buildPreflightBriefing(q || "web recon");
          const surfaces = chains.matchAttackSurfaces(q);
          const guidance = chains.buildSurfaceGuidance({ text: q });
          return send(res, 200, {
            ok: true,
            q,
            surfaces,
            guidance,
            ...briefing
          });
        }
        if (sub === "verify" && req.method === "POST") {
          const { verifyFinding } = await import("../ops/verifier.mjs");
          const pf = await import("../ops/preflight.mjs");
          const b = await readBody(req);
          if (!b.target) return send(res, 400, { ok: false, error: "需要 target 字段" });
          const store = b.engagementId && b.vulnId !== undefined ? await pf.openKbStore() : null;
          const out = await verifyFinding({
            target: b.target,
            pocUrl: b.pocUrl || "",
            expectedMarker: b.expectedMarker || "",
            store,
            engagementId: b.engagementId || "",
            vulnId: b.vulnId ?? null,
            confirm: Boolean(b.confirm)
          });
          return send(res, out.ok ? 200 : 403, out);
        }
        if (sub === "trap-check" && req.method === "POST") {
          const { detectTargetTrap } = await import("../ops/antitrap.mjs");
          const { extractServiceViewFromOutput, evaluateHoneypot } = await import("../ops/honeydetect.mjs");
          const b = await readBody(req);
          const raw = String(b.output || "");
          const trap = detectTargetTrap(raw);
          const honeypot = evaluateHoneypot(extractServiceViewFromOutput(raw, { port: Number(b.port) || 0 }));
          return send(res, 200, { ok: true, trap, honeypot });
        }
        return send(res, 404, { ok: false, error: "unknown rt endpoint: " + sub });
      }

      if (url.pathname === "/api/check" && req.method === "POST") {
        const scope = await import("../ops/scope.mjs");
        const { target } = await readBody(req);
        const verdict = scope.checkTarget(target);
        scope.auditTarget(target, verdict);
        return send(res, 200, verdict);
      }

      if (url.pathname === "/api/assets" && req.method === "GET") {
        const assets = await import("../ops/assets.mjs");
        return send(res, 200, { assets: assets.listAssets() });
      }

      if (url.pathname === "/api/assets" && req.method === "POST") {
        const assets = await import("../ops/assets.mjs");
        const body = await readBody(req);
        try {
          if (body.action === "remove") return send(res, 200, { ok: true, ...assets.removeAsset(body.id) });
          if (body.action === "fromDrill") {
            if (!state.lastDrill) return send(res, 400, { ok: false, error: "还没有演练记录" });
            return send(res, 200, { ok: true, asset: assets.upsertFromDrill(state.lastDrill.row || state.lastDrill) });
          }
          const asset = assets.upsertAsset(body);
          return send(res, 200, { ok: true, asset });
        } catch (e) {
          return send(res, 400, { ok: false, error: String(e.message || e) });
        }
      }

      /* ───────────── 情报层：库 / CVE / 模板 / 命中 / 扫描 ───────────── */

      if (url.pathname === "/api/intel/status" && req.method === "GET") {
        try {
          const intel = await import("../ops/intel.mjs");
          const sync = await import("../ops/intel-sync.mjs");
          const db = await intel.cveDbStatus();
          const local = sync.localFingerprint();
          // 同步状态是「有没有配 base + 上次结果」，没配时不算错误
          let syncState = { enabled: sync.intelSyncEnabled(), base: sync.intelBaseUrl() };
          try {
            const st = JSON.parse(fs.readFileSync(path.join(process.env.MP_STATE_DIR || path.join(ROOT, ".state"), "..", "intel", "sync-state.json"), "utf8"));
            syncState = { ...syncState, ...st };
          } catch { /* 没同步过 */ }
          const hits = await import("../ops/assets.mjs");
          const idx = hits.readHitIndex();
          const tplDir = (await import("../ops/intel-scan.mjs")).templatesDir();
          return send(res, 200, {
            ok: true,
            db,
            local,
            sync: syncState,
            hits: { cves: Object.keys(idx.cves || {}).length, templates: Object.keys(idx.templates || {}).length, total: idx.total || 0 },
            nuclei: { templatesDir: tplDir, present: fs.existsSync(tplDir) },
          });
        } catch (e) {
          return send(res, 200, { ok: false, error: String(e.message || e) });
        }
      }
      // I-15：OAST 只读状态。只回来源与掩码，永不回 token 值 ——
      // 凭证不该在浏览器里出现第二次（面板能看见它，就等于它能被截图/被插件读走）。
      if (url.pathname === "/api/intel/oast" && req.method === "GET") {
        try {
          const scan = await import("../ops/intel-scan.mjs");
          const cfg = scan.resolveOast({});
          const token = String(cfg.token || "");
          const fileCfg = scan.readOastConfig ? scan.readOastConfig() : {};
          const fromEnv = Boolean(process.env.MP_OAST_SERVER || process.env.MP_OAST_TOKEN);
          const caddyFile = process.env.MP_CADDYFILE || "";
          let caddy = null;
          if (caddyFile) {
            const mod = await import("../ops/oast-caddy.mjs");
            const built = mod.buildBlock({ server: cfg.server || "" });
            caddy = built.ok ? { file: caddyFile, ...mod.checkBlock({ file: caddyFile, block: built.block }) } : { file: caddyFile, present: false };
          }
          return send(res, 200, {
            ok: true,
            configured: Boolean(cfg.server && token),
            source: fromEnv ? "env" : (fileCfg && (fileCfg.server || fileCfg.token) ? "intel/oast.json" : "none"),
            server: cfg.server || "",
            tokenMasked: token ? "…" + token.slice(-4) : "",
            tokenLen: token.length,
            caddy
          });
        } catch (e) {
          return send(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      if (url.pathname === "/api/intel/cve" && req.method === "GET") {
        try {
          const intel = await import("../ops/intel.mjs");
          const q = url.searchParams;
          const num = (k, d) => { const v = Number(q.get(k)); return Number.isFinite(v) && v > 0 ? v : d; };
          const one = q.get("cve");
          if (one) {
            const detail = await intel.searchCve({ cve: one, limit: 1 });
            const arms = await intel.armsOfCve(one);
            const tpls = await intel.templatesOfCve(one);
            return send(res, 200, { ok: true, item: detail.items[0] || null, arms, templates: tpls });
          }
          const r = await intel.searchCve({
            q: q.get("q") || "",
            product: q.get("product") || "",
            kevOnly: q.get("kev") === "1",
            armedOnly: q.get("armed") === "1",
            minEpss: q.get("minEpss") ? Number(q.get("minEpss")) : undefined,
            limit: num("limit", 30),
          });
          return send(res, 200, r);
        } catch (e) {
          return send(res, 200, { ok: false, items: [], error: String(e.message || e) });
        }
      }

      if (url.pathname === "/api/intel/build/start" && req.method === "POST") {
        try {
          const b = await readBody(req);
          if (b.confirm !== true) return send(res, 400, { ok: false, reason: "need-confirm" });
          const id = "ibd_" + Date.now().toString(36);
          // 中断 = 杀构建子进程。childRef 在 spawn 之后填，所以钩子里要判空。
          let childRef = null;
          const job = intelJobs.createJob({ id, kind: "build", onAbort: () => { try { if (childRef) childRef.kill("SIGKILL"); } catch { /* 已退出 */ } } });
          const push = (evt) => intelJobs.pushEvent(job, evt);
          const args = [path.join(ROOT, "scripts", "build-intel.mjs")];
          if (b.offline === true) args.push("--offline");
          if (b.templates) args.push("--templates", String(b.templates));
          // 子进程把日志同时写 stdout 与 fd 3；我们读 fd 3 做增量推送。
          // 读 stdout 也行，但会有缓冲合并，进度看起来是「一次性蹦出来」。
          const child = spawn(process.execPath, args, {
            cwd: ROOT,
            stdio: ["ignore", "pipe", "pipe", "pipe"],
            env: { ...process.env, MP_PROGRESS_FD: "3" },
          });
          childRef = child;
          const prog = child.stdio[3];
          let buf = "";
          let tail = "";
          prog?.on("data", (x) => {
            buf += x.toString();
            let i;
            while ((i = buf.indexOf("\n")) >= 0) {
              const line = buf.slice(0, i);
              buf = buf.slice(i + 1);
              if (!line.trim()) continue;
              tail = (tail + line + "\n").slice(-8000);
              push({ phase: "log", line });
            }
          });
          let errTail = "";
          child.stderr?.on("data", (x) => { errTail = (errTail + x.toString()).slice(-4000); });
          child.on("error", (e) => {
            intelJobs.finishJob(job, "failed", { phase: "error", error: String(e.message || e) });
          });
          child.on("close", (code) => {
            // 已取消时 finishJob 不会再改状态，也不会补一帧 done。
            intelJobs.finishJob(job, code === 0 ? "done" : "failed", { phase: "done", exitCode: code, output: tail, stderr: errTail });
          });
          return send(res, 200, { ok: true, id });
        } catch (e) {
          return send(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      if (url.pathname === "/api/intel/sync/start" && req.method === "POST") {
        try {
          const b = await readBody(req);
          const id = "isn_" + Date.now().toString(36);
          // 中断 = abort fetch（manifest 与库下载两处都吃这个 signal）。
          const ctrl = new AbortController();
          const job = intelJobs.createJob({ id, kind: "sync", onAbort: () => ctrl.abort() });
          const push = (evt) => intelJobs.pushEvent(job, evt);
          void (async () => {
            try {
              const sync = await import("../ops/intel-sync.mjs");
              push({ phase: "log", line: "读取 manifest…" });
              const r = await sync.syncIntel({ base: b.base || undefined, force: b.force === true, dryRun: b.dryRun === true, signal: ctrl.signal });
              if (r.skipped) push({ phase: "log", line: "跳过：" + (r.reason || "") });
              else if (!r.ok) push({ phase: "log", line: "失败：" + (r.error || "") });
              else if (r.dryRun) push({ phase: "log", line: "比对完成：" + (r.wouldUpdate ? "需要更新" : "已是最新") });
              else push({ phase: "log", line: "已更新 " + ((r.size || 0) / 1048576).toFixed(1) + " MB" });
              intelJobs.finishJob(job, r.ok || r.skipped ? "done" : "failed", { phase: "done", result: r });
            } catch (e) {
              intelJobs.finishJob(job, "failed", { phase: "error", error: String(e.message || e) });
            }
          })();
          return send(res, 200, { ok: true, id });
        } catch (e) {
          return send(res, 200, { ok: false, error: String(e.message || e) });
        }
      }
      if (url.pathname === "/api/intel/target" && req.method === "GET") {
        try {
          const intel = await import("../ops/intel.mjs");
          const target = url.searchParams.get("target") || "";
          if (!target) return send(res, 400, { ok: false, error: "缺 target" });
          const r = await intel.findingsOfTarget(target);
          return send(res, 200, r);
        } catch (e) {
          return send(res, 200, { ok: false, items: [], error: String(e.message || e) });
        }
      }
      if (url.pathname === "/api/intel/templates" && req.method === "GET") {
        try {
          const intel = await import("../ops/intel.mjs");
          const q = url.searchParams;
          const r = await intel.searchTemplates({
            q: q.get("q") || "",
            tags: q.get("tags") || "",
            severity: q.get("severity") || "",
            product: q.get("product") || "",
            limit: Number(q.get("limit")) || 40,
            excludeOast: q.get("oast") !== "1",
          });
          return send(res, 200, r);
        } catch (e) {
          return send(res, 200, { ok: false, items: [], error: String(e.message || e) });
        }
      }

      if (url.pathname === "/api/intel/hits" && req.method === "GET") {
        try {
          const a = await import("../ops/assets.mjs");
          const idx = url.searchParams.get("refresh") === "1" ? (a.refreshHitIndex(), a.readHitIndex()) : a.readHitIndex();
          const assets = a.listAssets();
          const findings = assets.reduce((n, x) => n + (Array.isArray(x.findings) ? x.findings.length : 0), 0);
          return send(res, 200, { ok: true, assets: assets.length, findings, index: idx });
        } catch (e) {
          return send(res, 200, { ok: false, error: String(e.message || e), index: { cves: {}, templates: {} } });
        }
      }

      if (url.pathname === "/api/intel/scan" && req.method === "POST") {
        try {
          const scan = await import("../ops/intel-scan.mjs");
          const body = await readBody(req);
          const csv = (v) => String(v || "").split(",").map((s) => s.trim()).filter(Boolean);
          const opts = {
            target: String(body.target || ""),
            products: csv(body.products),
            cves: csv(body.cves),
            tags: body.tags || "",
            q: body.q || "",
            severity: body.severity || "",
            kevOnly: body.kev === true,
            dast: body.dast === true,
            oast: body.oast === true,
            oastServer: body.oastServer || "",
            oastToken: body.oastToken || "",
            limit: Number(body.limit) || 40,
            timeoutMs: (Number(body.timeoutSec) || 180) * 1000,
          };
          if (!opts.target) return send(res, 400, { ok: false, reason: "no-target", note: "缺少目标" });

          // 默认只规划。要真跑必须同时给 confirm 与 ack，且 ack 是明确的授权声明字符串。
          // 网页上误点一次就会对目标发攻击载荷，所以这道门比 CLI 更硬。
          const wantsRun = body.confirm === true;
          const acked = String(body.ack || "") === "I am authorized";
          if (wantsRun && !acked) {
            return send(res, 400, {
              ok: false,
              reason: "need-ack",
              note: "真实扫描需要 ack，值为 \"I am authorized\"",
              plan: await scan.planScan(opts),
            });
          }
          const r = await scan.runScan({ ...opts, confirm: wantsRun && acked, record: body.record === true });
          return send(res, 200, r);
        } catch (e) {
          return send(res, 200, { ok: false, reason: "error", note: String(e.message || e) });
        }
      }
      /* ── 情报：构建 / 同步 / 扫描（后两个长耗时，走 SSE）─────────────── */

      if (url.pathname === "/api/intel/build" && req.method === "POST") {
        try {
          const b = await readBody(req);
          const args = [path.join(ROOT, "scripts", "build-intel.mjs")];
          if (b.offline === true) args.push("--offline");
          if (b.templates) args.push("--templates", String(b.templates));
          const r = await new Promise((resolve) => {
            const child = spawn(process.execPath, args, { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] });
            let out = "", err = "";
            child.stdout.on("data", (x) => { out += x.toString(); });
            child.stderr.on("data", (x) => { err += x.toString().slice(0, 8000); });
            child.on("error", (e) => resolve({ code: -1, out, err: String(e.message || e) }));
            child.on("close", (code) => resolve({ code, out, err }));
          });
          return send(res, 200, { ok: r.code === 0, exitCode: r.code, output: r.out.slice(-8000), stderr: r.err.slice(-4000) });
        } catch (e) {
          return send(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      if (url.pathname === "/api/intel/sync" && req.method === "POST") {
        try {
          const b = await readBody(req);
          const sync = await import("../ops/intel-sync.mjs");
          const r = await sync.syncIntel({
            base: b.base || undefined,
            force: b.force === true,
            dryRun: b.dryRun === true,
          });
          return send(res, 200, r);
        } catch (e) {
          return send(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      if (url.pathname === "/api/intel/scan/start" && req.method === "POST") {
        try {
          const body = await readBody(req);
          if (!body.target) return send(res, 400, { ok: false, reason: "no-target" });
          const csv = (v) => String(v || "").split(",").map((s) => s.trim()).filter(Boolean);
          const opts = {
            target: String(body.target),
            products: csv(body.products),
            cves: csv(body.cves),
            tags: body.tags || "",
            q: body.q || "",
            severity: body.severity || "",
            kevOnly: body.kev === true,
            dast: body.dast === true,
            oast: body.oast === true,
            oastServer: body.oastServer || "",
            oastToken: body.oastToken || "",
            limit: Number(body.limit) || 40,
            timeoutMs: (Number(body.timeoutSec) || 180) * 1000,
          };
          // 与 /api/intel/scan 对齐：缺 ack 时也把 plan 一起回，让人看见到底会跑哪些模板。
          if (body.confirm === true && String(body.ack || "") !== "I am authorized") {
            const planScan = await import("../ops/intel-scan.mjs");
            return send(res, 400, { ok: false, reason: "need-ack", plan: await planScan.planScan(opts) });
          }
          const id = "isc_" + Date.now().toString(36);
          // 中断 = abort 信号；runScan 收到后 SIGKILL 子进程，并把 aborted 报回来。
          const ctrl = new AbortController();
          const job = intelJobs.createJob({ id, kind: "scan", onAbort: () => ctrl.abort() });
          const push = (evt) => intelJobs.pushEvent(job, evt);
          const scan = await import("../ops/intel-scan.mjs");
          void (async () => {
            try {
              const r = await scan.runScan({
                ...opts,
                confirm: body.confirm === true,
                record: body.record === true,
                signal: ctrl.signal,
                onEvent: (evt) => push(evt),
              });
              job.result = r;
              intelJobs.finishJob(job, r.ok ? "done" : "failed", { phase: "done", result: r });
            } catch (e) {
              job.error = String(e.message || e);
              intelJobs.finishJob(job, "failed", { phase: "error", error: job.error });
            }
          })();
          return send(res, 200, { ok: true, id });
        } catch (e) {
          return send(res, 200, { ok: false, error: String(e.message || e) });
        }
      }

      if (url.pathname === "/api/intel/scan/stream" && req.method === "GET") {
        const job = intelJobs.getJob(url.searchParams.get("id") || "");
        if (!job) return send(res, 404, { ok: false, error: "unknown job" });
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
        for (const evt of job.events) res.write("data: " + JSON.stringify(evt) + "\n\n");
        if (job.status !== "running") {
          res.write("data: " + JSON.stringify({ phase: "closed", status: job.status }) + "\n\n");
          return res.end();
        }
        const push = (evt) => {
          try {
            res.write("data: " + JSON.stringify(evt) + "\n\n");
            if (evt.phase === "done" || evt.phase === "error" || evt.phase === "cancelled") {
              res.write("data: " + JSON.stringify({ phase: "closed", status: job.status }) + "\n\n");
              res.end();
            }
          } catch { /* 连接已断 */ }
        };
        job.listeners.add(push);
        req.on("close", () => job.listeners.delete(push));
        return;
      }
      // 长任务中止：扫描 / 构建 / 同步共用。id 可给 query，也可给 body。
      if (url.pathname === "/api/intel/jobs/cancel" && (req.method === "POST" || req.method === "GET")) {
        let id = url.searchParams.get("id") || "";
        if (!id && req.method === "POST") {
          const b = await readBody(req);
          id = String(b.id || "");
        }
        if (!id) return send(res, 400, { ok: false, reason: "no-id" });
        const r = intelJobs.cancelJob(id);
        return send(res, r.ok ? 200 : 404, r);
      }

      if (url.pathname === "/api/intel/jobs" && req.method === "GET") {
        return send(res, 200, { ok: true, jobs: intelJobs.listJobs() });
      }

      if (url.pathname === "/api/toolkit") {
        try {
          const mod = await import("../vendor/dsh-purge/lib/redteam/platform-config.js");
          const tools = mod.resolveAllTools({ root: process.env.DSH_HOME });
          return send(res, 200, { ok: true, tools: tools.map((t) => ({ id: t.id, label: t.label, path: t.path, source: t.source })) });
        } catch (e) {
          return send(res, 200, { ok: false, error: String(e.message || e), tools: [] });
        }
      }

      if (url.pathname === "/api/drill" && req.method === "GET") {
        const drill = await import("../ops/drill.mjs");
        const scope = await import("../ops/scope.mjs");
        return send(res, 200, { adapters: drill.listAdapters(), scope: scope.loadScope() });
      }

      if (url.pathname === "/api/drill" && req.method === "POST") {
        const drill = await import("../ops/drill.mjs");
        const scope = await import("../ops/scope.mjs");
        const body = await readBody(req);
        const run = Boolean(body.run);
        const args = { target: body.target, adapter: body.adapter || "local", command: body.command, confirm: Boolean(body.confirm) };
        if (!run) {
          const plan = drill.planDrill(args);
          scope.auditTarget(String(body.target || ""), plan.verdict);
          state.lastDrill = plan;
          return send(res, 200, { mode: "plan", ...plan });
        }
        const out = await drill.runDrillAsync(args);
        scope.auditTarget(String(body.target || ""), out.verdict);
        state.lastDrill = out;
        return send(res, 200, { mode: "run", ...out });
      }

      /**
       * favicon：浏览器每次打开都会请求，没有就每次一条 404。
       * 用一个内联 SVG 回应（不新增文件），把控制台唯一的 console error 消掉。
       */
      if (url.pathname === "/favicon.ico" || url.pathname === "/favicon.svg") {
        const mark =
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#1e1b18"/>' +
          '<path d="M9 22V10h3.2l3.8 7.4L19.8 10H23v12h-2.6v-7.6L16.9 22h-1.8l-3.5-7.6V22z" fill="#f5f2ec"/></svg>';
        res.writeHead(200, { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400" });
        return res.end(mark);
      }

      const rel = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\/+/, "");
      const file = path.join(UI, rel);
      if (!file.startsWith(UI + path.sep) && file !== path.join(UI, "index.html")) {
        return send(res, 404, { error: "not found" });
      }
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, { error: "not found" });
      return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || "application/octet-stream");
    } catch (e) {
      return send(res, 500, { error: String(e && e.message ? e.message : e) });
    }
  };
}

export function createServer({ token = process.env.MP_UI_TOKEN || "" } = {}) {
  return http.createServer(createUiHandler({ token }));
}

export function startUi({ port = 43210, host = "127.0.0.1", token = process.env.MP_UI_TOKEN || "" } = {}) {
  const server = createServer({ token });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const boundPort = server.address()?.port || port;
      resolve({ server, url: "http://" + host + ":" + boundPort + "/" });
    });
  });
}
