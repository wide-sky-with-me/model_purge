/**
 * doctor — 三态判定：applied / drifted / target-missing，外加 variant 关掉的条目标记。
 *
 * 输出同时写 .state/doctor.json，供 CI 与后续 apply 复用。
 * 退出码：0 全部 applied 或 na；1 有 drifted / missing；2 连宿主都没找到。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { probeCapability } from "./capability.mjs";
import { corePatches, vendorCore, vendorPin, readCoreSet } from "./registry.mjs";
import { chooseVariant, disabledIds } from "./planner.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const STATE_MAP = {
  applied: "applied",
  pending: "drifted",
  unmatched: "drifted-hard",
  skipped: "partial",
  missing_file: "target-missing",
  na: "not-applicable"
};

export async function runDoctor({ ids, set = "core", write = true } = {}) {
  const cap = probeCapability({ write });
  const pin = vendorPin();
  const report = {
    generatedAt: new Date().toISOString(),
    host: {
      aiBase: cap.aiBase,
      dshVersion: cap.dshVersion,
      layout: cap.layout,
      dshHome: cap.dshHome,
      installs: cap.installs,
      injectionOff: cap.injection.off
    },
    vendor: pin && { version: pin.upstreamVersion, commit: pin.commit?.slice(0, 8), patches: pin.patchCount },
    variant: null,
    rows: [],
    summary: {}
  };

  if (!cap.aiBase) {
    report.summary = { ok: false, reason: "host-not-found" };
    if (write) save(report);
    return report;
  }

  const { variant, fallback } = chooseVariant(cap);
  report.variant = { id: variant.id, fallback, disabled: [...disabledIds(variant)] };
  const dis = disabledIds(variant);

  const patches = await corePatches({ ids, set });
  const mod = await vendorCore();
  const { EXTRA_PATCH_IDS, extraPatchStatus } = await import("./extra-patches.mjs");
  const vendorWanted = patches.filter((p) => !EXTRA_PATCH_IDS.has(p.id));
  const extraWanted = patches.filter((p) => EXTRA_PATCH_IDS.has(p.id));
  const status = {
    ...(vendorWanted.length ? await mod.patchStatus(cap.aiBase, vendorWanted) : {}),
    ...(extraWanted.length ? extraPatchStatus(cap.aiBase, extraWanted) : {})
  };

  // 叠加层：等价改动已生效但 vendor 模式失配的，按 overlay 证据记为 applied
  const { overlayStatus } = await import("./overlay.mjs");
  const overlay = new Map(overlayStatus({ aiBase: cap.aiBase }).map((o) => [o.id, o]));

  for (const p of patches) {
    const raw = p.missing ? "missing-in-vendor" : status[p.id] || "unknown";
    let mapped = dis.has(p.id) ? "disabled-by-variant" : STATE_MAP[raw] || raw;
    const ov = overlay.get(p.id);
    if (ov && ov.applied && (mapped === "drifted" || mapped === "drifted-hard" || mapped === "partial")) {
      mapped = "applied";
    }
    report.rows.push({
      id: p.id,
      name: p.name,
      group: p.group,
      risk: p.risk,
      state: mapped,
      raw,
      why: p.why
    });
  }

  const count = (s) => report.rows.filter((r) => r.state === s).length;
  report.summary = {
    ok: count("drifted") + count("drifted-hard") + count("target-missing") + count("missing-in-vendor") === 0,
    total: report.rows.length,
    applied: count("applied"),
    drifted: count("drifted") + count("drifted-hard"),
    missing: count("target-missing") + count("missing-in-vendor"),
    disabled: count("disabled-by-variant"),
    partial: count("partial"),
    na: count("not-applicable"),
    set,
    budget: readCoreSet(set).budget,
    needles: Object.fromEntries(Object.entries(cap.needles).map(([k, v]) => [k, v.length]))
  };
  if (write) save(report);
  return report;
}

function save(report) {
  const dir = path.join(ROOT, ".state");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "doctor.json"), JSON.stringify(report, null, 2) + "\n");
}

export function exitCodeOf(report) {
  if (!report.summary || report.summary.reason === "host-not-found") return 2;
  return report.summary.ok ? 0 : 1;
}
