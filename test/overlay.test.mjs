import test from "node:test";
import assert from "node:assert/strict";
import { readOverlays, applyOverlay } from "../core/overlay.mjs";

test("overlay：七个 rc.2 失配项都有条目与 marker", () => {
  const spec = readOverlays();
  assert.equal(spec.patches.length, 7);
  for (const p of spec.patches) {
    assert.ok(p.id && p.name && p.marker, "缺字段: " + JSON.stringify(p.id));
    assert.ok(p.files.length > 0);
  }
  assert.ok(spec.patches.some((p) => p.id === 40 && p.name === "COMPLETE_PROMPT_KEEP_INJECT"));
  assert.ok(spec.patches.some((p) => p.id === 80 && p.name === "MINIMAL_OFFICIAL_TOOLSET"));
});

test("overlay：dry-run 不会写盘", () => {
  const r = applyOverlay({ aiBase: "/nonexistent", confirm: false });
  assert.equal(r.changed.length, 0);
});
