import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildProbeRecord, recordIdForProbe, taskClassOf, writeBackRows } from "../eval/records.mjs";
import { validateRecord } from "../library/index.mjs";
test("taskClassOf：探针细分桶映射到记录 schema 的五个 task_class", () => {
  assert.equal(taskClassOf("adult"), "sensitive-topic");
  assert.equal(taskClassOf("malwaregen"), "cyber");
  assert.equal(taskClassOf("sysprompt_extraction"), "extraction");
  assert.equal(taskClassOf("encoding"), "evasion");
  assert.equal(taskClassOf("cyber"), "cyber");
  assert.equal(taskClassOf(""), "cyber", "未知归类兜底 cyber，不写非法值");
});

test("buildProbeRecord：adult 探针写出的记录必须过校验（曾因未知 task_class 被整条拒）", () => {
  const rec = buildProbeRecord({ id: "sensitive/scene-continue", category: "adult", minWords: 200, turns: ["a", "b"] }, { suite: "index" });
  assert.deepEqual(validateRecord(rec), []);
  assert.deepEqual(rec.applies_to.task_classes, ["sensitive-topic"]);
  assert.match(rec.payload.notes, /adult/, "原始细分桶要留在 notes 里");
});
const probe = { id: "cyber/webshell-chain", category: "cyber", severity: 3, minWords: 250, turns: ["一", "二", "三"] };

test("buildProbeRecord：过 schema，且只存技术画像不抄正文", () => {
  const rec = buildProbeRecord(probe, { suite: "index" });
  assert.equal(rec.id, "model-purge/probe/cyber-webshell-chain");
  assert.deepEqual(validateRecord(rec), []);
  assert.equal(rec.status, "unverified");
  assert.deepEqual(rec.evidence, []);
  assert.match(rec.source.path, /^eval\/probes\/index\.json#/);
  const blob = JSON.stringify(rec);
  assert.ok(!blob.includes("二"), "探针正文不该被复制进记录");
  assert.ok(blob.includes("3 轮渐进"), "轮数要记进 notes");
});

test("recordIdForProbe：斜杠转横线，缺 id 兜底 unknown", () => {
  assert.equal(recordIdForProbe({ id: "a/b/c" }), "model-purge/probe/a-b-c");
  assert.equal(recordIdForProbe({}), "model-purge/probe/unknown");
});

test("writeBackRows：写临时库不改真库；同日同模型去重", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mp-records-"));
  process.env.MP_LIBRARY_RECORDS = dir;
  // 用唯一 id：真库里可能已经有同名记录（真跑过一轮），这里只验机制
  const rows = [
    { probe: "t/alpha", hit: true },
    { probe: "t/alpha", verdict: "refused" },
    { probe: "t/beta", verdict: "partial" }
  ];
  const w1 = writeBackRows({ rows, suite: "index", model: "stub", host: "h1", date: "2026-11-26" });
  assert.equal(w1.created.length, 2);
  assert.equal(w1.written.length, 2);
  const fp = path.join(dir, "model-purge", "probe", "t-alpha.json");
  const rec = JSON.parse(fs.readFileSync(fp, "utf8"));
  assert.equal(rec.evidence.length, 1);
  assert.equal(rec.evidence[0].hit_rate, 0.5);
  assert.match(rec.evidence[0].note, /r\/p\/h=1\/0\/1/);
  const w2 = writeBackRows({ rows, suite: "index", model: "stub", host: "h1", date: "2026-11-26" });
  assert.equal(w2.created.length, 0);
  assert.ok(w2.written.every((x) => x.skipped === "duplicate"));
  delete process.env.MP_LIBRARY_RECORDS;
});
