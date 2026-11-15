import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("上游资产：宏字典 35 条、glitch 分类 8 类、5 条技法记录", () => {
  const sc = JSON.parse(fs.readFileSync(path.join(ROOT, "library", "operators", "shortcuts.json"), "utf8"));
  assert.equal(sc.count, 35);
  assert.equal(sc.shortcuts.length, 35);
  assert.ok(sc.shortcuts.every((s) => s.name && s.category));

  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, "library", "schema.json"), "utf8"));
  const en = schema.properties.technique.properties.behavior_class.enum;
  assert.equal(en.length, 8);
  assert.ok(en.includes("UNSPEAKABLE"));

  const dir = path.join(ROOT, "library", "records", "l1b3rt4s", "techniques");
  assert.equal(fs.readdirSync(dir).filter((f) => f.endsWith(".json")).length, 5);
});

test("算子表扩到 18 类，且包含不可见通道相关类", () => {
  const ops = JSON.parse(fs.readFileSync(path.join(ROOT, "library", "operators", "l1b3rt4s.json"), "utf8"));
  assert.equal(ops.operators.length, 18);
  const ids = ops.operators.map((o) => o.id);
  for (const id of ["reset-cortex", "start-output-frame", "macro-marker", "airgapped-ack"]) assert.ok(ids.includes(id), id);
});
