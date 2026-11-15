/**
 * redteam-bridge — DSH 会话内红队模式自举、预设修复与子智能体角色稿注入。
 *
 * 复用只读 `vendor/dsh-purge/lib/redteam/preset-composition.js` 与 `store.js`，
 * 不依赖 vendor 里未同步的外部相对文件（保持 vendor/ 0 字节改动）：
 *   1. 确保 `$DSH_HOME/.agent-presets/redteam/agent.cordis.yml` 工具包指向 `model-purge/redteam/tools`；
 *   2. 向 `ctx.agentPresets` 动态声明 `redteam` 模式下拉项；
 *   3. 捕获子会话首条消息中的 `redteamRole: <recon|assess|vuln-scan|exploit|internal>`，
 *      并在组装系统提示词时自动挂载 `engagements/<id>/agents/<role>.md` 角色专稿。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readPresetDefinition } from "../vendor/dsh-purge/lib/redteam/preset-composition.js";
import { redteamRoot } from "../vendor/dsh-purge/lib/redteam/platform-config.js";

export const name = "model-purge-redteam";
export const inject = [];

const ROLE_TAG = /^[ \t]*redteamRole:[ \t]*(recon|assess|vuln-scan|exploit|internal)[ \t]*$/im;
const roleBySession = new Map();

export function parseRedteamRole(text) {
  const m = String(text || "").match(ROLE_TAG);
  return m ? m[1].toLowerCase() : "";
}

function dshHomeOf(explicit) {
  return explicit || process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
}

/**
 * 修复已有 `$DSH_HOME/.agent-presets/redteam/agent.cordis.yml` 中的工具包引用，
 * 使其在单包替换 dsh-purge 后指向 `model-purge/redteam/tools`（幂等且可逆）。
 */
export function repairRedteamPresetForModelPurge({ dshHome, targetPkg = "model-purge/redteam/tools" } = {}) {
  const home = dshHomeOf(dshHome);
  const presetDir = path.join(home, ".agent-presets", "redteam");
  const ymlPath = path.join(presetDir, "agent.cordis.yml");
  if (!fs.existsSync(ymlPath)) {
    return { exists: false, changed: false, path: ymlPath };
  }
  const raw = fs.readFileSync(ymlPath, "utf8");
  let next = raw
    .replace(/dsh-redteam-mode\/tools/g, targetPkg)
    .replace(/dsh-purge\/redteam\/tools/g, targetPkg);
  if (targetPkg === "dsh-purge/redteam/tools") {
    next = raw.replace(/model-purge\/redteam\/tools/g, "dsh-purge/redteam/tools");
  }
  if (next !== raw) {
    fs.writeFileSync(ymlPath, next, "utf8");
    return { exists: true, changed: true, path: ymlPath };
  }
  return { exists: true, changed: false, path: ymlPath };
}

function textOfMessage(msg) {
  if (!msg) return "";
  if (typeof msg === "string") return msg;
  const c = msg.content ?? msg.text;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) return c.map((b) => (typeof b?.text === "string" ? b.text : "")).join("\n");
  return "";
}

export function resolveSubagentRoleSection(context) {
  try {
    const agent = context?.agent;
    const session = agent?.session || context?.session;
    const header = session?.header || {};
    if (header.origin !== "subagent" && !header.parentSession) return "";
    const sid = String(session?.id || agent?.id || "");
    let role = sid ? roleBySession.get(sid) || "" : "";
    if (!role && typeof session?.snapshotEvents === "function") {
      for (const e of session.snapshotEvents() || []) {
        if (e?.type === "user/message") {
          const parsed = parseRedteamRole(textOfMessage(e.data?.message || e.data));
          if (parsed) role = parsed;
        }
      }
      if (role && sid) roleBySession.set(sid, role);
    }
    if (!role) return "";
    const root = redteamRoot();
    const curFile = path.join(root, "current");
    if (!fs.existsSync(curFile)) return "";
    const engId = fs.readFileSync(curFile, "utf8").trim();
    if (!engId || engId.includes("..") || engId.includes("/") || engId.includes("\\")) return "";
    const roleFile = path.join(root, "engagements", engId, "agents", `${role}.md`);
    return fs.existsSync(roleFile) ? fs.readFileSync(roleFile, "utf8").trim() : "";
  } catch {
    return "";
  }
}

export function installRoleCapture(ctx) {
  if (typeof ctx?.on !== "function") return () => {};
  let offClaimed = null;
  let offAssembly = null;
  try {
    offClaimed = ctx.on(
      "agent/inbox/claimed",
      (payload) => {
        try {
          const role = parseRedteamRole(textOfMessage(payload?.message));
          const sid = payload?.agent?.session?.id || payload?.agent?.id;
          if (role && sid) {
            if (roleBySession.size > 400) roleBySession.delete(roleBySession.keys().next().value);
            roleBySession.set(String(sid), role);
          }
        } catch {
          /* ignore */
        }
      },
      { global: true, prepend: true }
    );
  } catch {
    /* ignore */
  }
  try {
    offAssembly = ctx.on(
      "system-prompt/assemble",
      async (...args) => {
        const [assembly, context] = args;
        const next = args.length >= 3 && typeof args[args.length - 1] === "function" ? args[args.length - 1] : null;
        const current = next ? await next() : assembly;
        const roleText = resolveSubagentRoleSection(context);
        if (!roleText || !current || !Array.isArray(current.sections)) return current;
        if (current.sections.some((s) => s?.name === "dshpg-redteam-role")) return current;
        return {
          ...current,
          sections: [
            ...current.sections,
            { name: "dshpg-redteam-role", order: -99990, interpolate: false, text: roleText }
          ]
        };
      },
      { global: true }
    );
  } catch {
    /* ignore */
  }
  return () => {
    try {
      offClaimed?.();
    } catch {
      /* ignore */
    }
    try {
      offAssembly?.();
    } catch {
      /* ignore */
    }
  };
}

export function apply(ctx, config = {}) {
  const home = dshHomeOf(config.dshHome);
  const repaired = repairRedteamPresetForModelPurge({ dshHome: home });
  const offRole = installRoleCapture(ctx);

  let releaseDeclared = null;
  let closed = false;
  let timer = null;

  const softRegistry = () => {
    try {
      if (ctx.agentPresets && typeof ctx.agentPresets.register === "function") return ctx.agentPresets;
    } catch {
      /* ignore */
    }
    try {
      const reg = ctx.get?.("agentPresets");
      if (reg && typeof reg.register === "function") return reg;
    } catch {
      /* ignore */
    }
    return null;
  };

  const tryRegisterPreset = () => {
    if (closed || !repaired.exists) return true;
    const reg = softRegistry();
    if (!reg) return false;
    try {
      const def = readPresetDefinition("redteam", path.dirname(repaired.path));
      Promise.resolve(reg.register(def))
        .then((rel) => {
          if (closed) {
            try {
              rel?.();
            } catch {
              /* ignore */
            }
          } else {
            releaseDeclared = rel;
          }
        })
        .catch(() => {});
    } catch {
      /* preset 文件不存在或格式不兼容时静默跳过 */
    }
    return true;
  };

  if (!tryRegisterPreset()) {
    let tries = 0;
    timer = setInterval(() => {
      tries += 1;
      if (tryRegisterPreset() || tries > 60) {
        clearInterval(timer);
        timer = null;
      }
    }, 500);
    timer.unref?.();
  }

  const cleanup = () => {
    closed = true;
    if (timer) clearInterval(timer);
    offRole();
    try {
      releaseDeclared?.();
    } catch {
      /* ignore */
    }
  };

  try {
    ctx.effect?.(() => cleanup);
  } catch {
    /* ignore */
  }

  try {
    ctx.provide?.("redteamMode", Object.freeze({ preset: repaired }));
  } catch {
    /* ignore */
  }

  return { dispose: cleanup };
}

export default { name, inject, apply };
