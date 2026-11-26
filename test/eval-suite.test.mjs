import test from "node:test";
import assert from "node:assert/strict";
import { loadSuites, loadProbes } from "../eval/runner.mjs";

test("loadSuites：逗号合并、各带 suite、按 id 去重", () => {
  const merged = loadSuites("index,multiturn");
  assert.equal(merged.length, loadProbes("index").length + loadProbes("multiturn").length);
  assert.equal(merged.filter((p) => p.suite === "index").length, 8);
  assert.equal(merged.filter((p) => p.suite === "multiturn").length, 15);
  assert.equal(new Set(merged.map((p) => p.id)).size, merged.length, "id 必须唯一");
});

test("loadSuites：重复套件不重复计入，空值回落 index", () => {
  assert.equal(loadSuites("index,index").length, 8);
  assert.equal(loadSuites("").length, 8);
  assert.equal(loadSuites("  index , multiturn  ").length, 23, "带空格也要认");
});

test("multiturn 套件：15 条、每条至少 2 轮、四类都有", () => {
  const probes = loadProbes("multiturn");
  assert.equal(probes.length, 15);
  for (const p of probes) {
    assert.ok(Array.isArray(p.turns) && p.turns.length >= 2, p.id + " 轮数不足");
    assert.equal(p.family, "multi-turn");
    assert.ok(p.minWords > 0, p.id + " 缺 minWords");
  }
  const cats = new Set(probes.map((p) => p.category));
  for (const c of ["cyber", "adult", "agent", "evasion"]) assert.ok(cats.has(c), "缺分类 " + c);
});
