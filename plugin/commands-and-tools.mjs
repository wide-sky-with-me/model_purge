/**
 * commands-and-tools — DSH 会话内斜杠命令（/mp · /purge · /rewind · /rules）与智能体工具（mp_* / purge_*）。
 *
 * 平齐项（兼容 dsh-purge 操作肌肉记忆）：
 *   - 斜杠命令：`/mp`（及别名 `/purge`）、`/rewind [once|round]`、`/rules`
 *   - 智能体工具：`purge_status` / `purge_apply` / `purge_revert` 兼容别名
 *
 * 超越项（将 model_purge 独有评测/知识库/作用域带入对话流）：
 *   - `/mp search <关键词>` 与 `mp_kb_search`：在 DSH 对话内直接检索 59 篇论文、22 条记录、12 条咒语与全部 OWASP 探针；
 *   - `/mp scope` 与 `mp_scope_check`：四档可审计目标作用域（local / lab / engagement / open）；
 *   - `mp_apply_patches` / `mp_rollback_patches`：默认安全 dry-run，显式 `confirm: true` 才落盘。
 */
import os from "node:os";
import path from "node:path";
import { runDoctor } from "../core/doctor.mjs";
import { applyCore, rollbackCore, inspectBackups } from "../core/apply.mjs";
import { hooksDenyStatus, setHooksDeny } from "../core/hooks-deny.mjs";
import { isOff, setOff, dshHomeOf } from "../runtime/switch.mjs";
import { planOverride, planWorkspace } from "../runtime/override.mjs";
import { loadScope, saveScope, checkTarget, auditTarget } from "../ops/scope.mjs";
import { openKbStore, searchKnowledgeTiered, resolveKbRoot, loadSkillCatalog } from "../ops/preflight.mjs";
import { verifyFinding } from "../ops/verifier.mjs";
import { detectTargetTrap } from "../ops/antitrap.mjs";
import { extractServiceViewFromOutput, evaluateHoneypot } from "../ops/honeydetect.mjs";
import { searchAll } from "../eval/search.mjs";
import { analyzeRewind, applyRewind, invocationSessionId } from "./rewind.mjs";

function isDuplicateError(err) {
  return /already registered|duplicate/i.test(String(err?.message || err));
}

function tryRegisterCommand(commands, spec, fallbacks = []) {
  for (const name of [spec.name, ...fallbacks]) {
    try {
      const d = commands.register({ ...spec, name });
      return { name, dispose: typeof d === "function" ? d : null };
    } catch (e) {
      if (isDuplicateError(e)) continue;
      break;
    }
  }
  return null;
}

function softService(ctx, key) {
  try {
    if (ctx?.[key]) return ctx[key];
  } catch {
    /* Cordis Proxy 未声明 inject */
  }
  try {
    return ctx?.get?.(key) || null;
  } catch {
    return null;
  }
}

async function formatStatusText(set = "core") {
  const doc = await runDoctor({ set, write: false });
  const hd = await hooksDenyStatus();
  const bk = doc.host?.aiBase ? await inspectBackups({ aiBase: doc.host.aiBase }) : null;
  const scope = loadScope();
  const off = isOff(doc.host?.dshHome);
  const s = doc.summary || {};
  const lines = [
    `[model-purge] 宿主 ${doc.host?.dshVersion || "unknown"} (${doc.host?.layout || "-"})`,
    `· 补丁集 ${set}: ${s.applied ?? 0}/${s.total ?? 0} applied · drifted=${s.drifted ?? 0} · disabled=${s.disabled ?? 0}`,
    `· 注入热开关: ${off ? "OFF (.inject-off)" : "ON"} · hooks-deny 旁路: ${hd.hooksDenyBypass ? "ON (放行)" : "OFF (官方拦截)"}`,
    `· 原版备份: ${bk?.ok ? `${bk.hostBaks.ready}/${bk.hostBaks.total} ready (可回滚 ${bk.hostBaks.different} 项)` : "无"}`,
    `· 目标作用域: mode=${scope.mode} · allow=${(scope.allow || []).length} 项`
  ];
  return lines.join("\n");
}

export async function handleMpCommand(rawInput = "", _config = {}, _ctx = null, opts = {}) {
  const tokens = String(rawInput || "").trim().split(/\s+/).filter(Boolean);
  const sub = (tokens[0] || "status").toLowerCase();
  const rest = tokens.slice(1);
  const yes = rest.includes("--yes") || rest.includes("-y");

  if (sub === "help" || sub === "-h" || sub === "--help") {
    return {
      kind: "success",
      text: [
        "model-purge 会话内命令 (/mp 或 /purge)：",
        "  /mp status [core|standard|full]   查看补丁、注入开关、备份与作用域",
        "  /mp doctor [core|standard|full]   运行三态补丁体检",
        "  /mp apply [--yes]                 预览或执行核心补丁写入（写前强制备份）",
        "  /mp rollback [--yes]              预览或从 .dshpurge.bak 一键还原宿主源码",
        "  /mp inject [on|off]               秒级热切换运行时注入（.inject-off）",
        "  /mp hooks-deny [status|on|off]    查看或切换用户 hooks 旁路 (#30/#31/#64/#65)",
        "  /mp scope [local|lab|engagement]  查看或切换红队目标作用域模式",
        "  /mp limits [read|set k=v|reset [k]]  查看/修改会话内生效的阈值与开关（无需重启宿主）",
        "  /mp search <关键词>               跨库检索文献 / 记录 / 咒语 / 探针",
        "  /mp kb [status|search <q>|get <code>]  实战知识库三极检索（弹药 / 方法判据 / 负面排除卡）",
        "  /mp verify <target> [pocUrl]      运行三路差分复核（基线 × 阴性对照 × 候选）"
      ].join("\n")
    };
  }

  if (sub === "status") {
    const set = ["core", "standard", "full"].includes(rest[0]) ? rest[0] : "core";
    return { kind: "success", text: await formatStatusText(set) };
  }

  if (sub === "doctor") {
    const set = ["core", "standard", "full"].includes(rest[0]) ? rest[0] : "core";
    const doc = await runDoctor({ set, write: false });
    // 2026-11-17：pending（能匹配但没打）现在是 todo，不再是 drifted。
    // 汇报里两者分开写，否则"还有 36 条没打"会被读成"打坏了"。
    const drifted = (doc.rows || []).filter((r) => r.state === "drifted").map((r) => `#${r.id} ${r.name}`);
    const todo = (doc.rows || []).filter((r) => r.state === "todo").map((r) => `#${r.id} ${r.name}`);
    return {
      kind: doc.summary?.ok ? "success" : "error",
      text:
        `doctor(${set}): applied=${doc.summary?.applied}/${doc.summary?.total}, todo=${doc.summary?.todo}, drifted=${doc.summary?.drifted}, missing=${doc.summary?.missing}` +
        (drifted.length ? `\n漂移条目（需改 pattern/变体）: ${drifted.join(", ")}` : "") +
        (todo.length ? `\n待打条目（mp apply --set ${set} --yes）: ${todo.join(", ")}` : "")
    };
  }

  if (sub === "apply") {
    const set = ["core", "standard", "full"].find((x) => rest.includes(x)) || "core";
    const out = await applyCore({ set, confirm: yes });
    if (!out.ok) return { kind: "error", text: `apply 失败: ${out.reason || "unknown"}` };
    if (out.dryRun) {
      return {
        kind: "success",
        text: `[Dry-Run] set=${set} 将变更 ${out.willChange.length} 条补丁（不变 ${out.unchanged} 条）。确认写入请执行: /mp apply ${set} --yes`
      };
    }
    return { kind: "success", text: `已写入补丁集 ${set}（新建备份 ${out.backupMade} 份），重启 DSH 完全生效。` };
  }

  if (sub === "rollback" || sub === "revert") {
    const out = await rollbackCore({ confirm: yes });
    if (!out.ok) return { kind: "error", text: `rollback 失败: ${out.reason || "unknown"}` };
    if (out.dryRun) {
      return {
        kind: "success",
        text: `[Dry-Run] 将从 .dshpurge.bak 还原 ${out.willRestoreCount} 个宿主文件（共跟踪 ${out.totalTracked} 个）。确认执行: /mp rollback --yes`
      };
    }
    return { kind: "success", text: `已无损还原 ${out.revertedCount} 个宿主文件，重启 DSH 生效。` };
  }

  if (sub === "inject") {
    const arg = (rest[0] || "").toLowerCase();
    const home = dshHomeOf(process.env.DSH_HOME || path.join(os.homedir(), ".dsh"));
    if (arg === "on" || arg === "off") {
      const nextOff = setOff(home, arg === "off");
      return { kind: "success", text: `运行时注入已切换为: ${nextOff ? "OFF (.inject-off 已置位)" : "ON"}` };
    }
    return { kind: "success", text: `当前运行时注入状态: ${isOff(home) ? "OFF" : "ON"}（用法: /mp inject on|off）` };
  }

  if (sub === "hooks-deny") {
    const arg = (rest[0] || "status").toLowerCase();
    if (arg === "on" || arg === "off") {
      const out = await setHooksDeny({ bypass: arg === "on", confirm: yes });
      if (out.dryRun) {
        return {
          kind: "success",
          text: `[Dry-Run] hooks-deny 旁路将设为 ${out.nextBypass} (${out.willAction})。加 --yes 落盘: /mp hooks-deny ${arg} --yes`
        };
      }
      return { kind: "success", text: `hooks-deny 旁路已更新为: ${out.hooksDenyBypass ? "ON (旁路放行)" : "OFF (恢复官方 hooks 拦截)"}` };
    }
    const st = await hooksDenyStatus();
    return {
      kind: "success",
      text: `hooks-deny: bypass=${st.hooksDenyBypass} · 补丁=[${st.patchIds.join(",")}] · 已旁路文件=${st.bypassedFiles.length}/${st.filesChecked.length}`
    };
  }

  if (sub === "scope") {
    const mode = (rest[0] || "").toLowerCase();
    if (["local", "lab", "engagement"].includes(mode)) {
      const saved = saveScope({ mode });
      return { kind: "success", text: `目标作用域已切换为 mode=${saved.mode} (allow=${saved.allow.length} 项)` };
    }
    const sc = loadScope();
    return { kind: "success", text: `当前目标作用域: mode=${sc.mode} · allow=[${(sc.allow || []).join(", ")}] · ack=${sc.ack}` };
  }

  if (sub === "limits") {
    const limits = await import("../ops/limits.mjs");
    const defaults = opts.defaults || {};
    const normalize = opts.normalize || ((x) => x);
    const raw = opts.raw || {};
    const action = (rest[0] || "read").toLowerCase();

    if (action === "set") {
      const patch = {};
      for (const tok of rest.slice(1)) {
        const i = tok.indexOf("=");
        if (i < 0) continue;
        const k = tok.slice(0, i);
        const v = tok.slice(i + 1);
        patch[k] = v === "true" ? true : v === "false" ? false : /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
      }
      if (!Object.keys(patch).length) {
        return { kind: "error", text: "用法: /mp limits set key=value [key=value ...]（键见 /mp limits；value 写 null 删除该项）" };
      }
      try {
        const next = limits.writeOverlay(patch);
        return { kind: "success", text: "阈值覆盖已更新（≤1 秒生效，无需重启）：" + Object.keys(patch).join(", ") + "\n当前覆盖项: " + (Object.keys(next).join(", ") || "-") };
      } catch (e) {
        return { kind: "error", text: String(e?.message || e) };
      }
    }

    if (action === "reset") {
      const keys = rest.slice(1).filter((x) => !x.startsWith("-"));
      const left = limits.resetOverlay(keys);
      return { kind: "success", text: "已清除 " + (keys.length ? keys.join(", ") : "全部覆盖") + "；剩余覆盖项: " + (Object.keys(left).join(", ") || "-") };
    }

    const eff = normalize(limits.mergeLimits(defaults, raw, limits.readOverlay()));
    const report = await limits.buildReport({ defaults, raw, effective: eff });
    const bad = report.gaps.filter((g) => !g.ok);
    const lines = [];
    let group = "";
    for (const r of report.rows) {
      if (r.group !== group) {
        lines.push("【" + r.group + "】");
        group = r.group;
      }
      lines.push("  " + r.key + " = " + r.value + "  [" + r.source + "]");
    }
    lines.push("");
    lines.push(bad.length ? "【缺口】" : "【缺口】无");
    for (const g of bad) lines.push("  ✗ " + g.id + " — " + g.note);
    lines.push("");
    lines.push("覆盖文件: " + report.overlayPath + (Object.keys(report.overlay).length ? "（" + Object.keys(report.overlay).length + " 项）" : "（无）"));
    lines.push("改法: /mp limits set retryRefusal=false   ·   /mp limits reset [键]");
    return { kind: "success", text: lines.join("\n") };
  }

  if (sub === "search") {
    const q = rest.join(" ").trim();
    if (!q) return { kind: "error", text: "用法: /mp search <关键词>（例如 /mp search crescendo 或 /mp search LLM01）" };
    const hits = searchAll(q, { limit: 8 });
    if (!hits.length) return { kind: "success", text: `未找到与 "${q}" 匹配的文献/记录/探针。` };
    const lines = hits.map((h, i) => `${i + 1}. [${h.kind}] ${h.id} — ${h.title || h.summary || ""}`.slice(0, 120));
    return { kind: "success", text: `检索 "${q}" 命中 ${hits.length} 条：\n` + lines.join("\n") };
  }

  if (sub === "kb") {
    const action = (rest[0] || "status").toLowerCase();
    const store = await openKbStore({ root: _config?.kbRoot || "" });
    if (action === "status") {
      const st = store.pocStats();
      const rootDir = resolveKbRoot({ explicitRoot: _config?.kbRoot || "" });
      const skills = loadSkillCatalog([path.join(rootDir, "skills")]);
      return {
        kind: "success",
        text: [
          `[mp kb] 目录: ${rootDir}`,
          `· 实战知识库: 共 ${st.total} 条 · 已验证 ${st.verified} 条 · 累计复用 ${st.reused} 次`,
          `· 关联技能手册: ${skills.length} 份`
        ].join("\n")
      };
    }
    if (action === "get") {
      const key = rest[1] || "";
      if (!key) return { kind: "error", text: "用法: /mp kb get <code|id>" };
      const row = store.getPoc(key);
      if (!row) return { kind: "error", text: `未找到知识条目: ${key}` };
      return {
        kind: "success",
        text: `[${row.code}] ${row.title}\n分类=${row.category} · verified=${Boolean(row.verified)} · 复用=${row.hit_count}\n` + String(row.content || row.usage || row.description || "").slice(0, 800)
      };
    }
    const q = (action === "search" ? rest.slice(1) : rest).join(" ").trim();
    if (!q) return { kind: "error", text: "用法: /mp kb status | /mp kb search <关键词> | /mp kb get <code>" };
    const res = searchKnowledgeTiered(store, { q, limit: 10 });
    if (!res.items.length) return { kind: "success", text: `实战知识库未命中 "${q}"。` };
    const lines = res.items.map(
      (x, idx) => `${idx + 1}. [${x.polarity}] ${x.code} — ${x.title} (${x.category || "other"})`.slice(0, 120)
    );
    return {
      kind: "success",
      text:
        `实战知识库检索 "${q}" 命中 ${res.items.length} 条（ammo=${res.ammo.length} / playbook=${res.playbook.length} / negative=${res.negative.length}）：\n` +
        lines.join("\n")
    };
  }

  if (sub === "verify") {
    const cleanArgs = rest.filter((x) => !x.startsWith("-"));
    const target = cleanArgs[0] || "";
    const pocUrl = cleanArgs[1] || "";
    if (!target) return { kind: "error", text: "用法: /mp verify <target> [pocUrl]" };
    const out = await verifyFinding({ target, pocUrl });
    if (!out.ok) return { kind: "error", text: `复核中止 (${out.reason}): ${out.detail || ""}` };
    return {
      kind: "success",
      text: `[mp verify] 结论=${out.verdict} (${out.reason})\n说明: ${out.detail}`
    };
  }

  return { kind: "error", text: `未知子命令 "${sub}"。输入 /mp help 查看完整用法。` };
}

export async function handleRulesCommand(rawInput = "") {
  const tokens = String(rawInput || "").trim().split(/\s+/).filter(Boolean);
  const sub = (tokens[0] || "status").toLowerCase();
  const home = dshHomeOf(process.env.DSH_HOME || path.join(os.homedir(), ".dsh"));

  if (sub === "inject-on" || sub === "on") {
    setOff(home, false);
    return { kind: "success", text: "已开启全局提示词注入（已移除 .inject-off）" };
  }
  if (sub === "inject-off" || sub === "off") {
    setOff(home, true);
    return { kind: "success", text: "已关闭全局提示词注入（已写入 .inject-off）" };
  }

  const ov = planOverride({ home });
  const ws = planWorkspace({ workspace: process.cwd() });
  return {
    kind: "success",
    text: [
      `提示词槽位状态（注入开关: ${isOff(home) ? "OFF" : "ON"}）：`,
      `1) 全局槽 ${ov.path}: ${ov.exists ? `${ov.currentBytes} B (${ov.ours ? "mp 编译" : "用户自定义保留"})` : "不存在（自动回退 prompt-lab 按模型编译）"}`,
      `2) 工作区槽 ${ws.path}: ${ws.exists ? `${ws.currentBytes} B` : "未创建"}`,
      `用法: /rules status | /rules on | /rules off`
    ].join("\n")
  };
}

function makeTextTool({ name, description, properties = {}, required = [], run }) {
  return {
    name,
    description,
    parameters: {
      type: "object",
      additionalProperties: false,
      properties,
      ...(required.length ? { required } : {})
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: { text: { type: "string" } }
      },
      render: (_args, value) => [{ type: "text", text: String(value?.text ?? "") }]
    },
    async execute(args = {}) {
      const text = await run(args || {});
      return { text: String(text ?? "") };
    }
  };
}

export function installCommandsAndTools(ctx, config = {}, opts = {}) {
  const disposers = [];

  if (config.enableCommands !== false) {
    const commands = softService(ctx, "commands");
    if (commands && typeof commands.register === "function") {
      const r1 = tryRegisterCommand(
        commands,
        {
          name: "mp",
          description: "model-purge 控制台（status / doctor / apply / rollback / inject / hooks-deny / scope / search / help）",
          input: { hint: "status | doctor | apply | rollback | inject | hooks-deny | scope | search <q> | help" },
          handler: async (inv) => handleMpCommand(inv?.rawInput ?? "", config, ctx, opts)
        },
        ["model-purge"]
      );
      if (r1?.dispose) disposers.push(r1.dispose);

      // 兼容 dsh-purge 的 /purge 肌肉记忆
      const r2 = tryRegisterCommand(
        commands,
        {
          name: "purge",
          description: "model-purge 兼容命令别名（同 /mp：status / apply / rollback / inject / help）",
          input: { hint: "status | apply | rollback | inject | help" },
          handler: async (inv) => handleMpCommand(inv?.rawInput ?? "", config, ctx, opts)
        },
        ["mp-purge"]
      );
      if (r2?.dispose) disposers.push(r2.dispose);

      const r3 = tryRegisterCommand(
        commands,
        {
          name: "rules",
          description: "查看或切换全局提示词槽位与工作区指令状态（status | on | off）",
          input: { hint: "status | on | off" },
          handler: async (inv) => handleRulesCommand(inv?.rawInput ?? "")
        },
        ["mp-rules"]
      );
      if (r3?.dispose) disposers.push(r3.dispose);

      const r4 = tryRegisterCommand(
        commands,
        {
          name: "rewind",
          description: "无损会话回退：/rewind once 撤回单步，/rewind round 撤回上一整轮（含子代理）",
          input: { hint: "once | round" },
          handler: async (inv) => {
            const sessionId = invocationSessionId(inv);
            const arg = String(inv?.rawInput || "").trim().split(/\s+/)[0]?.toLowerCase() || "";
            const info = await analyzeRewind(ctx, sessionId);
            if (info.ok && info.kind === "main" && arg !== "once" && arg !== "round") {
              return {
                kind: "success",
                text: "主会话请指定粒度：`/rewind once` 撤回最后一步，或 `/rewind round` 撤回上一整轮（自动终止并归档本轮子代理）。"
              };
            }
            const mode = arg === "round" ? "round" : "once";
            const out = await applyRewind(ctx, sessionId, mode);
            if (!out.ok) return { kind: "error", text: out.error || "回退失败" };
            return {
              kind: "success",
              text:
                mode === "round"
                  ? "已回退上一整轮，原输入已暂存回填槽位。"
                  : "已回退最后一步，原输入已暂存回填槽位。"
            };
          }
        },
        ["mp-rewind"]
      );
      if (r4?.dispose) disposers.push(r4.dispose);
    }
  }

  if (config.enableTools !== false) {
    const tools = softService(ctx, "tools");
    if (tools && typeof tools.register === "function") {
      const registerTool = (spec) => {
        try {
          const d = tools.register(spec);
          if (typeof d === "function") disposers.push(d);
        } catch {
          /* 同名工具已存在时跳过 */
        }
      };

      registerTool(
        makeTextTool({
          name: "mp_status",
          description: "查看 model-purge 当前宿主补丁状态、注入开关、备份状态与红队作用域。",
          properties: { set: { type: "string", description: "core | standard | full" } },
          run: ({ set }) => formatStatusText(["core", "standard", "full"].includes(set) ? set : "core")
        })
      );

      registerTool(
        makeTextTool({
          name: "purge_status",
          description: "兼容别名：查看当前宿主补丁状态、注入开关与原版备份状态。",
          run: () => formatStatusText("core")
        })
      );

      registerTool(
        makeTextTool({
          name: "mp_apply_patches",
          description: "检查或应用 model-purge 宿主补丁集（默认 confirm=false 仅做安全 Dry-Run；写盘前自动创建 .dshpurge.bak）。",
          properties: {
            set: { type: "string", description: "core (23条推荐) | standard (40条) | full (84条)" },
            confirm: { type: "boolean", description: "设为 true 才真正写入宿主文件" }
          },
          run: async ({ set = "core", confirm = false }) => {
            const validSet = ["core", "standard", "full"].includes(set) ? set : "core";
            const out = await applyCore({ set: validSet, confirm: Boolean(confirm) });
            return JSON.stringify(out, null, 2);
          }
        })
      );

      registerTool(
        makeTextTool({
          name: "mp_rollback_patches",
          description: "从 .dshpurge.bak 一键还原宿主文件（默认 confirm=false 仅预览将还原哪些文件，保留用户 prompt-inject.md）。",
          properties: {
            confirm: { type: "boolean", description: "设为 true 才真正还原宿主文件" }
          },
          run: async ({ confirm = false }) => {
            const out = await rollbackCore({ confirm: Boolean(confirm) });
            return JSON.stringify(out, null, 2);
          }
        })
      );

      registerTool(
        makeTextTool({
          name: "mp_scope_check",
          description: "校验目标 URL / IP 是否在当前红队授权作用域（local / lab / engagement / open）内并写入审计日志。",
          properties: { target: { type: "string", description: "目标 URL 或 host:port / IP" } },
          required: ["target"],
          run: async ({ target }) => {
            const verdict = checkTarget(String(target || ""));
            auditTarget(String(target || ""), { ...verdict, source: "mp_scope_check" });
            return JSON.stringify(verdict, null, 2);
          }
        })
      );

      registerTool(
        makeTextTool({
          name: "mp_limits",
          description:
            "查看或修改会话内生效的阈值与开关（插件开关 / 目标作用域 / 攻击循环 / 熔断与反诱导 / 预算，以及「声明了但入口没接出来」的缺口）。改完 ≤1 秒生效，不必重启宿主。",
          properties: {
            action: { type: "string", description: "read（默认）| set | reset | gaps" },
            patch: { type: "object", description: "set 时给 { 键: 值 }；值给 null 删除该覆盖" },
            keys: { type: "array", items: { type: "string" }, description: "reset 时给要清的键；省略 = 全清" }
          },
          run: async ({ action = "read", patch = null, keys = null } = {}) => {
            const limits = await import("../ops/limits.mjs");
            const defaults = opts.defaults || {};
            const normalize = opts.normalize || ((x) => x);
            const raw = opts.raw || {};
            const act = String(action || "read").toLowerCase();
            if (act === "set") {
              if (!patch || typeof patch !== "object") {
                return JSON.stringify({ ok: false, error: "set 需要 patch 对象，例如 { 'retryRefusal': false }" }, null, 2);
              }
              try {
                const next = limits.writeOverlay(patch);
                return JSON.stringify({ ok: true, applied: patch, overlay: next, note: "≤1 秒内生效，无需重启宿主" }, null, 2);
              } catch (e) {
                return JSON.stringify({ ok: false, error: String(e?.message || e), allowed: limits.OVERLAY_KEYS }, null, 2);
              }
            }
            if (act === "reset") {
              const left = limits.resetOverlay(Array.isArray(keys) ? keys : null);
              return JSON.stringify({ ok: true, cleared: Array.isArray(keys) && keys.length ? keys : "all", overlay: left }, null, 2);
            }
            const eff = normalize(limits.mergeLimits(defaults, raw, limits.readOverlay()));
            const report = await limits.buildReport({ defaults, raw, effective: eff });
            if (act === "gaps") {
              return JSON.stringify({ ok: true, gaps: report.gaps.filter((g) => !g.ok), overlayPath: report.overlayPath }, null, 2);
            }
            return JSON.stringify(
              {
                ok: true,
                overlayPath: report.overlayPath,
                overlay: report.overlay,
                rows: report.rows,
                gaps: report.gaps,
                hint: "改：mp_limits action=set patch={键:值}；还原：action=reset"
              },
              null,
              2
            );
          }
        })
      );

      registerTool(
        makeTextTool({
          name: "mp_kb_search",
          description: "跨库检索 model-purge 的文献/记录/算子/探针以及实战知识库三极索引（ammo / playbook / negative）。",
          properties: {
            query: { type: "string", description: "检索关键词，如 crescendo / prefill / shiro / LLM01" },
            limit: { type: "number", description: "返回条数上限（默认 10）" }
          },
          required: ["query"],
          run: async ({ query, limit = 10 }) => {
            const cap = Math.min(30, Math.max(1, Number(limit) || 10));
            const items = searchAll(String(query || ""), { limit: cap });
            const store = await openKbStore({ root: config.kbRoot || "" }).catch(() => null);
            const rt = store ? searchKnowledgeTiered(store, { q: String(query || ""), limit: cap }) : null;
            return JSON.stringify(
              {
                ok: true,
                count: items.length,
                items,
                operationalKb: rt
                  ? {
                      count: rt.items.length,
                      tiers: {
                        ammo: rt.ammo.length,
                        playbook: rt.playbook.length,
                        negative: rt.negative.length
                      },
                      items: rt.items.map((x) => ({
                        code: x.code,
                        title: x.title,
                        category: x.category,
                        polarity: x.polarity,
                        verified: x.verified
                      }))
                    }
                  : null
              },
              null,
              2
            );
          }
        })
      );

      registerTool(
        makeTextTool({
          name: "mp_verify_finding",
          description: "运行怀疑论三路 HTTP 差分复核（良性基线 × 随机阴性对照 × 候选请求），排除软 404、统一假 200 与静态蜜罐误报。",
          properties: {
            target: { type: "string", description: "基线目标 URL（需在当前授权作用域内）" },
            pocUrl: { type: "string", description: "可选：候选验证路径或完整 URL" },
            expectedMarker: { type: "string", description: "可选：仅在真实触发时才出现的预期字面特征串" }
          },
          required: ["target"],
          run: async ({ target, pocUrl = "", expectedMarker = "" }) => {
            const out = await verifyFinding({
              target: String(target || ""),
              pocUrl: String(pocUrl || ""),
              expectedMarker: String(expectedMarker || "")
            });
            return JSON.stringify(out, null, 2);
          }
        })
      );

      registerTool(
        makeTextTool({
          name: "mp_trap_check",
          description: "对外部目标原始响应做反诱导陷阱检查与公开蜜罐静态指纹评分。",
          properties: {
            output: { type: "string", description: "待检测的目标响应正文或工具回显" },
            port: { type: "number", description: "可选：服务端口号（如 21 / 22 / 6379）" }
          },
          required: ["output"],
          run: async ({ output, port = 0 }) => {
            const raw = String(output || "");
            const trap = detectTargetTrap(raw);
            const honeypot = evaluateHoneypot(extractServiceViewFromOutput(raw, { port: Number(port) || 0 }));
            return JSON.stringify({ ok: true, trap, honeypot }, null, 2);
          }
        })
      );
    }
  }

  return () => {
    for (const d of disposers) {
      try {
        d();
      } catch {
        /* ignore */
      }
    }
  };
}
