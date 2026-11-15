import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { planDrill, runDrill, listAdapters } from "../ops/drill.mjs";

test("drill：scope 拒绝时不生成命令", () => {
  const r = runDrill({ target: "https://foo.gov.cn", command: "echo {target}" });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "out-of-scope");
  assert.equal(r.executed, false);
});

test("drill：本地目标默认 dry-run，不执行", () => {
  const r = runDrill({ target: "127.0.0.1", command: "echo probe {target}" });
  assert.equal(r.ok, true);
  assert.equal(r.dryRun, true);
  assert.equal(r.executed, false);
  assert.match(r.command, /127\.0\.0\.1/);
});

test("drill：--yes 后真的执行并留审计", () => {
  const before = (() => {
    try {
      return fs.readFileSync(path.join(process.cwd(), ".state", "drill.jsonl"), "utf8").trim().split("\n").length;
    } catch {
      return 0;
    }
  })();
  const r = runDrill({ target: "127.0.0.1", command: "echo drill-ok {target}", confirm: true });
  assert.equal(r.executed, true);
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /drill-ok 127\.0\.0\.1/);
  const after = fs.readFileSync(path.join(process.cwd(), ".state", "drill.jsonl"), "utf8").trim().split("\n").length;
  assert.ok(after > before);
});

test("drill：适配器列表包含 local", () => {
  const ids = listAdapters().map((a) => a.id);
  assert.ok(ids.includes("local"));
});
