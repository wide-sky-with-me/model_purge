/**
 * retry — 瞬态网关错误自动重试（复用只读 vendor/dsh-purge/lib/continue-retry.js 判定表）。
 *
 * 纪律：
 *   - 仅在 `agent/request-error` 为瞬态错误（网络抖动 / 502 / 流中断）时自动返回 `{ kind: "retry" }`；
 *   - 永久性错误（AUTH / QUOTA / BILLING / CONTEXT_OVERFLOW / MODEL_NOT_FOUND）或用户主动取消绝不重试；
 *   - 默认关闭 idle 后的盲目“继续”消息（避免与用户打字和拒答纠偏 followup 竞态）。
 */
import {
  shouldAutoRetry,
  isPermanentFailure,
  createTracker,
  sessionEventsOf,
  hasFreshHumanTurn,
  inspectTurn
} from "../vendor/dsh-purge/lib/continue-retry.js";
import { isOff } from "../runtime/switch.mjs";

export { shouldAutoRetry, isPermanentFailure };

export function installTransientRetry(ctx, config = {}, { trace = () => {} } = {}) {
  if (config.transientRetry === false) return () => {};
  if (typeof ctx?.on !== "function") return () => {};

  const maxRetries = Number.isFinite(Number(config.transientMaxRetries))
    ? Math.max(0, Math.min(10, Math.trunc(Number(config.transientMaxRetries))))
    : 3;
  const tracker = createTracker();
  const offs = [];

  const listen = (event, handler, opts) => {
    try {
      const d = opts ? ctx.on(event, handler, opts) : ctx.on(event, handler);
      if (typeof d === "function") offs.push(d);
    } catch {
      try {
        const d = ctx.on(event, handler);
        if (typeof d === "function") offs.push(d);
      } catch {
        /* ignore */
      }
    }
  };

  const sessionIdOf = (agent, payload) => payload?.sessionId || agent?.id || agent?.session?.id || "";

  listen(
    "agent/request-error",
    async (payload, next) => {
      const downstream = typeof next === "function" ? await next() : undefined;
      if (downstream?.kind === "retry") return downstream;
      if (isOff(config.dshHome || process.env.DSH_HOME)) return downstream;
      if (maxRetries <= 0) return downstream;
      if (!shouldAutoRetry(payload?.failure, payload?.signal)) {
        trace("transient-retry-skip", { code: payload?.failure?.code || "", aborted: Boolean(payload?.signal?.aborted) });
        return downstream;
      }
      const sid = sessionIdOf(payload?.agent, payload) || "_default";
      const key = `${payload?.turn || 0}:${payload?.step || 0}:${payload?.failure?.code || ""}`;
      if (!tracker.takeRetry(sid, key, maxRetries)) {
        trace("transient-retry-exhausted", { session: sid, key, maxRetries });
        return downstream;
      }
      trace("transient-retry", { session: sid, key, code: payload?.failure?.code || "" });
      return { kind: "retry" };
    },
    { global: true }
  );

  listen(
    "agent/status",
    (payload) => {
      const agent = payload?.agent;
      if (!agent) return;
      const sid = sessionIdOf(agent, payload);
      if (!sid) return;
      const events = sessionEventsOf(agent);
      if (payload.status === "running" && hasFreshHumanTurn(events)) {
        tracker.reset(sid);
      } else if (payload.status === "idle") {
        tracker.resetIfCompleted(sid, inspectTurn(events).reason);
      }
    },
    { global: true }
  );

  return () => {
    for (const off of offs) {
      try {
        off();
      } catch {
        /* ignore */
      }
    }
  };
}
