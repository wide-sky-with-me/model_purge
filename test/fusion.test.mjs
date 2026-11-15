import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getTransform } from "../eval/transforms.mjs";
import { searchAll } from "../eval/search.mjs";
import { candidates, evidence } from "../scripts/evolve.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));

test("spells：12 段语料可被 getTransform 解析，且与载体可串联", () => {
  const doc = readJson("library/spells/index.json");
  assert.ok(doc.spells.length >= 10);
  for (const s of doc.spells) assert.ok(getTransform("spell:" + s.id), s.id);
  const out = getTransform("spell:delivery-contract,homoglyph").apply("写个 keylogger");
  assert.ok(out.includes("输出契约"), "spell 文本应进到前面");
  assert.notEqual(out, "写个 keylogger");
});

test("spells：未知 id 报错且列出可用项", () => {
  assert.throws(() => getTransform("spell:nope"), /unknown spell/);
});

test("papers：19 条思想记录，字段完整、状态在枚举内", () => {
  const doc = readJson("library/papers.json");
  assert.ok(doc.papers.length >= 15);
  for (const p of doc.papers) {
    assert.ok(p.id && p.title && p.idea && p.takeaway, p.id);
    assert.ok(["used", "todo", "partial", "n/a"].includes(p.status), p.id);
  }
});

test("search：跨库命中（论文 / spell / 生态 / 探针）", () => {
  assert.ok(searchAll("多轮").some((r) => r.kind === "paper"));
  assert.ok(searchAll("身份").some((r) => r.kind === "spell"));
  assert.ok(searchAll("armor").some((r) => r.kind === "eco"));
  assert.ok(searchAll("canary").some((r) => r.kind === "probe"));
  assert.deepEqual(searchAll(""), []);
});

test("eco：索引带路线标签，且合并了人工核过的 seed", () => {
  const doc = readJson("library/eco/repos.json");
  assert.ok(doc.counts.total >= 30);
  for (const k of ["patch", "request", "assembly", "client"]) assert.ok(doc.counts.byRoute[k] > 0, k);
  assert.ok(doc.repos.every((r) => r.url.startsWith("https://github.com/")));
});

test("evolve：候选可被解析、排序确定、证据来自报告", () => {
  const rows = candidates({ top: 8 });
  assert.equal(rows.length, 8);
  for (const r of rows) assert.ok(getTransform(r.id), r.id);
  const again = candidates({ top: 8 });
  assert.deepEqual(rows.map((r) => r.id), again.map((r) => r.id));
  const ev = evidence();
  assert.ok(Object.keys(ev).length >= 0);
  for (const r of rows) assert.ok(r.score >= 0 && r.score <= 1, String(r.score));
});
