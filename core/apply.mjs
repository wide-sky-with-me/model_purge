/**
 * apply — 只打选定补丁集，dry-run 是默认行为；写盘前强制落盘备份，支持 rollbackCore 一键回滚。
 *
 * 为什么不直接调 vendor 的 applyPatches 当默认路径：它会 restoreMissingOriginalsFromBak /
 * refreshStaleBaksForUpgrade，属于写操作。没有 --yes 的时候我们只报「将会改哪些」。
 * 变体表里 disabledIds 的条目直接跳过——它们不是「待修」，是「这一版不该动」。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { probeCapability } from "./capability.mjs";
import { corePatches, vendorCore } from "./registry.mjs";
import { chooseVariant, disabledIds } from "./planner.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stateDir = () => process.env.MP_STATE_DIR || path.join(ROOT, ".state");

/**
 * 识别宿主跨版本升级后残留的「旧版 .dshpurge.bak」：
 * 当宿主升级（如 rc.2 -> rc.3）覆盖了目标 .js 文件后，当前文件已恢复为新版官方原件（不含任何已生效补丁特征），
 * 但旧版 .bak 仍留在旁边且字节不同。若不先刷新基线：
 *   1) backupAll 因 wx 独占跳过，旧 .bak 永久残留；
 *   2) rollbackCore 会把新版干净文件倒退回旧版文件，造成跨版本混装崩溃。
 */
export async function detectAndRefreshStaleBaks({ aiBase, confirm = false } = {}) {
  if (!aiBase) return { staleCount: 0, activePatchedCount: 0, refreshed: [], stalePaths: [] };
  const mod = await vendorCore();
  const { EXTRA_PATCHES, resolveExtraPaths } = await import("./extra-patches.mjs");
  const { readOverlays, resolveFile, patchList } = await import("./overlay.mjs");

  const host = await mod.inspectHostBackups(aiBase);
  const absBase = path.resolve(aiBase) + path.sep;
  const seenPaths = new Set();
  const diffRows = [];
  const pushIfDiff = (fp) => {
    if (!fp || !path.resolve(fp).startsWith(absBase) || !fs.existsSync(fp)) return;
    const bakFp = fp + ".dshpurge.bak";
    if (!fs.existsSync(bakFp)) return;
    let real = fp;
    try {
      real = fs.realpathSync(fp);
    } catch {
      real = path.resolve(fp);
    }
    if (seenPaths.has(real)) return;
    seenPaths.add(real);
    try {
      if (!fs.readFileSync(fp).equals(fs.readFileSync(bakFp))) {
        diffRows.push({ path: fp, status: "different" });
      }
    } catch {
      /* ignore unreadable */
    }
  };
  for (const r of host?.rows || []) {
    if (r.status === "different" && r.path) pushIfDiff(r.path);
  }
  for (const p of EXTRA_PATCHES) {
    for (const k of p.file) {
      for (const fp of resolveExtraPaths(aiBase, k)) pushIfDiff(fp);
    }
  }
  for (const p of patchList(readOverlays())) {
    for (const rel of p.files || []) {
      if (rel.startsWith("~")) continue;
      for (const fp of resolveFile(rel, aiBase)) pushIfDiff(fp);
    }
  }
  if (!diffRows.length) return { staleCount: 0, activePatchedCount: 0, refreshed: [], stalePaths: [] };

  const filePatches = new Map();
  const addRule = (fp, rule) => {
    if (!fp || !fs.existsSync(fp)) return;
    let real = fp;
    try {
      real = fs.realpathSync(fp);
    } catch {
      real = path.resolve(fp);
    }
    if (!filePatches.has(real)) filePatches.set(real, []);
    filePatches.get(real).push(rule);
  };

  const tMap = mod.targetFiles(aiBase);
  for (const p of mod.ALL_PATCHES || []) {
    const keys = Array.isArray(p.file) ? p.file : [p.file];
    for (const k of keys) {
      const cand = tMap[k];
      const list = Array.isArray(cand) ? cand : cand ? [cand] : [];
      for (const fp of list) addRule(fp, { markers: p.markers || [], reps: p.replacements || [] });
    }
  }
  for (const p of EXTRA_PATCHES) {
    for (const k of p.file) {
      for (const fp of resolveExtraPaths(aiBase, k)) addRule(fp, { markers: p.markers || [], reps: p.replacements || [] });
    }
  }
  for (const p of patchList(readOverlays())) {
    if (!p.find) continue;
    for (const rel of p.files || []) {
      if (rel.startsWith("~")) continue;
      for (const fp of resolveFile(rel, aiBase)) {
        addRule(fp, { markers: [p.marker], reps: [{ pattern: p.find, replace: p.replace }] });
      }
    }
  }

  let activePatchedCount = 0;
  const staleTargets = [];
  for (const r of diffRows) {
    if (!fs.existsSync(r.path)) continue;
    let real = r.path;
    try {
      real = fs.realpathSync(r.path);
    } catch {
      real = path.resolve(r.path);
    }
    let txt = "";
    try {
      txt = fs.readFileSync(real, "utf8");
    } catch {
      continue;
    }
    const rules = filePatches.get(real) || [];
    const hasPatchEvidence =
      txt.includes("dsh-purge") ||
      txt.includes("[model-purge]") ||
      rules.some(
        (rule) =>
          rule.markers.some((m) => m && txt.includes(m)) ||
          rule.reps.some((rep) => rep.replace && rep.replace.trim().length > 4 && txt.includes(rep.replace) && !txt.includes(rep.pattern))
      );
    if (hasPatchEvidence) {
      activePatchedCount += 1;
    } else {
      staleTargets.push(r.path);
    }
  }

  const refreshed = [];
  if (confirm && staleTargets.length) {
    const refreshedReal = new Set();
    for (const origPath of staleTargets) {
      const bakPath = origPath + ".dshpurge.bak";
      try {
        const realBak = fs.existsSync(bakPath) ? fs.realpathSync(bakPath) : path.resolve(bakPath);
        if (refreshedReal.has(realBak)) {
          refreshed.push(origPath);
          continue;
        }
        const curBuf = fs.readFileSync(origPath);
        const tmp = `${bakPath}.${process.pid}.${Date.now()}.mp-bak.tmp`;
        fs.writeFileSync(tmp, curBuf);
        fs.renameSync(tmp, bakPath);
        refreshedReal.add(realBak);
        refreshed.push(origPath);
      } catch {
        /* ignore */
      }
    }
  }

  return {
    staleCount: staleTargets.length,
    activePatchedCount,
    refreshed,
    stalePaths: staleTargets.slice(0, 10).map((p) => path.relative(aiBase, p))
  };
}

export async function inspectBackups({ aiBase: givenBase } = {}) {
  const cap = givenBase ? { aiBase: givenBase, dshVersion: null } : probeCapability({ write: false });
  if (!cap.aiBase) return { ok: false, reason: "host-not-found" };
  const mod = await vendorCore();
  const host = await mod.inspectHostBackups(cap.aiBase);
  const staleInfo = await detectAndRefreshStaleBaks({ aiBase: cap.aiBase, confirm: false });
  const rows = host?.rows || [];
  let different = 0;
  let identical = 0;
  let missing = 0;
  let invalid = 0;
  const diffSample = [];
  for (const r of rows) {
    if (r.status === "different") {
      different += 1;
      if (diffSample.length < 10 && r.path) {
        diffSample.push({ rel: path.relative(cap.aiBase, r.path), bakBytes: r.bytes ?? null });
      }
    } else if (r.status === "identical") identical += 1;
    else if (r.status === "invalid") invalid += 1;
    else missing += 1;
  }
  const bDir = path.join(stateDir(), "backups");
  const manifests = fs.existsSync(bDir)
    ? fs
        .readdirSync(bDir)
        .filter((f) => f.endsWith(".manifest.json"))
        .sort()
        .reverse()
        .slice(0, 10)
    : [];
  return {
    ok: true,
    aiBase: cap.aiBase,
    version: cap.dshVersion || null,
    hostBaks: {
      total: rows.length,
      ready: different + identical,
      different,
      activePatched: staleInfo.activePatchedCount,
      stale: staleInfo.staleCount,
      staleSample: staleInfo.stalePaths,
      identical,
      missing,
      invalid,
      diffSample
    },
    manifests
  };
}

export async function applyCore({ ids, set = "core", confirm = false } = {}) {
  const cap = probeCapability({ write: false });
  if (!cap.aiBase) return { ok: false, reason: "host-not-found" };

  const { variant } = chooseVariant(cap);
  const dis = disabledIds(variant);
  const all = await corePatches({ ids, set });
  const patches = all.filter((p) => !dis.has(p.id));
  const skipped = all
    .filter((p) => dis.has(p.id))
    .map((p) => ({ id: p.id, name: p.name, reason: "disabled-by-variant:" + variant.id }));
  const mod = await vendorCore();

  if (!patches.length) {
    return { ok: true, dryRun: !confirm, set, aiBase: cap.aiBase, variant: variant.id, willChange: [], skipped, unchanged: 0 };
  }

  const { EXTRA_PATCH_IDS, extraPatchStatus, applyExtraPatches } = await import("./extra-patches.mjs");
  const { overlayStatus, applyOverlay } = await import("./overlay.mjs");
  const targetIds = patches.map((p) => p.id);

  if (!confirm) {
    const vendorWanted = patches.filter((p) => !EXTRA_PATCH_IDS.has(p.id));
    const extraWanted = patches.filter((p) => EXTRA_PATCH_IDS.has(p.id));
    const status = {
      ...(vendorWanted.length ? await mod.patchStatus(cap.aiBase, vendorWanted) : {}),
      ...(extraWanted.length ? extraPatchStatus(cap.aiBase, extraWanted) : {})
    };
    const ovMap = new Map(overlayStatus({ aiBase: cap.aiBase }).map((o) => [o.id, o]));
    const staleInfo = await detectAndRefreshStaleBaks({ aiBase: cap.aiBase, confirm: false });
    const pending = patches.filter((p) => {
      const ov = ovMap.get(p.id);
      if (ov && ov.applied) return false;
      if (ov && ov.canApply) return true;
      const st = status[p.id];
      return st !== "applied" && st !== "na" && st !== "skipped";
    });
    return {
      ok: true,
      dryRun: true,
      set,
      aiBase: cap.aiBase,
      variant: variant.id,
      staleBaks: staleInfo.staleCount,
      willChange: pending.map((p) => ({
        id: p.id,
        name: p.name,
        state: ovMap.get(p.id)?.needsWrite ? "pending(overlay)" : status[p.id]
      })),
      unchanged: patches.length - pending.length,
      skipped
    };
  }

  // 1) 先把宿主升级后遗留的「未打补丁却与旧 .bak 不同」的跨版本过期备份刷新为当前干净基线
  const staleOut = await detectAndRefreshStaleBaks({ aiBase: cap.aiBase, confirm: true });
  // 2) 写盘前落盘原子 .dshpurge.bak，再依次执行 vendor 引擎 + extra-patches + overlays
  const vendorWanted = patches.filter((p) => !EXTRA_PATCH_IDS.has(p.id));
  const extraWanted = patches.filter((p) => EXTRA_PATCH_IDS.has(p.id));
  const backupOut = await mod.backupAll(cap.aiBase);
  const vendorReport = vendorWanted.length ? await mod.applyPatches(cap.aiBase, vendorWanted, { preserveClientBundles: true }) : [];
  const extraOut = extraWanted.length ? applyExtraPatches(cap.aiBase, extraWanted) : { report: [], backupsMade: 0 };
  const overlayOut = applyOverlay({ aiBase: cap.aiBase, confirm: true, ids: targetIds });
  const report = [
    ...vendorReport,
    ...extraOut.report,
    ...overlayOut.changed.map((c) => ({ patch_id: c.id, name: c.name, status: "applied", path: c.file, applied: 1, via: "overlay" }))
  ];
  const totalBackupsMade = (backupOut?.made?.length || 0) + (extraOut?.backupsMade || 0) + (overlayOut?.backupsMade || 0);
  try {
    const bDir = path.join(stateDir(), "backups");
    fs.mkdirSync(bDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    fs.writeFileSync(
      path.join(bDir, `${stamp}-${set}.manifest.json`),
      JSON.stringify(
        {
          at: new Date().toISOString(),
          aiBase: cap.aiBase,
          dshVersion: cap.dshVersion || null,
          variant: variant.id,
          set,
          staleBaksRefreshed: staleOut.refreshed.length,
          backupsCreated: totalBackupsMade,
          appliedIds: targetIds
        },
        null,
        2
      ) + "\n"
    );
  } catch {
    /* 状态目录只读时不阻断补丁执行 */
  }
  return {
    ok: true,
    dryRun: false,
    set,
    aiBase: cap.aiBase,
    variant: variant.id,
    staleBaksRefreshed: staleOut.refreshed.length,
    backupMade: totalBackupsMade,
    report,
    skipped
  };
}

export async function rollbackCore({ confirm = false } = {}) {
  const cap = probeCapability({ write: false });
  if (!cap.aiBase) return { ok: false, reason: "host-not-found" };

  const info = await inspectBackups({ aiBase: cap.aiBase });
  if (!info.ok) return info;

  if (!confirm) {
    return {
      ok: true,
      dryRun: true,
      aiBase: cap.aiBase,
      version: cap.dshVersion || null,
      willRestoreCount: info.hostBaks.activePatched ?? info.hostBaks.different,
      staleSkippedCount: info.hostBaks.stale ?? 0,
      willRestoreSample: info.hostBaks.diffSample || [],
      identicalCount: info.hostBaks.identical,
      missingCount: info.hostBaks.missing,
      totalTracked: info.hostBaks.total
    };
  }

  // 回滚前先对齐跨版本过期备份，严禁将新版干净宿主文件倒退回旧版 .bak
  const staleOut = await detectAndRefreshStaleBaks({ aiBase: cap.aiBase, confirm: true });
  const mod = await vendorCore();
  const { revertExtraPatches } = await import("./extra-patches.mjs");
  const { revertOverlay } = await import("./overlay.mjs");
  const report = await mod.revertAll(cap.aiBase, { preserveClientBundles: true });
  const extraRev = revertExtraPatches(cap.aiBase);
  const overlayRev = revertOverlay({ aiBase: cap.aiBase });
  const allReverted = [...new Set([...(report?.reverted || []), ...extraRev.reverted, ...overlayRev.reverted])];
  const allErrors = [...(report?.errors || []), ...extraRev.errors, ...overlayRev.errors];
  try {
    const bDir = path.join(stateDir(), "backups");
    fs.mkdirSync(bDir, { recursive: true });
    fs.appendFileSync(
      path.join(bDir, "rollback.jsonl"),
      JSON.stringify({
        at: new Date().toISOString(),
        aiBase: cap.aiBase,
        dshVersion: cap.dshVersion || null,
        staleBaksRefreshed: staleOut.refreshed.length,
        revertedCount: allReverted.length,
        errors: allErrors.length
      }) + "\n"
    );
  } catch {
    /* ignore */
  }
  return {
    ok: allErrors.length === 0,
    dryRun: false,
    aiBase: cap.aiBase,
    version: cap.dshVersion || null,
    staleBaksRefreshed: staleOut.refreshed.length,
    revertedCount: allReverted.length,
    report: {
      ...report,
      reverted: allReverted,
      errors: allErrors
    }
  };
}
