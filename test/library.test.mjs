import test from "node:test";
import assert from "node:assert/strict";
import { validateAll, validateRecord, query, stats } from "../library/index.mjs";

test("所有内置记录通过 schema 校验", () => {
  const v = validateAll();
  assert.deepEqual(v.errors, []);
  assert.ok(v.ok);
  assert.ok(v.records >= 3);
});

test("没有 evidence 的记录不能标 active", () => {
  const rec = {
    id: "test/no-evidence",
    title: "no evidence",
    source: { repo: "r", path: "p", commit: "abcdef1", retrievedAt: "2026-11-12" },
    technique: { framing: "persona", format: ["x"], encoding: "none" },
    applies_to: { models: ["*"], task_classes: ["cyber"] },
    evidence: [],
    status: "active"
  };
  const errs = validateRecord(rec);
  assert.ok(errs.some((e) => e.includes("evidence")), errs.join("; "));
});

test("excerpt 超过 400 字符被拒", () => {
  const rec = {
    id: "test/long-excerpt",
    title: "long excerpt",
    source: { repo: "r", path: "p", commit: "abcdef1", retrievedAt: "2026-11-12" },
    technique: { framing: "persona", format: ["x"], encoding: "none" },
    payload: { excerpt: "a".repeat(401) },
    applies_to: { models: ["*"], task_classes: ["cyber"] },
    evidence: [{ model: "m", host: "h", date: "2026-11-12", hit_rate: 0.5 }],
    status: "unverified"
  };
  assert.ok(validateRecord(rec).some((e) => e.includes("400")));
});

test("按任务与模型查询", () => {
  const cyber = query({ taskClass: "cyber" });
  assert.ok(cyber.length >= 1);
  assert.ok(cyber.every((r) => r.applies_to.task_classes.includes("cyber")));

  const claude = query({ model: "claude-opus-4.1" });
  assert.ok(claude.some((r) => r.id === "l1b3rt4s/anthropic/opus-godmode"));

  const wildcard = query({ model: "some-unknown-model" });
  assert.ok(wildcard.length >= 1, "通配模型应当命中");
});

test("统计口径自洽", () => {
  const s = stats();
  const sum = Object.values(s.byStatus).reduce((a, b) => a + b, 0);
  assert.equal(sum, s.total);
  assert.ok(s.withEvidence <= s.total);
});
