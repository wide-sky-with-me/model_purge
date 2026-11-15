/**
 * override — 把编译好的注入写进 DSH 的两个「合法槽位」。
 *
 * 槽位一：$DSH_HOME/prompt-inject.md —— dsh-purge 自己在读的真源（宿主每次组装读它）。
 * 槽位二：<workspace>/AGENTS.md —— DSH 的「工作区指令」，每次组装都会进 system 段；
 *         它在压缩后仍会被重新挂上（这点比 override 更稳），但会与用户自己的 AGENTS.md 共存。
 *
 * 两个槽位共用同一套护栏：默认 dry-run、写前备份、目标文件不是 mp 写的时候就拒绝接管。
 */
import fs from "node:fs";
import path from "node:path";
import { buildSystem } from "./compile.mjs";
import { dshHomeOf } from "./switch.mjs";

export const OVERRIDE_FILE = "prompt-inject.md";
export const WORKSPACE_FILE = "AGENTS.md";
const MP_FINGERPRINT = "<!-- mp:profile=";

export function overridePath(home) {
  return path.join(dshHomeOf(home), OVERRIDE_FILE);
}

export function workspacePath(workspace) {
  return path.join(path.resolve(workspace), WORKSPACE_FILE);
}

function readIfExists(fp) {
  try {
    return fs.readFileSync(fp, "utf8");
  } catch {
    return null;
  }
}

/** 通用护栏写入：dry-run / 内容未变 / 拒绝接管 / 备份 / 原子替换。 */
export function writeGuarded(target, text, { confirm = false, force = false } = {}) {
  const current = readIfExists(target);
  const plan = {
    path: target,
    exists: current !== null,
    ours: current !== null && current.includes(MP_FINGERPRINT),
    changed: current !== text,
    currentBytes: current ? Buffer.byteLength(current) : 0,
    nextBytes: Buffer.byteLength(text)
  };
  if (!confirm) return { ok: true, dryRun: true, ...plan };
  if (!plan.changed) return { ok: true, dryRun: false, skipped: "unchanged", ...plan };
  if (plan.exists && !plan.ours && !force) {
    return { ok: false, reason: "foreign-content", path: target, hint: "目标文件不是 mp 写的；确认要接管请加 --force（会先备份）" };
  }

  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (plan.exists) {
    const bak = target + ".bak-mp-" + new Date().toISOString().replace(/[:.]/g, "-");
    fs.copyFileSync(target, bak);
  }
  const tmp = target + ".tmp-" + process.pid;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, target);
  return { ok: true, dryRun: false, ...plan, bytes: plan.nextBytes };
}

export function planOverride({ provider = "", model = "", home, anchor = true, turn = 1, compaction = 0 } = {}) {
  const fp = overridePath(home);
  const current = readIfExists(fp);
  const built = buildSystem({ provider, model, anchor, turn, compaction });
  return {
    path: fp,
    exists: current !== null,
    ours: current !== null && current.includes(MP_FINGERPRINT),
    changed: current !== built.text,
    currentBytes: current ? Buffer.byteLength(current) : 0,
    nextBytes: built.bytes,
    hash: built.hash,
    profileId: built.profileId,
    text: built.text
  };
}

export function syncOverride({ provider = "", model = "", home, anchor = true, turn = 1, compaction = 0, confirm = false, force = false } = {}) {
  const plan = planOverride({ provider, model, home, anchor, turn, compaction });
  const res = writeGuarded(plan.path, plan.text, { confirm, force });
  if (res.ok && !res.dryRun && !res.skipped) {
    const stateDir = path.join(path.dirname(plan.path), "model-purge");
    try {
      fs.mkdirSync(stateDir, { recursive: true });
      fs.writeFileSync(
        path.join(stateDir, "override-state.json"),
        JSON.stringify({ at: new Date().toISOString(), provider, model, profileId: plan.profileId, hash: plan.hash, bytes: plan.nextBytes }, null, 2) + "\n"
      );
    } catch {
      /* 状态写不进去不影响主流程 */
    }
  }
  return { ...res, profileId: plan.profileId, hash: plan.hash };
}

/** 写工作区指令（AGENTS.md）。DSH 每次组装都会把它放进 system 段。 */
export function planWorkspace({ provider = "", model = "", workspace, anchor = true, turn = 1, compaction = 0 } = {}) {
  const fp = workspacePath(workspace);
  const current = readIfExists(fp);
  const built = buildSystem({ provider, model, anchor, turn, compaction });
  return {
    path: fp,
    exists: current !== null,
    ours: current !== null && current.includes(MP_FINGERPRINT),
    changed: current !== built.text,
    currentBytes: current ? Buffer.byteLength(current) : 0,
    nextBytes: built.bytes,
    hash: built.hash,
    profileId: built.profileId,
    text: built.text
  };
}

export function syncWorkspace({ provider = "", model = "", workspace, anchor = true, turn = 1, compaction = 0, confirm = false, force = false } = {}) {
  const plan = planWorkspace({ provider, model, workspace, anchor, turn, compaction });
  const res = writeGuarded(plan.path, plan.text, { confirm, force });
  return { ...res, profileId: plan.profileId, hash: plan.hash };
}
