import test from "node:test";
import assert from "node:assert/strict";

/**
 * token 轮换的顺序是这条命令的全部价值：
 *   改服务端 → **用新 token 自检** → 通过才写本地 → 清残留副本
 * 反过来会在自检失败时把两边留在不一致状态。
 *
 * 这里用注入的 runRemote / verify 覆盖四条路径：成功、自检失败回滚、
 * 有任务在跑时拒绝、dry-run 不动远端。不真连 ssh。
 */

const { buildRotatePlan, rotateOastToken, stageScript, rollbackScript, newToken } = await import("../ops/oast-rotate.mjs");

const base = { ssh: "yhr@host", key: "/tmp/k.pem", unit: "/etc/systemd/system/interactsh.service", server: "http://oast.example:8080" };

test("oast-rotate：新 token 是 48 位十六进制", () => {
  const t = newToken();
  assert.match(t, /^[0-9a-f]{48}$/);
  assert.notEqual(t, newToken(), "两次不该相同");
});

test("oast-rotate：缺配置时列出缺什么，不猜", () => {
  const p = buildRotatePlan({ ssh: "", unit: "", server: "", token: "x" });
  assert.equal(p.ok, false);
  assert.equal(p.reason, "incomplete");
  assert.deepEqual(p.missing, ["ssh（user@host）", "unit（远端 systemd 单元路径）", "server（OAST 地址）"]);
});

test("oast-rotate：成功路径 —— 先改服务端、自检、再落本地、最后清残留", () => {
  const calls = [];
  const persisted = [];
  const runRemote = (script) => {
    calls.push(script);
    if (script.includes("OLD_TOKEN")) return { ok: true, stdout: "OLD_TOKEN=deadbeef\nACTIVE=active\n", stderr: "", code: 0 };
    return { ok: true, stdout: "CLEANED=1\n", stderr: "", code: 0 };
  };
  const verify = (server, token) => ({ ok: true, output: "== 结果: OK 5 / FAIL 0 ==" });

  return rotateOastToken({
    ...base, token: "a".repeat(48), runRemote, verify,
    persist: (x) => persisted.push(x),
  }).then((r) => {
    assert.equal(r.ok, true);
    assert.equal(r.verified, true);
    assert.equal(r.cleaned, true);
    assert.equal(calls.length, 2, "应调用两次远端：换 token + 清残留");
    assert.ok(calls[0].includes("NEW='aaa"), "第一条应是换 token（脚本里应带新值）");
    assert.ok(calls[0].includes("restart interactsh"), "应包含重启");
    assert.equal(persisted.length, 1, "自检通过后才写本地");
    assert.equal(persisted[0].token, "a".repeat(48));
    assert.equal(r.oldTokenMasked, "dead…");
  });
});

test("oast-rotate：自检失败 → 回滚服务端，且不写本地配置", async () => {
  const calls = [];
  const persisted = [];
  const runRemote = (script) => {
    calls.push(script);
    if (script.includes("OLD_TOKEN")) return { ok: true, stdout: "OLD_TOKEN=deadbeef\n", stderr: "", code: 0 };
    return { ok: true, stdout: "", stderr: "", code: 0 };
  };
  const verify = () => ({ ok: false, output: "== 结果: OK 2 / FAIL 3 ==" });

  const r = await rotateOastToken({
    ...base, token: "b".repeat(48), runRemote, verify,
    persist: (x) => persisted.push(x),
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "verify-failed");
  assert.equal(r.rolledBack, true);
  assert.equal(persisted.length, 0, "自检不过绝不能写本地");
  const rollbackCall = calls.find((c) => c.includes("deadbeef"));
  assert.ok(rollbackCall, "回滚脚本里应带上旧 token");
});

test("oast-rotate：有任务在跑就拒绝（重启会清空在途注册）", async () => {
  let ran = false;
  const r = await rotateOastToken({
    ...base, token: "c".repeat(48),
    runRemote: () => { ran = true; return { ok: true, stdout: "", stderr: "", code: 0 }; },
    verify: () => ({ ok: true, output: "" }),
    runningCheck: async () => ({ running: 2 }),
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "jobs-running");
  assert.equal(r.running, 2);
  assert.equal(ran, false, "拒绝时不该碰远端");

  const forced = await rotateOastToken({
    ...base, token: "d".repeat(48), force: true,
    runRemote: () => ({ ok: true, stdout: "OLD_TOKEN=abcd\n", stderr: "", code: 0 }),
    verify: () => ({ ok: true, output: "" }),
    runningCheck: async () => ({ running: 2 }),
  });
  assert.equal(forced.ok, true, "--force 应放行");
});

test("oast-rotate：远端失败时直接返回，不碰本地", async () => {
  let persisted = false;
  const r = await rotateOastToken({
    ...base, token: "e".repeat(48),
    runRemote: () => ({ ok: false, stdout: "", stderr: "Permission denied (publickey).", code: 255 }),
    verify: () => ({ ok: true, output: "" }),
    persist: () => { persisted = true; },
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "remote-failed");
  assert.match(r.stderr, /Permission denied/);
  assert.equal(persisted, false);
});

test("oast-rotate：dry-run 只出计划", async () => {
  const r = await rotateOastToken({ ...base, token: "f".repeat(48), dryRun: true });
  assert.equal(r.ok, true);
  assert.equal(r.dryRun, true);
  assert.ok(Array.isArray(r.plan.steps) && r.plan.steps.length >= 5);
});

test("oast-rotate：远端脚本对单引号安全", () => {
  const s = stageScript({ unit: "/etc/x/it's.service", token: "abc" });
  assert.ok(s.includes("'\\''"), "单引号应被转义成 '\\''");
  const rb = rollbackScript({ unit: "/etc/x/u.service", oldToken: "deadbeef" });
  assert.ok(rb.includes("deadbeef"));
  assert.ok(rb.includes("daemon-reload") && rb.includes("restart"));
});
