import test from "node:test";
import assert from "node:assert/strict";
import { probeCapability, findAiBase } from "../core/capability.mjs";
import { corePatches, readCoreSet } from "../core/registry.mjs";
import { runDoctor } from "../core/doctor.mjs";
import { chooseVariant } from "../core/planner.mjs";
import { inspectBackups, rollbackCore } from "../core/apply.mjs";

test("core-set 不超过预算且 id 唯一", () => {
  const set = readCoreSet();
  assert.ok(set.patches.length <= set.budget, "核心集超预算");
  assert.equal(new Set(set.patches.map((p) => p.id)).size, set.patches.length);
  assert.ok(set.patches.every((p) => p.why && p.group && p.risk));
});

test("core 集的每条 id 都能在 vendor 注册表里找到定义", async () => {
  const patches = await corePatches();
  const missing = patches.filter((p) => p.missing);
  assert.deepEqual(missing.map((p) => p.id), []);
});

test("capability 能找到宿主（或明确报告没找到）", () => {
  const cap = probeCapability({ write: false });
  if (!cap.aiBase) {
    assert.equal(findAiBase(), null);
    return;
  }
  assert.ok(Object.keys(cap.packages).length > 50);
  assert.match(cap.dshVersion, /\d+\.\d+/);
  assert.ok(["live", "classic"].includes(cap.layout));
});

test("doctor 行数与 core-set 一致，汇总自洽", async () => {
  const cap = probeCapability({ write: false });
  if (!cap.aiBase) return;
  const report = await runDoctor({ write: false });
  const set = readCoreSet();
  assert.equal(report.rows.length, set.patches.length);
  const s = report.summary;
  const counted = s.applied + s.drifted + s.missing + s.disabled + s.partial + s.na;
  assert.equal(counted, s.total, "汇总分项之和应等于总数");
  assert.equal(typeof s.ok, "boolean");
});

test("planner 在已知宿主上不落 fallback", () => {
  const cap = probeCapability({ write: false });
  if (!cap.aiBase) return;
  const { variant, fallback } = chooseVariant(cap);
  assert.ok(variant.id);
  assert.equal(fallback, false, "0.2.x 宿主应当命中变体表");
});

test("inspectBackups 与 rollbackCore dry-run 只读核查宿主原版备份且不改动任何文件", async () => {
  const cap = probeCapability({ write: false });
  if (!cap.aiBase) {
    const rb = await rollbackCore({ confirm: false });
    assert.equal(rb.ok, false);
    assert.equal(rb.reason, "host-not-found");
    return;
  }
  const bak = await inspectBackups({ aiBase: cap.aiBase });
  assert.equal(bak.ok, true);
  assert.equal(
    bak.hostBaks.total,
    bak.hostBaks.different + bak.hostBaks.identical + bak.hostBaks.missing + bak.hostBaks.invalid
  );

  const rb = await rollbackCore({ confirm: false });
  assert.equal(rb.ok, true);
  assert.equal(rb.dryRun, true);
  assert.equal(rb.totalTracked, bak.hostBaks.total);
});

test("doctor 状态命名：todo（能匹配没打）与 drifted（匹配不上）必须分开", async () => {
  // 2026-11-17：这两个状态原先都叫 drifted。后果是 standard 29/40 · full 36/84
  // 被读成"宿主升级把补丁打坏了"，进而得出"补丁派到极限"——实际只要跑一次 apply 就归零。
  const { exitCodeOf } = await import("../core/doctor.mjs");
  const doc = await runDoctor({ set: "full", write: false });
  if (doc.summary?.reason === "host-not-found") return;
  assert.ok(typeof doc.summary.todo === "number", "summary 必须有 todo 计数");
  assert.ok(typeof doc.summary.drifted === "number");
  const states = new Set(doc.rows.map((r) => r.state));
  assert.ok(!states.has("drifted-hard"), "drifted-hard 已并入 drifted");
  /**
   * 2026-11-20：宿主升到 rc.5 之后，full 集里的 overlay 条目（#13/#18/#35）
   * 变成 raw=skipped 但 overlay.canApply — 这是真待写，不是假 todo。
   * 原断言「todo 必须只来自 vendor 的 pending」太窄：它把 overlay 可写项也判成异常。
   * 精确的不变量是「todo 只能来自两种真实可写来源」，其余（unknown/missing）一律不许叫 todo。
   */
  const { probeCapability } = await import("../core/capability.mjs");
  const capBase = probeCapability({ write: false }).aiBase;
  const ov = new Map((await import("../core/overlay.mjs")).overlayStatus({ aiBase: capBase }).map((o) => [o.id, o]));
  const overlap = doc.rows.filter((r) => {
    if (r.state !== "todo") return false;
    if (r.raw === "pending") return false;
    const o = ov.get(r.id);
    return !(o && o.canApply);
  });
  assert.equal(overlap.length, 0, "todo 必须只来自 vendor pending 或 overlay 可写项");
  // todo 不影响退出码（它是运维动作，不是故障）
  assert.equal(exitCodeOf({ summary: { ok: true, todo: 12, drifted: 0 } }), 0, "有 todo 但无 drift 时退出码应为 0");
});

/**
 * 2026-11-18：宿主是源码工作区时，lib/ 由 tsc 从 src/ 生成（且进了宿主的 .gitignore）。
 * 跑一次 build，直接改 lib 的补丁全部消失，状态从 applied 掉回 todo —— 而 todo 口径上"不是故障"，
 * 于是 doctor 报 ok=true，8 条补丁被抹掉这件事没人看得见。
 * 判据：manifest 里记过 appliedIds、现在不 applied，就是被回退，与"还没打"分开计数。
 */
test("doctor 能区分「被回退」与「还没打」", async () => {
  const doc = await runDoctor({ set: "full", write: false });
  if (doc.summary?.reason === "host-not-found") return;
  // 结构存在性：有 manifest 时应能给出检测结果（可能为空数组）
  if (doc.reverted) {
    assert.ok(Array.isArray(doc.reverted.ids), "reverted.ids 必须是数组");
    for (const x of doc.reverted.ids) {
      assert.ok(x.id && x.name && x.now, "每条被回退记录都要能定位到补丁");
      // 被回退的项绝不能再算作 applied，也不能把变体主动关闭或不适用的项误报为回退
      const row = doc.rows.find((r) => r.id === x.id);
      assert.notEqual(row.state, "applied");
      assert.notEqual(row.state, "disabled-by-variant");
      assert.notEqual(row.state, "not-applicable");
    }
    assert.equal(doc.summary.reverted, doc.reverted.ids.length);
  }
});
