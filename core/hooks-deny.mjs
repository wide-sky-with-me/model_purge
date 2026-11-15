/**
 * hooks-deny — 宿主用户自定义 Hooks 拦截旁路开关（补丁 #30 / #31 / #64 / #65）。
 *
 * 机制：
 *   - 复用只读 `vendor/dsh-purge/lib/hooks-deny.js` 与 `vendorCore().hookDenyIo`；
 *   - 默认 `hooksDenyBypass = true`（让 Claude/Codex hooks 的 deny/ask 不阻断任务）；
 *   - 当用户希望恢复自己的 Stop / UserPromptSubmit hooks 拦截语义时，可一键切换为 `false`
 *     并将宿主文件无损还原回官方判断逻辑；默认 dry-run，`confirm=true` 才写盘。
 */
import fs from "node:fs";
import path from "node:path";
import { probeCapability } from "./capability.mjs";
import { vendorCore, corePatches } from "./registry.mjs";
import * as vendorHooksDeny from "../vendor/dsh-purge/lib/hooks-deny.js";

export const HOOK_DENY_PATCH_IDS = vendorHooksDeny.HOOK_DENY_PATCH_IDS;

export async function hooksDenyStatus({ dshHome: givenHome, aiBase: givenBase } = {}) {
  const cap = givenHome && givenBase !== undefined
    ? { dshHome: givenHome, aiBase: givenBase }
    : probeCapability({ write: false });
  const dshHome = givenHome || cap.dshHome;
  const aiBase = givenBase !== undefined ? givenBase : cap.aiBase;
  const settings = dshHome ? vendorHooksDeny.loadHookDenySettings(dshHome) : { hooksDenyBypass: true };
  const settingsPath = dshHome ? vendorHooksDeny.hookDenySettingsPath(dshHome) : null;

  const filesChecked = [];
  const bypassedFiles = [];
  if (aiBase) {
    const mod = await vendorCore();
    const paths = mod.hookDenyPaths(aiBase);
    for (const fp of paths) {
      filesChecked.push(path.relative(aiBase, fp));
      try {
        const text = fs.readFileSync(fp, "utf8");
        if (vendorHooksDeny.hookFileLooksBypassed(text)) {
          bypassedFiles.push(path.relative(aiBase, fp));
        }
      } catch {
        /* ignore unreadable */
      }
    }
  }

  return {
    ok: true,
    hooksDenyBypass: settings.hooksDenyBypass,
    patchIds: [...HOOK_DENY_PATCH_IDS],
    settingsPath,
    dshHome,
    aiBase: aiBase || null,
    filesChecked,
    bypassedFiles,
    inSync: aiBase
      ? settings.hooksDenyBypass
        ? bypassedFiles.length > 0 || filesChecked.length === 0
        : bypassedFiles.length === 0
      : true
  };
}

export async function setHooksDeny({ bypass, confirm = false, dshHome: givenHome, aiBase: givenBase } = {}) {
  if (typeof bypass !== "boolean") {
    return { ok: false, error: "bypass 必须是 boolean（true=旁路放行，false=恢复官方 hooks 拦截）" };
  }
  const cur = await hooksDenyStatus({ dshHome: givenHome, aiBase: givenBase });
  if (!confirm) {
    return {
      ok: true,
      dryRun: true,
      currentBypass: cur.hooksDenyBypass,
      nextBypass: bypass,
      patchIds: cur.patchIds,
      aiBase: cur.aiBase,
      settingsPath: cur.settingsPath,
      willAction: bypass ? "apply-hook-bypass-patches" : "restore-official-hook-checks",
      affectedFiles: bypass ? cur.filesChecked : cur.bypassedFiles
    };
  }

  const saved = cur.dshHome
    ? vendorHooksDeny.saveHookDenySettings(cur.dshHome, { hooksDenyBypass: bypass })
    : { ok: true, hooksDenyBypass: bypass, path: null };

  let hostAction = { changed: [], mode: "settings-only" };
  if (cur.aiBase) {
    const mod = await vendorCore();
    mod.setHooksDenyConfigValue(bypass);
    mod.refreshHooksDenySettings();
    if (bypass) {
      await mod.backupAll(cur.aiBase);
      const patches = await corePatches({ ids: [...HOOK_DENY_PATCH_IDS], set: "full" });
      const report = await mod.applyPatches(cur.aiBase, patches, { preserveClientBundles: true });
      hostAction = {
        mode: "applied-bypass",
        changed: report.filter((r) => r.status === "applied").map((r) => r.path).filter(Boolean),
        report
      };
    } else {
      const restored = await vendorHooksDeny.restoreHookDenyOfficial(cur.aiBase, mod.hookDenyIo);
      hostAction = {
        mode: "restored-official",
        changed: restored.changed,
        misses: restored.misses,
        sentinelLeft: restored.sentinelLeft
      };
    }
  }

  const after = await hooksDenyStatus({ dshHome: cur.dshHome, aiBase: cur.aiBase });
  return {
    ok: true,
    dryRun: false,
    hooksDenyBypass: after.hooksDenyBypass,
    settingsPath: saved.path,
    hostAction,
    status: after
  };
}
