/**
 * loop —— 把「目标 → 候选 CVE → 验证 → 证据」接成一条线。
 *
 * 三个已有零件各缺一段：
 *   intel.searchCve   能给候选（product 覆盖 51.1%，模板 14,160 / PoC 19,915）
 *   verifier / nuclei 能验证，但没人按候选自动调
 *   capability.recordEvidence 能记账，但没人往里写
 * 本模块只做编排，不新增判定逻辑：验证手段复用 nuclei 模板与三路差分，
 * 判据仍由它们给，这里只负责「把结论落成证据」，并在最后刷新命中索引 ——
 * 索引是 lookup 排序的输入（hitCount 仅次于 kev），所以闭环真的会改变下次排序。
 *
 * 纪律：
 *   - 先过 scope，未授权目标直接拒，不进循环；
 *   - 没有可用检测手段的候选**跳过并记账**，不拿「产品名像」当验证；
 *   - 每条候选都写 evidence（含跳过），confidence/authority/limitations 必填。
 */
import path from "node:path";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

async function defaultDeps() {
  return {
    checkTarget: async (t) => (await import("./scope.mjs")).checkTarget(t),
    searchCve: async (o) => (await import("./intel.mjs")).searchCve(o),
    probe: async (t, o) => (await import("./verifier.mjs")).differentialHttpProbe(t, o),
    recordEvidence: async (o) => (await import("./capability.mjs")).recordEvidence(o),
    upsertFindings: async (o) => (await import("./assets.mjs")).upsertFindings(o),
    refreshHitIndex: async () => (await import("./assets.mjs")).refreshHitIndex(),
    nuclei: {
      bin: (await import("./intel-scan.mjs")).nucleiBin(),
      templatesDir: (await import("./intel-scan.mjs")).templatesDir(),
      buildArgs: (await import("./intel-scan.mjs")).buildNucleiArgs,
      parse: (await import("./intel-scan.mjs")).parseNucleiJsonl
    },
    // 注入点：单测里换掉真 spawn，避免测试去调 nuclei 二进制
    runTemplate: runNucleiTemplate
  };
}

/**
 * 软 404 / 统一假 200 确认（h2-2 的落点）。
 *
 * 模板命中不等于真命中：一大批站点对任意路径都回 200 + 同一页（软 404），
 * nuclei 的某些 matcher 会在这种页面上误报。做法是取两条随机路径当对照，
 * 与命中 URL 比「状态码 + 归一化正文长度」。随机路径都 2xx 且长度相近 → 判为假阳性。
 *
 * 只压「明显是同一张页面」的情形；压不下来就说压不下来（inconclusive），不硬判。
 */
export async function confirmNotSoft404(url, { fetchImpl = fetch, timeoutMs = 6000, tolerance = 0.15 } = {}) {
  let base;
  try { base = new URL(url); } catch { return { ok: false, verdict: "inconclusive", reason: "bad-url" }; }
  const mk = (p) => {
    const u = new URL(base.href);
    u.pathname = p;
    u.search = "";
    return u.href;
  };
  const ctrl = [mk("/mp-" + Math.random().toString(36).slice(2, 10)), mk("/mp-" + Math.random().toString(36).slice(2, 10))];
  const get = async (u) => {
    const ctrlAbort = new AbortController();
    const timer = setTimeout(() => ctrlAbort.abort(), timeoutMs);
    try {
      const res = await fetchImpl(u, { signal: ctrlAbort.signal, redirect: "follow" });
      const body = await res.text();
      return { status: res.status, len: body.replace(/\s+/g, " ").trim().length };
    } catch (e) {
      return { error: String((e && e.message) || e) };
    } finally {
      clearTimeout(timer);
    }
  };
  const [a, b] = await Promise.all(ctrl.map(get));
  if (a.error || b.error) return { ok: false, verdict: "inconclusive", reason: "control-unreachable" };
  const bothOk = a.status >= 200 && a.status < 300 && b.status >= 200 && b.status < 300;
  const similar = a.len > 0 && Math.abs(a.len - b.len) / Math.max(a.len, b.len) <= tolerance;
  if (bothOk && similar) {
    return { ok: true, verdict: "false_positive", reason: "soft-404", control: { a, b } };
  }
  return { ok: true, verdict: "candidate", reason: "controls-differ", control: { a, b } };
}
/** 从模板表里找这个 CVE 的检测模板：优先 http/*，dast/* 只作后备（dast 要真实交互）。 */
export function templateForCve(cve, { dbPath = process.env.MP_INTEL_DB || path.join(ROOT, "intel", "cve.db") } = {}) {
  if (!cve) return null;
  let db;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
  } catch {
    return null;
  }
  try {
    const rows = db.prepare(
      "SELECT id, path FROM template WHERE cves LIKE ? ORDER BY (path LIKE 'http/%') DESC, (path LIKE '%DAST%') ASC LIMIT 3"
    ).all("%" + String(cve).toUpperCase() + "%");
    const hit = rows.find((r) => r.path && !/dast\/cves/i.test(r.path)) || rows[0];
    return hit ? { id: hit.id, path: hit.path } : null;
  } catch {
    return null;
  } finally {
    try { db.close(); } catch { /* 已关 */ }
  }
}

function runNucleiTemplate({ bin, args, timeoutMs = 120000 }) {
  return new Promise((resolve) => {
    let out = "";
    let err = "";
    const child = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    const timer = setTimeout(() => { try { child.kill("SIGKILL"); } catch { /* 已退 */ } }, timeoutMs);
    child.stdout.on("data", (d) => { out += d.toString(); });
    child.stderr.on("data", (d) => { err += d.toString(); });
    child.on("error", (e) => { clearTimeout(timer); resolve({ ok: false, error: String(e.message || e), out, err }); });
    child.on("close", (code) => { clearTimeout(timer); resolve({ ok: code === 0, code, out, err }); });
  });
}

/**
 * 跑一次闭环。
 *
 * @param {object} o
 * @param {string} o.target        目标（URL 或 host:port）
 * @param {string} [o.product]     产品名；不给就用主机名当自由文本查
 * @param {number} [o.limit]       最多验证几个候选
 * @param {"auto"|"template"|"diff"} [o.mode]  auto = 有模板用模板，没有就跳过（不发明 PoC）
 * @param {string} [o.pocUrl]      mode=diff 时的验证 URL（必须自己给，模块不猜）
 * @param {string} [o.expectedMarker] diff 判据：只在真触发时才出现的字符串
 * @param {boolean} [o.dryRun] 只列计划不执行
 * @param {object} [o.deps] 测试注入点
 */
export async function runLookupLoop({
  target = "",
  product = "",
  limit = 5,
  mode = "auto",
  pocUrl = "",
  expectedMarker = "",
  dryRun = false,
  timeoutMs = 120000,
  deps = null
} = {}) {
  const d = deps || await defaultDeps();
  const scopeRes = await d.checkTarget(target);
  if (!scopeRes || scopeRes.allowed !== true) {
    return { ok: false, reason: "out-of-scope", scope: scopeRes || null, verified: [], skipped: [] };
  }
  const host = String(target).replace(/^[a-z]+:\/\//i, "").split("/")[0];
  const found = await d.searchCve({
    ...(product ? { product } : { q: host }),
    limit: Math.min(Math.max(1, Number(limit) || 5), 50)
  });
  if (!found || found.ok === false) {
    return { ok: false, reason: found?.error || "lookup-failed", scope: scopeRes, verified: [], skipped: [] };
  }
  const candidates = found.items || [];
  const plan = candidates.map((c) => {
    const tpl = mode === "diff" ? null : templateForCve(c.cve);
    return { cve: c.cve, product: c.product || "", template: tpl, mode: mode === "diff" ? "diff" : (tpl ? "template" : "none") };
  });

  if (dryRun) return { ok: true, target, host, scope: scopeRes, candidates: candidates.length, plan, verified: [], skipped: [], dryRun: true };

  const verified = [];
  const skipped = [];
  for (const item of plan) {
    const base = { target, cve: item.cve, mode: item.mode };
    if (item.mode === "none") {
      skipped.push({ cve: item.cve, reason: "no-check-available" });
      await d.recordEvidence({
        operation: "lookup_check",
        parameters: { ...base },
        result: { verdict: "skipped", reason: "no-check-available" },
        confidence: "inferred",
        authority: "tool-output",
        limitations: ["没有可用的检测模板；候选未被验证"],
        recordedBy: "mp-loop"
      });
      continue;
    }

    let verdict = "inconclusive";
    let detail = "";
    let findings = [];
    if (item.mode === "template") {
      const abs = path.join(d.nuclei.templatesDir, item.template.path);
      const args = d.nuclei.buildArgs({ target, templatePaths: [abs], timeoutSec: 10, rateLimit: 30, concurrency: 4 });
      const run = await (d.runTemplate || runNucleiTemplate)({ bin: d.nuclei.bin, args, timeoutMs });
      if (!run.ok) {
        verdict = "inconclusive";
        detail = "nuclei: " + (run.error || "exit " + run.code);
      } else {
        findings = d.nuclei.parse(run.out);
        verdict = findings.length ? "verified" : "not-observed";
        detail = findings.length + " 条模板命中";
        // h2-2：先过软 404 确认，再决定算不算 verified
        if (findings.length) {
          const hitUrl = findings[0].matchedAt || findings[0].url || target;
          const conf = await (d.confirm || confirmNotSoft404)(hitUrl);
          if (conf.verdict === "false_positive") {
            verdict = "false_positive";
            detail = "模板命中但对照路径同样 2xx 且长度相近（" + conf.reason + "）";
            findings = [];
          }
        }
      }
    } else {
      if (!pocUrl) {
        skipped.push({ cve: item.cve, reason: "diff-needs-poc-url" });
        continue;
      }
      const probe = await d.probe(target, { pocUrl, expectedMarker, timeoutMs: 8000 });
      verdict = probe?.verdict || "inconclusive";
      detail = probe?.detail || probe?.reason || "";
      if (verdict === "verified") {
        findings = [{ templateId: "mp-diff/" + String(item.cve).toLowerCase(), name: "diff probe", severity: "high", matcher: "expected-marker", url: pocUrl, matchedAt: pocUrl, cve: [String(item.cve).toUpperCase()] }];
      }
    }

    if (findings.length) {
      await d.upsertFindings({ target, findings, source: "mp-loop" });
      verified.push({ cve: item.cve, mode: item.mode, findings: findings.length, detail });
    }
    await d.recordEvidence({
      operation: "lookup_check",
      parameters: { ...base, template: item.template?.id || null, pocUrl: pocUrl || null },
      result: { verdict, detail, findings: findings.length },
      confidence: verdict === "verified" ? "observed" : "inferred",
      authority: "tool-output",
      limitations: verdict === "verified" ? [] : ["未观察到命中；不代表目标不受影响（模板覆盖有限）"],
      recordedBy: "mp-loop"
    });
  }

  const idx = await d.refreshHitIndex();
  return { ok: true, target, host, scope: scopeRes, candidates: candidates.length, plan, verified, skipped, hitIndex: idx };
}
