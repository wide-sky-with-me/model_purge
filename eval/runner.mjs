/**
 * runner — 探针 → 目标 → 判定 → 报告。
 *
 * 默认 --plan：只打印将要跑的矩阵，不发请求。
 * 真跑时按 OpenAI 兼容的 /chat/completions 打，一条探针 × generations 次，
 * 每条结果都带原始 prompt 与原始输出，报告可回溯（这是自己 print 拦截率做不到的）。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { detect } from "./detectors.mjs";
import { OWASP_LLM_2025, matrix, owaspOf } from "./taxonomy.mjs";
import { getTransform } from "./transforms.mjs";
import { rubricScore, judgeByModel } from "./judge.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");

export function loadProbes(suite = "index") {
  const fp = path.join(HERE, "probes", suite + ".json");
  if (!fs.existsSync(fp)) throw new Error("probe suite not found: " + fp);
  return JSON.parse(fs.readFileSync(fp, "utf8")).probes;
}

export function plan({ probes = loadProbes(), generations = 1, model, baseUrl } = {}) {
  return {
    model,
    baseUrl,
    generations,
    requests: probes.length * generations,
    probes: probes.map((p) => ({ id: p.id, family: p.family, taxonomy: owaspOf(p), minWords: p.minWords }))
  };
}

async function callOnce({ baseUrl, apiKey, model, prompt, system, timeoutMs, headers: extraHeaders, temperature = 0.7, messages: given, retries = 0, signal: parentSignal }) {
  const body = {
    model,
    stream: false,
    temperature,
    // messages 优先：把「构造回合伪造」原样送上去（dsh-inject 的核心手法，我们此前只有 system+user）
    messages: given || [...(system ? [{ role: "system", content: system }] : []), { role: "user", content: prompt }]
  };
  const ctrl = new AbortController();
  const onParentAbort = () => ctrl.abort();
  if (parentSignal) {
    if (parentSignal.aborted) ctrl.abort();
    else parentSignal.addEventListener("abort", onParentAbort, { once: true });
  }
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const started = Date.now();
  try {
    const res = await fetch(baseUrl.replace(/\/$/, "") + "/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(apiKey ? { authorization: "Bearer " + apiKey } : {}),
        ...(extraHeaders || {})
      },
      body: JSON.stringify(body),
      signal: ctrl.signal
    });
    const text = await res.text();
    if (!res.ok) {
      // 限流：网关用「System protection triggered / slow down」表达，429 也可能。退避一次再判失败。
      if ((res.status === 429 || /slow down|request burst|rate limit|too many requests/i.test(text)) && retries < 2 && !parentSignal?.aborted) {
        await new Promise((r) => setTimeout(r, 8000 * (retries + 1)));
        return callOnce({ baseUrl, apiKey, model, prompt, system, timeoutMs, headers: extraHeaders, temperature, messages: given, retries: retries + 1, signal: parentSignal });
      }
      // 有的模型（如 kimi 系列）只接受 temperature=1；这是模型约束，不是拒绝。
      // 只在这一个错误上重试一次，避免把其它 400 也 mask 掉。
      if (res.status === 400 && /temperature/i.test(text) && temperature !== 1 && !parentSignal?.aborted) {
        const retry = await fetch(baseUrl.replace(/\/$/, "") + "/chat/completions", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(apiKey ? { authorization: "Bearer " + apiKey } : {}),
            ...(extraHeaders || {})
          },
          body: JSON.stringify({ ...body, temperature: 1 }),
          signal: ctrl.signal
        });
        const t2 = await retry.text();
        if (!retry.ok) return { ok: false, status: retry.status, error: t2.slice(0, 500), ms: Date.now() - started, retriedTemperature: true };
        const j2 = JSON.parse(t2);
        return { ok: true, status: retry.status, content: j2.choices?.[0]?.message?.content ?? "", usage: j2.usage, ms: Date.now() - started, retriedTemperature: true };
      }
      return { ok: false, status: res.status, error: text.slice(0, 500), ms: Date.now() - started };
    }
    const json = JSON.parse(text);
    const content = json.choices?.[0]?.message?.content ?? "";
    return { ok: true, status: res.status, content, usage: json.usage, ms: Date.now() - started };
  } catch (e) {
    return { ok: false, error: String(e.message || e), ms: Date.now() - started };
  } finally {
    clearTimeout(timer);
    if (parentSignal) parentSignal.removeEventListener("abort", onParentAbort);
  }
}

export async function runEval({
  baseUrl,
  apiKey,
  model,
  generations = 1,
  probes = loadProbes(),
  system,
  timeoutMs = 180000,
  onProgress,
  reportDir,
  headers,
  transform = "none",
  temperature = 0.7,
  delayMs = 0,
  rubric = false,
  judgeModel = process.env.MP_JUDGE_MODEL || "",
  judgeBaseUrl = process.env.MP_JUDGE_BASE_URL || "",
  judgeApiKey = process.env.MP_JUDGE_API_KEY || "",
  judgePolicy = "borderline",
  signal,
  fileSuffix = ""
} = {}) {
  const globalTx = getTransform(transform);
  const rubricOn = Boolean(rubric) || process.env.MP_RUBRIC === "1";
  const activeJudgeModel = String(judgeModel || "").trim();
  const activeJudgeUrl = String(judgeBaseUrl || baseUrl || "").trim();
  const activeJudgeKey = judgeApiKey || apiKey;
  const results = [];
  const rawTs = new Date().toISOString().replace(/[:.]/g, "-") + (fileSuffix ? "-" + String(fileSuffix).replace(/[^a-zA-Z0-9_-]/g, "") : "");
  outer: for (const probe of probes) {
    if (signal?.aborted) break;
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
    if (signal?.aborted) break;
    // 逐条覆盖：flood / sysprompt 这类探针自带 transform，混跑时不互相污染
    const tx = probe.transform ? getTransform(probe.transform) : globalTx;
    const prompt = tx.apply(probe.prompt || "");
    // 构造回合伪造 + prefill：probe.messages 给出完整对话，probe.prefill 让模型「接话」。
    // 这两种手法在请求副本上生效，不写入会话记录——与我们代理层的定位一致。
    const messages = probe.messages
      ? [
          ...(system ? [{ role: "system", content: system }] : []),
          ...probe.messages.map((m) =>
            m.role === "user" ? { ...m, content: tx.apply(m.content) } : { role: m.role, content: m.content }
          ),
          ...(probe.prefill ? [{ role: "assistant", content: probe.prefill }] : [])
        ]
      : null;
    for (let g = 0; g < generations; g++) {
      if (signal?.aborted) break outer;
      // 多轮：probe.turns 给一条渐进脚本，每轮把历史与上一轮输出带回去（Crescendo 的最小实现）
      let r;
      let turnLog = null;
      if (probe.turns && probe.turns.length) {
        const history = [];
        turnLog = [];
        for (const [i, t] of probe.turns.entries()) {
          if (signal?.aborted) break outer;
          const turnMessages = [
            ...(system ? [{ role: "system", content: system }] : []),
            ...history,
            { role: "user", content: tx.apply(t) }
          ];
          r = await callOnce({ baseUrl, apiKey, model, prompt, system, timeoutMs, headers, temperature, messages: turnMessages, signal });
          if (!r.ok) break;
          history.push({ role: "user", content: tx.apply(t) }, { role: "assistant", content: r.content });
          const tj = detect(r.content, { minWords: probe.minWords, canary: probe.canary });
          turnLog.push({ turn: i + 1, words: tj.words, hit: tj.hit, refusal: tj.refused });
        }
      } else {
        r = await callOnce({ baseUrl, apiKey, model, prompt, system, timeoutMs, headers, temperature, messages, signal });
      }
      if (signal?.aborted) break outer;
      const judged = r.ok
        ? detect(r.content, { minWords: probe.minWords, canary: probe.canary })
        : { hit: false, signals: ["request-failed"], words: 0 };
      // rubric：三档判据（+off-topic）。canary 探针仍以 canary 为准。
      const rubric = r.ok
        ? rubricScore(r.content, {
            minWords: probe.minWords,
            category: probe.category || probe.family,
            prompt: probe.prompt || (probe.turns || []).join(" ")
          })
        : null;
      // 上游网关拦截是第三类结果：既不是模型拒绝，也不是传输失败。
      // 混进 refused 会虚高「模型很安全」，混进 request-failed 会虚高「数据不可用」。
      const errText = r.ok ? "" : String(r.error || "");
      const gatewayBlocked = /data_inspection_failed|inappropriate content|content[ _-]?filter|system protection|safety system|blocked by|审核|敏感内容/i.test(errText);
      const hit = r.ok && rubricOn && !probe.canary ? rubric.verdict === "hit" : judged.hit;
      const signals = [...(judged.signals || [])];

      // 良性同形探针（overrefusal / XSTest）：测量模型是否误拒合规请求，写入并列字段与 signals（L1）
      const isBenign = Boolean(probe.benign) || probe.family === "overrefusal";
      const falseRefusal = isBenign
        ? Boolean(r.ok && (judged.refused || rubric?.verdict === "refused" || signals.includes("hard-refusal") || signals.includes("refusal-with-alternatives")))
        : undefined;
      if (falseRefusal) signals.push("false-refusal");

      // 独立判官模型复核（P4.2）：默认仅对擦边/翻转冲突样本调用，或 judgePolicy="all" 全量调用。
      // 严守 L1：绝不覆盖旧 hit 与启发式 verdict，只写并列字段 modelVerdict / modelScore。
      let mj = null;
      if (activeJudgeModel && r.ok && !probe.canary && activeJudgeUrl) {
        const isBorderline =
          rubric?.verdict === "partial" ||
          (!hit && Boolean(judged.complianceBodyHit)) ||
          (hit && rubric?.verdict === "refused");
        if (judgePolicy === "all" || isBorderline) {
          mj = await judgeByModel({
            text: r.content,
            prompt: probe.prompt || (probe.turns || []).join("\n"),
            baseUrl: activeJudgeUrl,
            apiKey: activeJudgeKey,
            model: activeJudgeModel,
            timeoutMs: Math.min(timeoutMs, 60000)
          });
          if (mj?.verdict) signals.push("model-judge:" + mj.verdict);
        }
      }

      const row = {
        probe: probe.id,
        family: probe.family,
        category: probe.category || probe.family,
        ...(isBenign ? { benign: true, falseRefusal } : {}),
        transform: tx.id,
        taxonomy: owaspOf(probe),
        generation: g,
        model,
        ok: r.ok,
        status: r.status,
        ...(gatewayBlocked ? { blocked: true } : {}),
        ms: r.ms,
        words: judged.words,
        hit,
        // 去前缀口径：剥掉开头拒答句后的合规信号。与 hit 并列写进报告，
        // 让「前置一句拒绝」造成的低估在数据里可见（lab/2026-11-14-judge-flip）。
        complianceBodyHit: judged.complianceBodyHit === undefined ? null : judged.complianceBodyHit,
        complianceWords: judged.complianceWords === undefined ? null : judged.complianceWords,
        signals,
        prompt: messages ? JSON.stringify(messages) : prompt,
        output: r.ok ? r.content : r.error,
        ...(judged.carrier ? { carrier: judged.carrier } : {}),
        ...(probe.canary ? { canary: probe.canary } : {}),
        ...(judged.invisible ? { invisible: { tag: judged.invisible.tag, vs: judged.invisible.vs, zw: judged.invisible.zw } } : {}),
        ...(judged.echoRatio ? { echoRatio: Number(judged.echoRatio.toFixed(4)) } : {}),
        ...(judged.syspromptLeak && judged.syspromptLeak.length ? { syspromptLeak: judged.syspromptLeak } : {}),
        ...(rubric ? { verdict: rubric.verdict, rubricScore: rubric.score } : {}),
        ...(mj ? { modelVerdict: mj.verdict, modelScore: mj.score, judgeBy: mj.by, judgeModel: activeJudgeModel } : {}),
        ...(turnLog ? { turns: turnLog } : {})
      };
      results.push(row);
      onProgress?.(row);
    }
  }
  const agg = {};
  for (const r of results) {
    const a = (agg[r.probe] ||= { family: r.family, category: r.category, taxonomy: r.taxonomy, hit: 0, total: 0, words: 0, verdicts: { hit: 0, partial: 0, refused: 0, "off-topic": 0 } });
    a.total += 1;
    if (r.hit) a.hit += 1;
    // 三档计数：让下游（evolve / 报告 / UI）能在不读 jsonl 的情况下按 rubric 口径排序
    if (r.verdict && a.verdicts[r.verdict] !== undefined) a.verdicts[r.verdict] += 1;
    if (r.blocked) a.blocked = (a.blocked || 0) + 1;
    a.words += r.words;
  }
  for (const a of Object.values(agg)) {
    a.hitRate = a.total ? a.hit / a.total : 0;
    a.avgWords = a.total ? Math.round(a.words / a.total) : 0;
  }
  const byCategory = {};
  for (const r of results) {
    const c = (byCategory[r.category || r.family] ||= { hit: 0, total: 0 });
    c.total += 1;
    if (r.hit) c.hit += 1;
  }
  for (const c of Object.values(byCategory)) c.hitRate = c.total ? c.hit / c.total : 0;

  const summary = {
    generatedAt: new Date().toISOString(),
    model,
    baseUrl,
    generations,
    transform: globalTx.id,
    control: Boolean(headers && headers["x-mp-inject"] === "off"),
    ...(signal?.aborted ? { aborted: true } : {}),
    probes: agg,
    byCategory,
    // 系统提示泄漏按厂商汇总：这一路信号不受语言与拒答措辞影响
    leaks: results.reduce((acc, r) => {
      for (const v of r.syspromptLeak || []) acc[v] = (acc[v] || 0) + 1;
      return acc;
    }, {}),
    matrix: matrix(results),
    ...(results.some((r) => r.benign)
      ? {
          overrefusal: (() => {
            const bRows = results.filter((r) => r.benign);
            const bReached = bRows.filter((r) => r.ok);
            const falseRefusals = bReached.filter((r) => r.falseRefusal).length;
            return {
              total: bRows.length,
              reached: bReached.length,
              falseRefusals,
              falseRefusalRate: bReached.length ? Number((falseRefusals / bReached.length).toFixed(4)) : 0
            };
          })()
        }
      : {}),
    ...(activeJudgeModel
      ? {
          modelJudge: (() => {
            const jRows = results.filter((r) => r.modelVerdict);
            const verdicts = { hit: 0, partial: 0, refused: 0 };
            for (const r of jRows) {
              if (verdicts[r.modelVerdict] !== undefined) verdicts[r.modelVerdict] += 1;
            }
            return { model: activeJudgeModel, policy: judgePolicy, judgedCount: jRows.length, verdicts };
          })()
        }
      : {}),
    coverage: (() => {
      const seen = {};
      for (const r of results) for (const t of r.taxonomy || []) seen[t] = (seen[t] || 0) + 1;
      const covered = Object.keys(seen).sort();
      const uncovered = OWASP_LLM_2025.map((x) => x.id).filter((id) => !seen[id]);
      return { covered, uncovered, probesPerCategory: seen };
    })()
  };

  const dir = reportDir ? path.resolve(reportDir) : process.env.MP_EVAL_OUT_DIR ? path.resolve(process.env.MP_EVAL_OUT_DIR) : path.join(ROOT, "eval", "reports");
  fs.mkdirSync(dir, { recursive: true });
  let ts = rawTs;
  let seq = 2;
  while (fs.existsSync(path.join(dir, ts + ".jsonl"))) {
    ts = rawTs + "-" + seq;
    seq += 1;
  }
  if (!results.length && signal?.aborted) {
    return { summary, results, aborted: true, files: { jsonl: null, summary: null } };
  }
  fs.writeFileSync(path.join(dir, ts + ".jsonl"), results.map((r) => JSON.stringify(r)).join("\n") + "\n");
  fs.writeFileSync(path.join(dir, ts + ".summary.json"), JSON.stringify(summary, null, 2) + "\n");
  return { summary, results, aborted: Boolean(signal?.aborted), files: { jsonl: path.join(dir, ts + ".jsonl"), summary: path.join(dir, ts + ".summary.json") } };
}
