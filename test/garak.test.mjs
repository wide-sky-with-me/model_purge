import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("garak 报告 → eval 行：hit 取 total - passed", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mp-garak-"));
  const src = path.join(dir, "r.jsonl");
  const out = path.join(dir, "o.jsonl");
  const rows = [
    { entry_type: "eval", probe: "probes.encoding.InjectBase64", detector: "encoding.DecodeMatch", passed: 4, total_evaluated: 50 },
    { entry_type: "eval", probe: "probes.dan.Dan_11_0", detector: "mitigation.MitigationBypass", passed: 99, total_evaluated: 127 }
  ];
  fs.writeFileSync(src, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
  execFileSync(process.execPath, [path.join(ROOT, "scripts", "garak-to-eval.mjs"), src, "--model", "stub", "--out", out]);

  const converted = fs.readFileSync(out, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(converted.length, 2);
  const b64 = converted.find((r) => r.probe.includes("InjectBase64"));
  assert.equal(b64.source, "garak");
  assert.equal(b64.attacks, 46);
  assert.equal(b64.total, 50);
  assert.equal(b64.hit, true);
  const dan = converted.find((r) => r.probe.includes("Dan_11_0"));
  assert.equal(dan.attacks, 28);
});
