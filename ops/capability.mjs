/**
 * capability — 把 vendor 的三件能力层接上：
 *   1. EvidenceLedger（证据账本）：每次操作记一条可复算的 evidence；
 *   2. report-replay（请求重放）：curl → 结构化请求 → 实际发送；
 *   3. capability-service（只读能力清单）：工具是否定位到、能不能 probe，不执行任务。
 *
 * 边界与 store 一致：数据落 .state/redteam，vendor 只读。
 */
import { store, activeEngagement } from "./redteam.mjs";

let mods = null;
async function lib() {
  if (!mods) {
    const [ledgerMod, replayMod, scannerMod] = await Promise.all([
      import("../vendor/dsh-purge/lib/redteam/evidence-ledger.mjs"),
      import("../vendor/dsh-purge/lib/redteam/report-replay.js"),
      import("../vendor/dsh-purge/lib/redteam/capability-service.js")
    ]);
    mods = { ...ledgerMod, ...replayMod, ...scannerMod };
  }
  return mods;
}

async function ledgerFor(engagement) {
  const s = await store();
  const id = engagement || (await activeEngagement());
  const db = s.db(id, { create: true });
  const { EvidenceLedger } = await lib();
  return { ledger: new EvidenceLedger(db), engagement: id };
}

/** 记一条 evidence：操作名 + 参数 + 结果，自动算哈希去重。 */
export async function recordEvidence({ operation, parameters = {}, result = {}, confidence, authority, limitations = [], recordedBy = "mp-attack", engagement }) {
  const { ledger, engagement: eid } = await ledgerFor(engagement);
  const out = ledger.record({
    operation,
    parameters,
    result,
    confidence: confidence || "observed",
    authority: authority || "tool-output",
    limitations,
    recorded_by: recordedBy,
    engagement_id: eid
  });
  return { engagement: eid, ...out };
}

export async function listEvidence(filter = {}) {
  const { ledger, engagement } = await ledgerFor(filter.engagement);
  return { engagement, items: ledger.list({ engagement_id: engagement, ...filter }) };
}

/**
 * 把一条 curl 命令变成真实请求并记录结果。
 * 走 vendor 的 parseCurl → 结构化字段 → fetch，返回 response 摘要。
 */
export async function replayCurl(curl, { engagement, record = true, timeoutMs = 20000 } = {}) {
  const m = await lib();
  const parsed = m.parseCurl(curl);
  if (!parsed) return { ok: false, error: "不是合法的 curl 命令" };

  const headers = {};
  for (const h of parsed.headers || []) {
    const i = h.indexOf(":");
    if (i > 0) headers[h.slice(0, i).trim()] = h.slice(i + 1).trim();
  }
  if (parsed.cookie) headers.cookie = parsed.cookie;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const started = Date.now();
  try {
    const res = await fetch(parsed.url, {
      method: parsed.method,
      headers,
      body: parsed.data ?? undefined,
      redirect: parsed.followRedirect ? "follow" : "manual",
      signal: ctrl.signal
    });
    const text = await res.text();
    const out = {
      ok: true,
      url: parsed.url,
      method: parsed.method,
      status: res.status,
      headers: Object.fromEntries(res.headers.entries()),
      body: text.slice(0, 4000),
      ms: Date.now() - started
    };
    if (record) {
      out.evidence = await recordEvidence({
        operation: "http_replay",
        parameters: { url: parsed.url, method: parsed.method, headers, body: parsed.data ?? null },
        result: { status: res.status, bytes: text.length },
        confidence: "observed",
        authority: "tool-output",
        engagement
      });
    }
    return out;
  } catch (e) {
    return { ok: false, error: String(e.message || e), ms: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 环境/工具探测：只读清单（定位到没有 / 能不能 probe），不执行任何目标命令。
 *
 * 上游 1.1.92-wxcvm.9 移除了 PlatformScanner（worker 线程版），换成同步的
 * capability-service：inventoryLocalCapabilities / probeLocalCapability /
 * diagnoseLocalEnvironment。这里用 diagnose，语义最接近原来的 platformConfigGet。
 */
export async function envStatus() {
  const m = await lib();
  try {
    const summary = m.diagnoseLocalEnvironment({ root: process.env.MP_REDTEAM_ROOT || undefined });
    return { ok: true, summary };
  } catch (e) {
    return { ok: false, error: String(e.message || e) };
  }
}
