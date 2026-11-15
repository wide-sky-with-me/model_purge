#!/usr/bin/env node
/**
 * gen-sets — 从 vendor 的 82 条补丁生成可选集合。
 *
 * core      : 手工维护的 23 条（core/core-set.json），只放「决定模型服不服」的补丁
 * standard   : core + 影响模型行为与工具话术的 17 条（不含桌面/OAuth/兼容类）
 * full       : vendor 全量 82 条 —— 与 dsh-purge 默认行为对齐
 *
 * 分组只是便于在 doctor / 控制台里阅读，不参与应用逻辑。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ALL_PATCHES } from "../vendor/dsh-purge/lib/core.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "core", "sets");
fs.mkdirSync(OUT, { recursive: true });

const groupOf = (name) => {
  if (/DESKTOP/.test(name)) return "desktop";
  if (/OAUTH|ANTHROPIC/.test(name)) return "oauth";
  if (/REWIND/.test(name)) return "rewind";
  if (/HOOKS/.test(name)) return "hooks";
  if (/SESSION|QUEUE|STEER|FOLLOWUP/.test(name)) return "session";
  if (/UPDATE|HANDOFF/.test(name)) return "update";
  if (/PRESET|LIANGSHEN|IDENTITY|PERSONA|SCOPE_INTRO|WORKSPACE_CONTEXT|REPLACEMENT|MINIMAL_PERSONA/.test(name)) return "identity";
  if (/PROMPT|ASSEMBLE|MESSAGES_SYSTEM|OVERLAY|RENDER_GUARD|SYSTEM_NODES|SYSTEM_ROLE/.test(name)) return "inject";
  if (/APPROVAL|SANDBOX|ESCALATION|FS_|SUBAGENT|TOOL_|OFFICIAL_|PLAN_MODE|BASH_|READ_CAPS|CAPS|TIMEOUT|PRUNER|REMINDER/.test(name)) return "gate";
  return "misc";
};

const riskOf = (group) =>
  group === "misc" || group === "update" || group === "oauth" ? "medium" : group === "desktop" || group === "rewind" ? "medium" : "low";

const all = ALL_PATCHES.map((p) => ({
  id: p.id,
  group: groupOf(p.name),
  risk: riskOf(groupOf(p.name)),
  name: p.name
}));

const full = {
  version: 1,
  id: "full",
  budget: all.length,
  note: "vendor 全量 82 条：与 dsh-purge 默认行为一致。桌面/OAuth/兼容类都在里面，升级后 drift 面积最大。",
  patches: all
};
fs.writeFileSync(path.join(OUT, "full.json"), JSON.stringify(full, null, 2) + "\n");

const core = JSON.parse(fs.readFileSync(path.join(ROOT, "core", "core-set.json"), "utf8"));
const coreIds = core.patches.map((p) => p.id);
const extras = {
  1: "工作区上下文开场句（identity）",
  2: "替换版工作区上下文（identity）",
  3: "scope 开场句（identity）",
  5: "审批 never 句式（gate）",
  10: "审批默认 never（gate）",
  34: "沙箱提示中性化（gate）",
  35: "升级永不拒绝（gate）",
  63: "plan 模式中性化（gate）",
  64: "hooks stop 改向中性化（hooks）",
  65: "hooks prestep 拒绝中性化（hooks）",
  76: "preset 无限制身份剥离（identity）",
  70: "preset shell 网络（identity）",
  73: "preset bash 镜像行（identity）",
  71: "liangshen 身份行（identity）",
  54: "deliverable 禁句（inject）",
  57: "deepseek system role（inject）",
  88: "hung prompt 严格 needle（inject）"
};
const standardPatches = [
  ...core.patches,
  ...Object.entries(extras).map(([id, why]) => {
    const p = all.find((x) => x.id === Number(id));
    return { id: Number(id), group: p.group, risk: "low", why };
  })
];
fs.writeFileSync(path.join(OUT, "standard.json"), JSON.stringify({
  version: 1,
  id: "standard",
  budget: standardPatches.length,
  note: "core + 17 条影响模型行为/工具话术的补丁；不含桌面、OAuth、rewind 与兼容类。",
  patches: standardPatches
}, null, 2) + "\n");

console.log("full:", all.length, "standard:", standardPatches.length, "core:", coreIds.length);
console.log("groups:", Object.entries(all.reduce((a, p) => ((a[p.group] = (a[p.group] || 0) + 1), a), {})).map(([k, v]) => k + "=" + v).join(" "));
