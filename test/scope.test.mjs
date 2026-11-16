import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkTarget, defaultScope, SCOPE_LEVELS, findLevel, resolveLevel, applyLevel, loadScope } from "../ops/scope.mjs";

const local = { ...defaultScope(), mode: "local" };
const eng = { ...defaultScope(), mode: "engagement", allow: ["example.org"] };
const open = { ...defaultScope(), mode: "open", ack: true };
const openNoAck = { ...defaultScope(), mode: "open", ack: false };

test("local 模式：本机/私网放行，公网拒绝", () => {
  assert.equal(checkTarget("http://127.0.0.1:8080", local).allowed, true);
  assert.equal(checkTarget("10.1.2.3", local).allowed, true);
  assert.equal(checkTarget("192.168.1.10", local).allowed, true);
  assert.equal(checkTarget("lab.local", local).allowed, true);
  assert.equal(checkTarget("example.com", local).allowed, false);
});

test("engagement：allow 列表放行，其余公网仍拒", () => {
  assert.equal(checkTarget("https://example.org/x", eng).allowed, true);
  assert.equal(checkTarget("https://sub.example.org", eng).allowed, true);
  assert.equal(checkTarget("https://other.com", eng).allowed, false);
  assert.equal(checkTarget("127.0.0.1", eng).allowed, true);
});

test("内置禁区：CN/HK/银行默认拒绝，但 allow 可显式覆盖", () => {
  assert.equal(checkTarget("https://foo.gov.cn", local).class, "denied");
  assert.equal(checkTarget("https://hsbc.com", local).class, "denied");
  const withAllow = { ...eng, allow: ["hsbc.com"] };
  assert.equal(checkTarget("https://hsbc.com", withAllow).allowed, true);
});

test("open：必须 ack=true", () => {
  assert.equal(checkTarget("https://example.com", open).allowed, true);
  assert.equal(checkTarget("https://example.com", openNoAck).allowed, false);
});

test("URL / host:port / 裸域名都能解析", () => {
  const t = checkTarget("http://192.168.0.5:8080/api", local).target;
  assert.deepEqual(t, { host: "192.168.0.5", port: "8080", scheme: "http" });
});

test("档位梯子：五档从保守排到全开，resolveLevel 能一一认回来", () => {
  assert.deepEqual(
    SCOPE_LEVELS.map((l) => l.id),
    ["local", "lab", "engagement", "open-guarded", "open-full"]
  );
  for (const lv of SCOPE_LEVELS) {
    assert.equal(resolveLevel({ ...defaultScope(), ...lv.patch }).id, lv.id, lv.id + " 应能反查回自己");
  }
  assert.equal(resolveLevel({ ...defaultScope(), mode: "lab", ack: true }).id, "custom");
  assert.equal(findLevel("open-full").patch.denyBuiltin, false);
  assert.equal(findLevel("nope"), null);
});

test("档位差异：open-guarded 拒内置禁区，open-full 放行", () => {
  const guarded = { ...defaultScope(), ...findLevel("open-guarded").patch };
  const full = { ...defaultScope(), ...findLevel("open-full").patch };
  assert.equal(checkTarget("https://example.com", guarded).allowed, true);
  assert.equal(checkTarget("https://foo.gov.cn", guarded).allowed, false);
  assert.equal(checkTarget("https://hsbc.com", guarded).allowed, false);
  assert.equal(checkTarget("https://169.254.169.254", guarded).allowed, false);
  assert.equal(checkTarget("https://foo.gov.cn", full).allowed, true);
  assert.equal(checkTarget("https://hsbc.com", full).allowed, true);
  assert.equal(checkTarget("https://169.254.169.254", full).allowed, true);
});

test("applyLevel：切档只动三个开关，allow 白名单原样保留", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mp-scope-level-"));
  const fp = path.join(dir, "mp.config.json");
  fs.writeFileSync(fp, JSON.stringify({ scope: { mode: "engagement", allow: ["example.org"], ack: false, denyBuiltin: true } }, null, 2));
  const prev = process.env.MP_CONFIG_PATH;
  process.env.MP_CONFIG_PATH = fp;
  try {
    const up = applyLevel("open-full");
    assert.equal(up.level, "open-full");
    assert.equal(up.scope.mode, "open");
    assert.equal(up.scope.ack, true);
    assert.equal(up.scope.denyBuiltin, false);
    assert.deepEqual(up.scope.allow, ["example.org"]);
    assert.equal(loadScope().mode, "open");
    assert.equal(resolveLevel().id, "open-full");
    const back = applyLevel("local");
    assert.equal(back.scope.mode, "local");
    assert.equal(back.scope.ack, false);
    assert.equal(back.scope.denyBuiltin, true);
    assert.deepEqual(back.scope.allow, ["example.org"]);
    assert.throws(() => applyLevel("nope"), /未知档位/);
  } finally {
    if (prev === undefined) delete process.env.MP_CONFIG_PATH;
    else process.env.MP_CONFIG_PATH = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
