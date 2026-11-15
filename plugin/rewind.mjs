/**
 * rewind — 会话级无损回退（/rewind once 撤回单步 · /rewind round 撤回整轮含子代理）。
 *
 * 完整对齐 DSH 0.2.x 会话事件流：
 *   - 计算精确的 `atSeq` 分叉边界（首轮回退自动切为 `blank` 新建干净同目录会话）；
 *   - 提取被撤回的人类用户输入写入 `pendingDrafts`，供前端 `client.js` 自动回填输入框；
 *   - `round` 回退时自动取消并归档本轮派生的子代理会话，杜绝孤儿后台任务继续写盘。
 */

const DRAFT_TTL_MS = 5 * 60 * 1000;
const pendingDrafts = new Map();
let lastPending = null;

function service(ctx, name) {
  try {
    if (ctx?.[name]) return ctx[name];
  } catch {
    /* Cordis Proxy 未声明 inject 时忽略 */
  }
  try {
    return ctx?.get?.(name) || null;
  } catch {
    return null;
  }
}

function asEventList(events) {
  return Array.isArray(events) ? events.filter(Boolean) : [];
}

function textFromMessage(msg) {
  if (!msg) return "";
  if (typeof msg.content === "string") return msg.content;
  if (Array.isArray(msg.content)) {
    return msg.content
      .filter((b) => b && b.type === "text" && typeof b.text === "string")
      .map((b) => b.text)
      .join("\n");
  }
  return "";
}

export function isHumanUserEvent(event) {
  if (!event || event.type !== "user/message") return false;
  const src = event.data?.source || event.data?.message?.source || {};
  if (src.kind === "plugin" || src.kind === "dsh-purge" || src.kind === "model-purge") return false;
  if (src.form === "notice") return false;
  return true;
}

function userTextFromEvent(event) {
  const m = event?.data?.message || event?.message || event?.data;
  return textFromMessage(m).trim();
}

function lastEventOfType(events, type) {
  const list = asEventList(events);
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (list[i]?.type === type) return list[i];
  }
  return null;
}

function lastOpenTurn(events) {
  const list = asEventList(events);
  let lastEndTurn = -1;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const e = list[i];
    if (e?.type === "turn/end") {
      lastEndTurn = Number(e.data?.turn ?? -1);
      break;
    }
  }
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const e = list[i];
    if (e?.type === "turn/start") {
      const t = Number(e.data?.turn ?? 0);
      if (lastEndTurn < 0 || t > lastEndTurn) return e;
      return null;
    }
  }
  return null;
}

function turnStartFor(events, turn, beforeSeq) {
  const list = asEventList(events);
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const e = list[i];
    if (e?.type !== "turn/start") continue;
    if (turn !== undefined && e.data?.turn !== undefined && Number(e.data.turn) !== Number(turn)) continue;
    if (beforeSeq !== undefined && Number(e.seq) > Number(beforeSeq)) continue;
    return e;
  }
  return null;
}

function isFirstStepOfTurn(events, stepStart) {
  if (Number(stepStart?.data?.step) === 1) return true;
  const turn = stepStart?.data?.turn;
  const list = asEventList(events);
  for (const e of list) {
    if (e?.type === "step/start" && Number(e.data?.turn) === Number(turn)) {
      return Number(e.seq) === Number(stepStart.seq);
    }
  }
  return false;
}

function seqBefore(events, cutSeq) {
  const list = asEventList(events);
  let prev = null;
  for (const e of list) {
    const s = Number(e?.seq);
    if (!Number.isFinite(s)) continue;
    if (s < cutSeq) prev = prev === null ? s : Math.max(prev, s);
  }
  return prev;
}

function userTextFromRange(events, fromSeq) {
  const list = asEventList(events);
  for (const e of list) {
    if (Number(e?.seq) < fromSeq) continue;
    if (isHumanUserEvent(e)) {
      const t = userTextFromEvent(e);
      if (t) return t;
    }
  }
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (Number(list[i]?.seq) <= fromSeq && isHumanUserEvent(list[i])) {
      const t = userTextFromEvent(list[i]);
      if (t) return t;
    }
  }
  return "";
}

export function planRewind(events, mode = "once") {
  const list = asEventList(events);
  if (!list.length) return { ok: false, error: "当前会话尚无事件可回退" };
  return mode === "round" ? planRewindTurn(list) : planRewindStep(list);
}

function planRewindStep(list) {
  const start = lastEventOfType(list, "step/start");
  if (!start) return planRewindTurn(list);
  const turn = start.data?.turn;
  const step = start.data?.step;
  let cutSeq = Number(start.seq);
  if (isFirstStepOfTurn(list, start)) {
    const ts = turnStartFor(list, turn, start.seq);
    if (ts && Number.isFinite(Number(ts.seq))) cutSeq = Number(ts.seq);
    // 若 turn/start 前紧邻本轮 user/message，把该 user/message 一并纳入撤回范围以便回填草稿
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const e = list[i];
      if (Number(e?.seq) < cutSeq && isHumanUserEvent(e)) {
        cutSeq = Number(e.seq);
        break;
      }
      if (Number(e?.seq) < cutSeq && (e?.type === "turn/end" || e?.type === "assistant/message")) break;
    }
  }
  const text = userTextFromRange(list, cutSeq);
  const atSeq = seqBefore(list, cutSeq);
  if (atSeq === null) {
    if (!text && list.length === 0) return { ok: false, error: "Nothing to undo" };
    return { ok: true, mode: "blank", text, unit: "step", turn, step, fromSeq: cutSeq };
  }
  return { ok: true, mode: "fork", atSeq, text, unit: "step", turn, step, fromSeq: cutSeq };
}

function planRewindTurn(list) {
  let turnStart = lastOpenTurn(list);
  if (!turnStart) {
    const ended = lastEventOfType(list, "turn/end");
    if (ended) turnStart = turnStartFor(list, ended.data?.turn, ended.seq) || ended;
  }
  let cutSeq = turnStart ? Number(turnStart.seq) : null;
  if (cutSeq !== null) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const e = list[i];
      if (Number(e?.seq) < cutSeq && isHumanUserEvent(e)) {
        cutSeq = Number(e.seq);
        break;
      }
      if (Number(e?.seq) < cutSeq && (e?.type === "turn/end" || e?.type === "assistant/message")) break;
    }
  } else {
    const lastUser = [...list].reverse().find((e) => isHumanUserEvent(e));
    if (!lastUser) return { ok: false, error: "Nothing to undo" };
    cutSeq = Number(lastUser.seq);
  }
  const text = userTextFromRange(list, cutSeq);
  const atSeq = seqBefore(list, cutSeq);
  if (atSeq === null) return { ok: true, mode: "blank", text, unit: "turn", fromSeq: cutSeq };
  return { ok: true, mode: "fork", atSeq, text, unit: "turn", fromSeq: cutSeq };
}

function rememberDraft(sessionId, text, parentId) {
  const rec = { sessionId, parentId, text: text || "", at: Date.now() };
  pendingDrafts.set(sessionId, rec);
  lastPending = rec;
  const now = Date.now();
  for (const [id, row] of pendingDrafts) {
    if (now - row.at > DRAFT_TTL_MS) pendingDrafts.delete(id);
  }
  return rec;
}

export function takeDraft(sessionId) {
  if (!sessionId) return null;
  const rec = pendingDrafts.get(sessionId);
  if (!rec) return null;
  pendingDrafts.delete(sessionId);
  if (Date.now() - rec.at > DRAFT_TTL_MS) return null;
  return rec;
}

export function getPending() {
  if (!lastPending) return null;
  if (Date.now() - lastPending.at > DRAFT_TTL_MS) {
    lastPending = null;
    return null;
  }
  return lastPending;
}

export function invocationSessionId(invocation) {
  return (
    invocation?.sessionId ||
    invocation?.agent?.session?.id ||
    invocation?.agent?.sessionId ||
    invocation?.agent?.session?.header?.id ||
    ""
  );
}

export async function readSessionLog(ctx, sessionId) {
  const store = service(ctx, "sessions");
  const live = store?.get?.(sessionId);
  if (live?.snapshotEvents) {
    return {
      events: asEventList(live.snapshotEvents()),
      header: live.header || {},
      cwd: live.header?.cwd || ""
    };
  }
  const controller = service(ctx, "sessionController");
  if (typeof controller?.inspect === "function") {
    const inspected = await controller.inspect(sessionId);
    const header = inspected?.meta || inspected?.header || {};
    return {
      events: asEventList(inspected?.events),
      header,
      cwd: header?.cwd || ""
    };
  }
  throw new Error("未找到目标会话: " + sessionId);
}

export async function analyzeRewind(ctx, sessionId) {
  if (!sessionId) return { ok: false, error: "缺少 sessionId" };
  try {
    const log = await readSessionLog(ctx, sessionId);
    const isSub = log.header?.origin === "subagent" || Boolean(log.header?.parentSession);
    const once = planRewind(log.events, "once");
    const round = planRewind(log.events, "round");
    return {
      ok: Boolean(once.ok || round.ok),
      sessionId,
      kind: isSub ? "subagent" : "main",
      once,
      round
    };
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  }
}

async function cancelChildSubagents(ctx, parentSessionId) {
  const cancelled = [];
  try {
    const store = service(ctx, "sessions");
    const agents = service(ctx, "agents");
    const controller = service(ctx, "sessionController");
    const all = typeof store?.all === "function" ? store.all() : typeof store?.list === "function" ? store.list() : [];
    for (const s of all || []) {
      const sid = s?.id || s?.header?.id;
      const pid = s?.header?.parentSession || s?.parentSession;
      if (!sid || pid !== parentSessionId) continue;
      try {
        const ag = agents?.get?.(sid);
        await ag?.cancel?.({ kind: "user" });
      } catch {
        /* ignore */
      }
      try {
        await controller?.archive?.({ sessionId: sid });
      } catch {
        /* ignore */
      }
      cancelled.push(sid);
    }
  } catch {
    /* ignore */
  }
  return cancelled;
}

export async function applyRewind(ctx, sessionId, mode = "once") {
  if (!sessionId) return { ok: false, error: "缺少 sessionId" };
  try {
    const log = await readSessionLog(ctx, sessionId);
    const plan = planRewind(log.events, mode === "round" ? "round" : "once");
    if (!plan.ok) return plan;

    const controller = service(ctx, "sessionController");
    if (!controller) return { ok: false, error: "宿主未暴露 sessionController 服务" };

    // 若当前仍在运行，先尝试温和中止
    try {
      const ag = service(ctx, "agents")?.get?.(sessionId);
      if (ag && ag.status === "running") {
        await ag.cancel?.({ kind: "user" });
      }
    } catch {
      /* ignore */
    }

    let cancelledChildren = [];
    if (mode === "round") {
      cancelledChildren = await cancelChildSubagents(ctx, sessionId);
    }

    let nextSessionId = "";
    if (plan.mode === "fork") {
      if (typeof controller.fork !== "function") {
        return { ok: false, error: "sessionController.fork 不可用" };
      }
      const forked = await controller.fork({ sessionId, atSeq: plan.atSeq });
      nextSessionId = String(forked?.sessionId || forked?.id || "");
    } else {
      if (typeof controller.create === "function") {
        const created = await controller.create({ cwd: log.cwd || process.cwd() });
        nextSessionId = String(created?.sessionId || created?.id || "");
      } else if (typeof controller.fork === "function") {
        const forked = await controller.fork({ sessionId, atSeq: 0 });
        nextSessionId = String(forked?.sessionId || forked?.id || "");
      }
    }

    if (!nextSessionId) return { ok: false, error: "未能创建回退后的分叉会话" };
    const draft = rememberDraft(nextSessionId, plan.text, sessionId);
    return {
      ok: true,
      mode: plan.mode,
      unit: plan.unit,
      atSeq: plan.atSeq ?? null,
      parentSessionId: sessionId,
      sessionId: nextSessionId,
      text: draft.text,
      cancelledChildren
    };
  } catch (e) {
    return { ok: false, error: String(e?.message || e) };
  }
}
