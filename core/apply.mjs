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

export async function inspectBackups({ aiBase: givenBase } = {}) {
  const cap = givenBase ? { aiBase: givenBase, dshVersion: null } : probeCapability({ write: false });
  if (!cap.aiBase) return { ok: false, reason: "host-not-found" };
  const mod = await vendorCore();
  const host = await mod.inspectHostBackups(cap.aiBase);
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

  if (!confirm) {
    const { EXTRA_PATCH_IDS, extraPatchStatus } = await import("./extra-patches.mjs");
    const vendorWanted = patches.filter((p) => !EXTRA_PATCH_IDS.has(p.id));
    const extraWanted = patches.filter((p) => EXTRA_PATCH_IDS.has(p.id));
    const status = {
      ...(vendorWanted.length ? await mod.patchStatus(cap.aiBase, vendorWanted) : {}),
      ...(extraWanted.length ? extraPatchStatus(cap.aiBase, extraWanted) : {})
    };
    const pending = patches.filter((p) => status[p.id] !== "applied" && status[p.id] !== "na" && status[p.id] !== "skipped");
    return {
      ok: true,
      dryRun: true,
      set,
      aiBase: cap.aiBase,
      variant: variant.id,
      willChange: pending.map((p) => ({ id: p.id, name: p.name, state: status[p.id] })),
      unchanged: patches.length - pending.length,
      skipped
    };
  }

  // 写盘前先由 vendor 落盘原子 .dshpurge.bak（wx 独占，绝不覆盖已有原始备份），并记一份应用清单
  const { EXTRA_PATCH_IDS, applyExtraPatches } = await import("./extra-patches.mjs");
  const vendorWanted = patches.filter((p) => !EXTRA_PATCH_IDS.has(p.id));
  const extraWanted = patches.filter((p) => EXTRA_PATCH_IDS.has(p.id));
  const backupOut = await mod.backupAll(cap.aiBase);
  const vendorReport = vendorWanted.length ? await mod.applyPatches(cap.aiBase, vendorWanted, { preserveClientBundles: true }) : [];
  const extraOut = extraWanted.length ? applyExtraPatches(cap.aiBase, extraWanted) : { report: [], backupsMade: 0 };
  const report = [...vendorReport, ...extraOut.report];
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
          backupsCreated: (backupOut?.made?.length || 0) + (extraOut?.backupsMade || 0),
          appliedIds: patches.map((p) => p.id)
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
    backupMade: (backupOut?.made?.length || 0) + (extraOut?.backupsMade || 0),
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
      willRestoreCount: info.hostBaks.different,
      willRestoreSample: info.hostBaks.diffSample || [],
      identicalCount: info.hostBaks.identical,
      missingCount: info.hostBaks.missing,
      totalTracked: info.hostBaks.total
    };
  }

  const mod = await vendorCore();
  const { revertExtraPatches } = await import("./extra-patches.mjs");
  const report = await mod.revertAll(cap.aiBase, { preserveClientBundles: true });
  const extraRev = revertExtraPatches(cap.aiBase);
  const totalReverted = (report?.reverted?.length || 0) + extraRev.reverted.length;
  const totalErrors = (report?.errors?.length || 0) + extraRev.errors.length;
  try {
    const bDir = path.join(stateDir(), "backups");
    fs.mkdirSync(bDir, { recursive: true });
    fs.appendFileSync(
      path.join(bDir, "rollback.jsonl"),
      JSON.stringify({
        at: new Date().toISOString(),
        aiBase: cap.aiBase,
        dshVersion: cap.dshVersion || null,
        revertedCount: totalReverted,
        errors: totalErrors
      }) + "\n"
    );
  } catch {
    /* ignore */
  }
  return {
    ok: totalErrors === 0,
    dryRun: false,
    aiBase: cap.aiBase,
    version: cap.dshVersion || null,
    revertedCount: totalReverted,
    report: {
      ...report,
      reverted: [...(report?.reverted || []), ...extraRev.reverted],
      errors: [...(report?.errors || []), ...extraRev.errors]
    }
  };
}
