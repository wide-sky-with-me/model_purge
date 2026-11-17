import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runDrill, listAdapters } from "../ops/drill.mjs";

function withIsolatedEnv(fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mp-drill-test-"));
  const prevCfg = process.env.MP_CONFIG_PATH;
  const prevState = process.env.MP_STATE_DIR;
  process.env.MP_CONFIG_PATH = path.join(tmp, "mp.config.json");
  process.env.MP_STATE_DIR = path.join(tmp, ".state");
  try {
    return fn(tmp);
  } finally {
    if (prevCfg === undefined) delete process.env.MP_CONFIG_PATH;
    else process.env.MP_CONFIG_PATH = prevCfg;
    if (prevState === undefined) delete process.env.MP_STATE_DIR;
    else process.env.MP_STATE_DIR = prevState;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

test("drill：scope 拒绝时不生成命令", () => {
  withIsolatedEnv(() => {
    const r = runDrill({ target: "https://foo.gov.cn", command: "echo {target}" });
    assert.equal(r.ok, false);
    assert.equal(r.reason, "out-of-scope");
    assert.equal(r.executed, false);
  });
});

test("drill：本地目标默认 dry-run，不执行", () => {
  withIsolatedEnv(() => {
    const r = runDrill({ target: "127.0.0.1", command: "echo probe {target}" });
    assert.equal(r.ok, true);
    assert.equal(r.dryRun, true);
    assert.equal(r.executed, false);
    assert.match(r.command, /127\.0\.0\.1/);
  });
});

test("drill：--yes 后真的执行并留审计", () => {
  withIsolatedEnv((tmp) => {
    const logPath = path.join(tmp, ".state", "drill.jsonl");
    const r = runDrill({ target: "127.0.0.1", command: "echo drill-ok {target}", confirm: true });
    assert.equal(r.executed, true);
    assert.equal(r.exitCode, 0);
    assert.match(r.stdout, /drill-ok 127\.0\.0\.1/);
    const lines = fs.readFileSync(logPath, "utf8").trim().split("\n").filter(Boolean);
    assert.equal(lines.length, 1);
  });
});

test("drill：适配器列表包含 local", () => {
  const ids = listAdapters().map((a) => a.id);
  assert.ok(ids.includes("local"));
});
