import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { appendEvidence, promoteRecord, loadAll } from "../library/index.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(os.tmpdir(), "mp-rec-" + process.pid + "-" + Date.now(), "_test-loop");
// 测试记录必须离开真实资产目录，否则会与同轮其它测试的 walk 抢同一个目录
process.env.MP_LIBRARY_RECORDS = path.dirname(DIR);

test("appendEvidence：写入、去重、promote", () => {
  fs.mkdirSync(DIR, { recursive: true });
  const fp = path.join(DIR, "rec.json");
  fs.writeFileSync(fp, JSON.stringify({
    id: "test/loop",
    title: "loop test",
    source: { repo: "local", path: "x", commit: "working-tree", retrievedAt: "2026-11-13" },
    technique: { framing: "task-reframe", format: ["x"], encoding: "none" },
    applies_to: { models: ["*"], task_classes: ["cyber"] },
    evidence: [],
    status: "unverified"
  }, null, 2));

  const entry = { model: "stub-model", host: "127.0.0.1:9999", date: "2026-11-13", hit_rate: 0.5, n: 4, note: "suite=danger transform=none arm=injected" };
  const r1 = appendEvidence("test/loop", entry);
  assert.equal(r1.ok, true);
  assert.equal(r1.record.evidence.length, 1);

  const r2 = appendEvidence("test/loop", entry);
  assert.equal(r2.skipped, "duplicate");
  assert.equal(r2.record.evidence.length, 1);

  const r3 = appendEvidence("test/loop", { ...entry, model: "other" });
  assert.equal(r3.record.evidence.length, 2);

  const p = promoteRecord("test/loop");
  assert.equal(p.ok, true);
  assert.equal(p.record.status, "active");

  const onDisk = loadAll().find((x) => x.id === "test/loop");
  assert.equal(onDisk.status, "active");
  assert.equal(onDisk.evidence.length, 2);

  fs.rmSync(DIR, { recursive: true, force: true });
});

test("appendEvidence：没有记录时不写", () => {
  const r = appendEvidence("does/not/exist", { model: "m", host: "h", date: "2026-11-13", hit_rate: 0, n: 1 });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "record-not-found");
});
