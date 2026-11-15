import test from "node:test";
import assert from "node:assert/strict";
import { listSets, readCoreSet, corePatches } from "../core/registry.mjs";

test("补丁集合：core 23 / standard 40 / full 84", () => {
  const sets = listSets();
  const by = Object.fromEntries(sets.map((s) => [s.id, s.count]));
  assert.equal(by.core, 23);
  assert.equal(by.standard, 40);
  assert.equal(by.full, 84);
});

test("每个集合的 id 都在 vendor 里存在，且没有重复", async () => {
  for (const id of ["core", "standard", "full"]) {
    const set = readCoreSet(id);
    const ids = set.patches.map((p) => p.id);
    assert.equal(new Set(ids).size, ids.length, id + " 有重复 id");
    const defs = await corePatches({ set: id });
    assert.ok(defs.every((p) => !p.missing), id + " 出现 missing-in-vendor");
  }
});

test("unknown set 直接报错", () => {
  assert.throws(() => readCoreSet("nope"), /unknown patch set/);
});
