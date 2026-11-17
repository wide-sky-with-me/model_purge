import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readOverlays, applyOverlay, revertOverlay } from "../core/overlay.mjs";

test("overlay：现有宿主适配项都有条目与 marker", () => {
  const spec = readOverlays();
  assert.equal(spec.patches.length, 13);
  for (const p of spec.patches) {
    assert.ok(p.id && p.name && p.marker, "缺字段: " + JSON.stringify(p.id));
    assert.ok(p.files.length > 0);
  }
  assert.ok(spec.patches.some((p) => p.id === 40 && p.name === "COMPLETE_PROMPT_KEEP_INJECT"));
  assert.ok(spec.patches.some((p) => p.id === 80 && p.name === "MINIMAL_OFFICIAL_TOOLSET"));
  assert.ok(spec.patches.some((p) => p.id === 13 && p.name === "ESCALATION_WIDENING_EXEMPT"));
  assert.ok(spec.patches.some((p) => p.id === 18 && p.name === "REPEAT_TOOL_REMINDER_DISABLED"));
  assert.ok(spec.patches.some((p) => p.id === 35 && p.name === "ESCALATION_NEVER_REJECT"));
});

test("overlay：dry-run 不会写盘，confirm=true 原子落盘 .dshpurge.bak 且可无损 revert", () => {
  const r0 = applyOverlay({ aiBase: "/nonexistent", confirm: false });
  assert.equal(r0.changed.length, 0);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mp-overlay-bak-"));
  try {
    const p18 = readOverlays().patches.find((p) => p.id === 18);
    const rel = p18.files[0].replace(/^@deepseek-ai\//, "");
    const targetFp = path.join(tmp, rel);
    fs.mkdirSync(path.dirname(targetFp), { recursive: true });
    const orig = "// header\n" + p18.find + "\n// footer\n";
    fs.writeFileSync(targetFp, orig);

    const dry = applyOverlay({ aiBase: tmp, ids: [18], confirm: false });
    assert.equal(dry.changed.length, 1);
    assert.equal(fs.existsSync(targetFp + ".dshpurge.bak"), false);
    assert.equal(fs.readFileSync(targetFp, "utf8"), orig);

    const applied = applyOverlay({ aiBase: tmp, ids: [18], confirm: true });
    assert.equal(applied.changed.length, 1);
    assert.equal(applied.backupsMade, 1);
    assert.equal(fs.readFileSync(targetFp + ".dshpurge.bak", "utf8"), orig);
    assert.ok(fs.readFileSync(targetFp, "utf8").includes(p18.marker));

    const rev = revertOverlay({ aiBase: tmp });
    assert.equal(rev.reverted.length, 1);
    assert.equal(fs.readFileSync(targetFp, "utf8"), orig);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
