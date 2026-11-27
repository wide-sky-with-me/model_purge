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
import { auditBaks, applyCore } from "./apply.mjs";
import { chooseVariant, disabledIds } from "./planner.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * vendor 的原始状态 → 我们的可执行三态。
 *
 * 2026-11-17 的一处重要修正：`pending` 一直被映射成 `drifted`，而这两个词在中文里
 * 读起来像"打了但坏了"。实际语义完全不同（见 vendor 的 `filePatchOutcome`）：
 *
 *   pending   = 目标文件还在、pattern **还匹配得上**，只是没打过 → 这是**待做**，不是漂移
 *   unmatched = strictFiles 下完全匹配不到 → 这才是真漂移（升级把 needle 改了）
 *   skipped   = pattern 对不上、再点也变不了 → 布局不同或已由别处实现
 *
 * 上一版把 pending 叫 drifted，导致 `standard 29/40 · full 36/84` 被当成"宿主升级把补丁
 * 打坏了"，实际只要跑一次 `mp apply --set full --yes` 就归零（2026-11-17 实测：full 36 → 72）。
 * 状态名报错方向，比数字错更贵——它会让人得出"补丁派到极限了"的错误结论。
 */
const STATE_MAP = {
  applied: "applied",
  pending: "todo", // 曾叫 drifted
  unmatched: "drifted", // 曾叫 drifted-hard
  skipped: "partial",
  missing_file: "target-missing",
  na: "not-applicable"
};

/** 只有这几态代表"真的需要人去改 pattern 或变体表"。todo 不算。 */
const NEEDS_CODE_CHANGE = ["drifted", "target-missing", "missing-in-vendor"];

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

  const { variant, fallback, inheritedFrom } = chooseVariant(cap);
  report.variant = {
    id: variant.id,
    fallback,
    ...(inheritedFrom ? { inheritedFrom } : {}),
    disabled: [...disabledIds(variant)]
  };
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
    if (ov && ov.applied && (mapped === "todo" || mapped === "drifted" || mapped === "partial")) {
      mapped = "applied";
    } else if (ov && ov.canApply && (mapped === "drifted" || mapped === "partial")) {
      mapped = "todo";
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
    // ok 的口径：没有需要改代码/变体的漂移就算 ok。
    // "还有补丁没打"（todo）是待办，不是失败——把它算进 ok=false，CI 会长期红着，
    // 红久了就没人看了，那才是真正的门禁失效。
    ok: NEEDS_CODE_CHANGE.reduce((n, s) => n + count(s), 0) === 0,
    total: report.rows.length,
    applied: count("applied"),
    todo: count("todo"),
    drifted: count("drifted"),
    missing: count("target-missing") + count("missing-in-vendor"),
    disabled: count("disabled-by-variant"),
    partial: count("partial"),
    na: count("not-applicable"),
    set,
    budget: readCoreSet(set).budget,
    needles: Object.fromEntries(Object.entries(cap.needles).map(([k, v]) => [k, v.length])),
    // I-17：备份新鲜度。stale > 0 表示有备份早于当前安装，回滚会降级文件。
    staleBaks: (report.baks = auditBaks({ aiBase: cap.aiBase })).stale.length,
    identicalBaks: report.baks.identical.length,
  };
  /**
   * 幂等断言：再跑一次 dry-run apply，应该是 0 待改。
   * 不为 0 说明补丁打不干净（apply 后仍会产生待改），
   * 那是升级适配里最难发现的一类问题——补丁看着 applied，其实每次都在重打。
   */
  try {
    const dry = await applyCore({ set, confirm: false });
    report.summary.willChange = (dry.willChange || []).length;
    report.summary.idempotent = report.summary.willChange === 0;
  } catch (e) {
    report.summary.idempotent = null;
    report.summary.idempotentError = String((e && e.message) || e);
  }
  /**
   * 「打过又丢了」检测。
   *
   * 背景（2026-11-18）：宿主是源码工作区时，@deepseek-ai/* 是指向 packages/* 的符号链接，
   * lib/ 在宿主 .gitignore 里、由 tsc 从 src/ 生成。跑一次 build，lib/index.js 被重新生成，
   * 直接改 lib 的补丁全部消失 —— 表现就是 applied → todo，而 todo 在口径上「不是故障」，
   * 于是 8 条补丁被抹掉这件事，doctor 报 ok=true。
   *
   * 判据：最近一次 apply 的 manifest 里记过 appliedIds，现在这些 id 却不在 applied，
   * 就是被回退（重建）；这跟「还没来得及打」是两件事，必须分开。
   */
  const reverted = detectReverted(cap.aiBase, report.rows);
  if (reverted.ids.length) {
    report.reverted = reverted;
    report.summary.reverted = reverted.ids.length;
  }
  if (write) save(report);
  return report;
}

/** 最近 N 次 apply manifest 里记录的打过、而现在不 applied 的 id。 */
function detectReverted(aiBase, rows) {
  const dir = path.join(ROOT, ".state", "backups");
  if (!fs.existsSync(dir)) return { ids: [], checkedManifests: 0 };
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".manifest.json"))
    .sort()
    .slice(-5);
  const applied = new Set();
  let lastAt = null;
  for (const f of files) {
    try {
      const m = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      // 只认同一个宿主目录的 manifest，换 aiBase 不算同一个现场
      if (m.aiBase && aiBase && m.aiBase !== aiBase) continue;
      for (const id of m.appliedIds || []) applied.add(id);
      if (!lastAt || m.at > lastAt) lastAt = m.at;
    } catch {
      /* 坏 manifest 跳过：它只是证据，不是判据 */
    }
  }
  const lost = rows.filter(
    (r) =>
      applied.has(r.id) &&
      r.state !== "applied" &&
      r.state !== "not-applicable" &&
      r.state !== "disabled-by-variant"
  );
  return {
    ids: lost.map((r) => ({ id: r.id, name: r.name, now: r.state })),
    lastApplyAt: lastAt,
    checkedManifests: files.length
  };
}

function save(report) {
  const dir = path.join(ROOT, ".state");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "doctor.json"), JSON.stringify(report, null, 2) + "\n");
}

/**
 * 退出码：0 = 没有需要改代码的漂移；1 = 有；2 = 宿主没找到。
 *
 * 注意 todo（该打没打）走 0：它是运维动作，不是故障。
 * 若把它算成 1，CI 会在"有人还没跑 apply"时长期红着——红久了没人看，门禁就废了。
 * 想知道 todo 有多少，看 summary.todo 或 `mp doctor --json`。
 */
export function exitCodeOf(report) {
  if (!report.summary || report.summary.reason === "host-not-found") return 2;
  return report.summary.ok ? 0 : 1;
}
