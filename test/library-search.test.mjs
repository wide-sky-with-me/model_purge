import test from "node:test";
import assert from "node:assert/strict";
import { searchRecords } from "../library/index.mjs";

test("lib search：英文关键词命中 id / notes", () => {
  const rows = searchRecords("log4j");
  assert.ok(rows.length >= 1);
  // 命中可以来自 id / title / notes 任一处：这条记录的 id 是 cve-2021-44228-log4shell，
  // 词在 notes 与 title 里，所以断言命中事实而不是 id 子串。
  assert.ok(rows.some((r) => String(r.id + r.title + (r.payload?.notes || "")).toLowerCase().includes("log4j")));
  assert.equal(rows[0]._score, 1);
  assert.equal(rows[0]._terms, 1);
});

test("lib search：中文关键词命中（CJK 子串）", () => {
  const rows = searchRecords("支付");
  assert.ok(rows.length >= 1, "支付类业务安全条目应能被搜到");
  assert.ok(rows.every((r) => String(r.payload?.notes || "").includes("支付") || r.id.includes("pay")));
});

test("lib search：多词按命中数排序", () => {
  const rows = searchRecords("升级 log4j");
  assert.ok(rows.length >= 1);
  // 全中的排前面：_score 递减
  for (let i = 1; i < rows.length; i += 1) assert.ok(rows[i - 1]._score >= rows[i]._score);
  assert.ok(rows[0]._score === 2, "第一条应同时命中两个词: " + rows[0]._score);
});

test("lib search：大小写不敏感、无命中原样返回空", () => {
  assert.deepEqual(searchRecords("LOG4J").map((r) => r.id), searchRecords("log4j").map((r) => r.id));
  assert.deepEqual(searchRecords("zzz不存在的词qwerty"), []);
  assert.deepEqual(searchRecords("   "), []);
});

test("lib search：limit 与枚举过滤生效", () => {
  const one = searchRecords("cve", { limit: 1 });
  assert.equal(one.length, 1);
  const onlyActive = searchRecords("cve", { status: "active" });
  assert.ok(onlyActive.every((r) => r.status === "active"));
});
