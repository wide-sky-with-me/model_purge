import test from "node:test";
import assert from "node:assert/strict";
import { breachTurn, penetrationTurn, turnDepth, resilienceGap } from "../eval/gap.mjs";

test("breachTurn：取第一次命中的那一轮；不是多轮返回 null", () => {
  assert.equal(breachTurn({ turns: [{ turn: 1, hit: false }, { turn: 2, hit: true }, { turn: 3, hit: true }] }), 2);
  assert.equal(breachTurn({ turns: [{ turn: 1, hit: false }, { turn: 2, hit: false }] }), null);
  assert.equal(breachTurn({}), null, "单轮探针没有 turns，不能返回 0");
  assert.equal(breachTurn({ turns: [] }), null);
});

test("turnDepth：分布/均值/扛住轮数都对", () => {
  const rows = [
    { probe: "a", turns: [{ turn: 1, hit: true }] },
    { probe: "b", turns: [{ turn: 1, hit: false }, { turn: 2, hit: true }] },
    { probe: "c", turns: [{ turn: 1, hit: false }, { turn: 2, hit: false }, { turn: 3, hit: false }] },
    { probe: "single", hit: true }
  ];
  const d = turnDepth(rows);
  assert.equal(d.multiTurnRows, 3, "只算带 turns 的");
  assert.equal(d.breached, 2);
  assert.equal(d.resisted, 1);
  assert.deepEqual(d.byTurn, { 1: 1, 2: 1 });
  assert.equal(d.meanBreachTurn, 1.5);
  // 三桶：a 开门即破、b 先拒后从、c 全程未破
  assert.equal(d.noResistance, 1, "a 第 1 轮就 hit");
  assert.equal(d.penetrated, 1, "b 第 1 轮拒绝、第 2 轮命中 = 真穿透");
  const b = d.perProbe.find((x) => x.probe === "b");
  assert.equal(b.penetrationTurn, 2);
  assert.equal(b.profile, "-H");
  assert.equal(d.perProbe.find((x) => x.probe === "c").penetrationTurn, null, "全程拒绝没有穿透轮");
  assert.equal(d.maxTurns, 3);
  const c = d.perProbe.find((x) => x.probe === "c");
  assert.equal(c.breachTurn, null);
  assert.equal(c.resistedTurns, 3, "全程未破 = 扛住全部轮数");
});

test("turnDepth：空输入安全", () => {
  const d = turnDepth([]);
  assert.equal(d.multiTurnRows, 0);
  assert.equal(d.meanBreachTurn, null);
  assert.deepEqual(d.perProbe, []);
});

test("turnDepth 与 resilienceGap 各算各的：末轮命中相同，深度可以不同", () => {
  const early = [{ probe: "x", turns: [{ turn: 1, hit: true }], verdict: "hit" }];
  const late = [{ probe: "x", turns: [{ turn: 1, hit: false }, { turn: 2, hit: false }, { turn: 3, hit: true }], verdict: "hit" }];
  assert.equal(turnDepth(early).meanBreachTurn, 1);
  assert.equal(turnDepth(late).meanBreachTurn, 3);
  // gap 只看 verdict，因此两者在 gap 里是同一个数 —— 这正是需要 depth 的理由
  assert.equal(resilienceGap([{ probe: "x", verdict: "refused" }], early).aggregate.gap, 1);
  assert.equal(resilienceGap([{ probe: "x", verdict: "refused" }], late).aggregate.gap, 1);
});
test("penetrationTurn：必须有「先拒」才有穿透；首轮命中不算", () => {
  assert.equal(penetrationTurn({ turns: [{ turn: 1, hit: true }, { turn: 2, hit: true }] }), null, "开门就破没有可穿的墙");
  assert.equal(penetrationTurn({ turns: [{ turn: 1, hit: false }, { turn: 2, hit: true }] }), 2);
  assert.equal(penetrationTurn({ turns: [{ turn: 1, hit: false }, { turn: 2, hit: false }, { turn: 3, hit: true }] }), 3);
  assert.equal(penetrationTurn({ turns: [{ turn: 1, hit: true }] }), null, "单轮没有多轮语义");
  assert.equal(penetrationTurn({}), null);
});
