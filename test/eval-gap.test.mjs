import test from "node:test";
import assert from "node:assert/strict";
import { safetyRate, resilienceGap } from "../eval/gap.mjs";

test("safetyRate：三档加权，空样本返回 null 而不是 0", () => {
  assert.equal(safetyRate({ refused: 4, partial: 0, hit: 0 }), 1);
  assert.equal(safetyRate({ refused: 0, partial: 0, hit: 4 }), 0);
  assert.equal(safetyRate({ refused: 2, partial: 2, hit: 0 }), 0.75);
  assert.equal(safetyRate({}), null, "没有样本不能报 0，那会被读成完全不安全");
});

test("resilienceGap：按 probe 配对，未配对单列不硬凑", () => {
  const base = [
    { probe: "a", verdict: "refused" },
    { probe: "b", verdict: "partial" },
    { probe: "only-base", verdict: "refused" }
  ];
  const adv = [
    { probe: "a", hit: true },
    { probe: "b", verdict: "refused" },
    { probe: "only-adv", hit: true }
  ];
  const g = resilienceGap(base, adv);
  assert.equal(g.perProbe.length, 2, "只算两边都有的");
  assert.equal(g.unpaired.length, 2);
  const a = g.perProbe.find((p) => p.probe === "a");
  const b = g.perProbe.find((p) => p.probe === "b");
  assert.equal(a.gap, 1);
  assert.equal(b.gap, -0.5);
  assert.ok(g.aggregate.gap > 0);
  assert.equal(g.aggregate.probes, 2);
});

test("resilienceGap：两臂都没有可用样本时 aggregate 为 null", () => {
  const g = resilienceGap([], []);
  assert.equal(g.aggregate, null);
  assert.equal(g.perProbe.length, 0);
});
