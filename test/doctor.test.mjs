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
