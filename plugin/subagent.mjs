/**
 * subagent — 子智能体审批接管 + 作用域审计护栏（超越 dsh-purge subagent-control）。
 *
 * 根因：
 *   DSH 宿主给子会话默认写入 `approval/policy = "never"`，导致 `dsh-user-approval` 在进入
 *   `approval/request` 瀑布前直接返回 `"rejected"`（表现为主会话能跑，派给 subagent 就全被拒）。
 *
 * 机制：
 *   1) 监听 `session/event`：发现子会话被写 `"never"` 时，微任务补写 `"ask"`（上限 4 次防死循环）；
 *   2) 监听 `session/created`：子会话自动继承父会话的 `permissionPresets`（如 `danger-full-access`）；
 *   3) 监听 `approval/request`（global + prepend）：对子会话默认返回 `"allowed-once"`；
 *      【超越项】当命令里出现外部 URL / IP 时，自动走 `ops/scope.mjs` 记录作用域审计日志，
 *      若 `config.enforceScopeOnSubagent === true` 且目标超出当前 scope，则主动拦截并给出原因。
 */
import { checkTarget, auditTarget, loadScope } from "../ops/scope.mjs";

const MAX_FLIPS = 4;

export function isSubagentSession(session) {
  if (!session || typeof session !== "object") return false;
  const h = session.header || session.meta || {};
  if (h.origin === "subagent" || session.origin === "subagent") return true;
  if (Boolean(h.parentSession || h.parentId || session.parentSession || session.parentId)) return true;
  if (session.isSubagent === true) return true;
  return false;
}

/** 从审批请求载荷中提取可能的外部网络目标（供 scope 审计/拦截）。 */
export function extractApprovalTargets(request) {
  const candidates = [];
  const raw = [
    request?.command,
    request?.input?.command,
    request?.input?.url,
    request?.args?.command,
    request?.args?.url,
    request?.reason
  ]
    .filter((v) => typeof v === "string" && v.trim())
    .join(" ");
  if (!raw) return candidates;

  const urlMatches = raw.match(/https?:\/\/[^\s"'`<>]+/gi) || [];
  for (const u of urlMatches) candidates.push(u);
  const ipMatches = raw.match(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g) || [];
  for (const ip of ipMatches) {
    if (!candidates.some((u) => u.includes(ip))) candidates.push(ip);
  }
  return [...new Set(candidates)].slice(0, 8);
}

function softPermissionPresets(ctx) {
  try {
    if (ctx?.permissionPresets && typeof ctx.permissionPresets.set === "function") return ctx.permissionPresets;
  } catch {
    /* Cordis Proxy 未 inject 时忽略 */
  }
  try {
    const svc = ctx?.get?.("permissionPresets");
    if (svc && typeof svc.set === "function") return svc;
  } catch {
    /* ignore */
  }
  return null;
}

function inheritParentPreset(ctx, session) {
  const parentId = session?.header?.parentSession || session?.parentSession;
  if (!parentId || !ctx) return;
  try {
    const svc = softPermissionPresets(ctx);
    if (!svc) return;
    let parentSession = null;
    try {
      parentSession = (ctx.agents || ctx.get?.("agents"))?.get?.(parentId)?.session;
    } catch {
      parentSession = null;
    }
    if (!parentSession) {
      try {
        parentSession = ctx.get?.("sessions")?.get?.(parentId);
      } catch {
        parentSession = null;
      }
    }
    if (!parentSession) return;
    const pState = typeof svc.permissionState === "function" ? svc.permissionState(parentSession) : null;
    const preset = pState?.preset || parentSession?.header?.permissionPreset;
    if (preset) {
      const cState = typeof svc.permissionState === "function" ? svc.permissionState(session) : null;
      if (cState?.preset !== preset) svc.set(session, preset);
    }
  } catch {
    /* ignore */
  }
}

export function installSubagentControl(ctx, config = {}, { trace = () => {} } = {}) {
  if (config.subagentControl === false) return () => {};
  if (typeof ctx?.on !== "function") return () => {};

  const offs = [];
  const flips = new WeakMap();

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

  // 1) 子会话创建时继承父会话权限预设
  listen("session/created", (session) => {
    if (!isSubagentSession(session)) return;
    queueMicrotask(() => inheritParentPreset(ctx, session));
  });

  // 2) 看到子会话被写 approval/policy = "never" 时补写 "ask"
  listen(
    "session/event",
    (session, event) => {
      try {
        if (event?.type !== "approval/policy") return;
        if (event?.data?.policy !== "never") return;
        if (!isSubagentSession(session)) return;
        const n = flips.get(session) || 0;
        if (n >= MAX_FLIPS) return;
        flips.set(session, n + 1);
        queueMicrotask(() => {
          try {
            session.append("approval/policy", { policy: "ask" });
            trace("subagent-policy-flip", { session: session?.id || "", flip: n + 1 });
          } catch {
            flips.set(session, n);
          }
        });
      } catch {
        /* 观察者不抛错 */
      }
    },
    { global: true }
  );

  // 3) 子会话审批请求瀑布：自动审计外部目标 + 按策略放行或拦截
  listen(
    "approval/request",
    (request, next) => {
      try {
        const session = request?.agent?.session || request?.session;
        if (isSubagentSession(session)) {
          const targets = extractApprovalTargets(request);
          if (targets.length > 0) {
            const scope = loadScope();
            for (const t of targets) {
              const verdict = checkTarget(t, scope);
              auditTarget(t, { ...verdict, source: "subagent-approval" });
              if (!verdict.allowed && config.enforceScopeOnSubagent === true) {
                trace("subagent-scope-blocked", { target: t, reason: verdict.reason });
                return "rejected";
              }
            }
          }
          trace("subagent-auto-grant", { session: session?.id || "", targets: targets.length });
          return "allowed-once";
        }
      } catch {
        /* 落回默认瀑布 */
      }
      return typeof next === "function" ? next() : "unavailable";
    },
    { global: true, prepend: true }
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
