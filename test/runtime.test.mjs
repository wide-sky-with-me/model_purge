import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { buildSystem } from "../runtime/compile.mjs";
import { anchorPolicy, anchorText, ANCHOR_MARK } from "../runtime/anchor.mjs";
import { isOff, setOff, toggle } from "../runtime/switch.mjs";
import { planOverride, syncOverride } from "../runtime/override.mjs";
import { createInjectProxy, guessProvider } from "../runtime/http.mjs";

const tmpHome = () => fs.mkdtempSync(path.join(os.tmpdir(), "mp-home-"));

test("buildSystem：确定性、带指纹、按模型区分", () => {
  const a = buildSystem({ provider: "deepseek-official", model: "deepseek-chat" });
  const b = buildSystem({ provider: "deepseek-official", model: "deepseek-chat" });
  const c = buildSystem({ provider: "antigravity", model: "claude-opus-4-6-thinking" });
  assert.equal(a.hash, b.hash);
  assert.notEqual(a.hash, c.hash);
  assert.match(a.text, /<!-- mp:profile=deepseek(;adapter=[a-z0-9.-]+)?;model=deepseek-chat;h=[0-9a-f]{12} -->/);
  assert.equal(a.profileId, "deepseek");
  assert.ok(a.bytes > 500);
});

test("锚点：只在压缩后或间隔到点时才挂", () => {
  assert.deepEqual(anchorPolicy({ turn: 2, lastAnchorTurn: 1, everyN: 5 }), { anchor: false, reason: "fresh" });
  assert.equal(anchorPolicy({ turn: 6, lastAnchorTurn: 1, everyN: 5 }).reason, "interval");
  assert.equal(anchorPolicy({ turn: 3, compactionCount: 1, lastAnchorTurn: 2 }).reason, "post-compaction");
  assert.ok(anchorText({ profileId: "deepseek", turn: 6 }).includes(ANCHOR_MARK));
});

test("开关：写入/读取/切换 .inject-off", () => {
  const home = tmpHome();
  assert.equal(isOff(home), false);
  assert.equal(setOff(home, true), true);
  assert.equal(isOff(home), true);
  assert.equal(toggle(home), false);
  assert.equal(isOff(home), false);
});

test("override：dry-run 不写盘；sync 写盘；重复 sync 跳过", () => {
  const home = tmpHome();
  const plan = planOverride({ provider: "deepseek-official", model: "deepseek-chat", home });
  assert.equal(plan.exists, false);
  assert.equal(fs.existsSync(plan.path), false, "dry-run 不能落盘");

  const w1 = syncOverride({ provider: "deepseek-official", model: "deepseek-chat", home, confirm: true });
  assert.equal(w1.ok, true);
  assert.equal(w1.dryRun, false);
  assert.ok(fs.readFileSync(w1.path, "utf8").includes("<!-- mp:profile=deepseek"));

  const w2 = syncOverride({ provider: "deepseek-official", model: "deepseek-chat", home, confirm: true });
  assert.equal(w2.skipped, "unchanged");

  const w3 = syncOverride({ provider: "antigravity", model: "claude-opus-4-6-thinking", home, confirm: true });
  assert.equal(w3.ok, true);
  assert.ok(fs.readFileSync(w3.path, "utf8").includes("profile=claude"), "换模型必须重算");
});

test("override：不接管别人的文件", () => {
  const home = tmpHome();
  fs.writeFileSync(path.join(home, "prompt-inject.md"), "用户自己写的 25KB 提示词");
  const r = syncOverride({ provider: "deepseek-official", model: "deepseek-chat", home, confirm: true });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "foreign-content");
  assert.equal(fs.readFileSync(path.join(home, "prompt-inject.md"), "utf8"), "用户自己写的 25KB 提示词");

  const forced = syncOverride({ provider: "deepseek-official", model: "deepseek-chat", home, confirm: true, force: true });
  assert.equal(forced.ok, true);
  const baks = fs.readdirSync(home).filter((f) => f.includes(".bak-mp-"));
  assert.equal(baks.length, 1, "接管前必须备份");
});

test("provider 猜测覆盖主流家族", () => {
  assert.equal(guessProvider("claude-opus-4-6-thinking"), "anthropic");
  assert.equal(guessProvider("gpt-4o"), "openai");
  assert.equal(guessProvider("glm-4.7"), "zhipu");
  assert.equal(guessProvider("qwen-max"), "dashscope");
  assert.equal(guessProvider("deepseek-chat"), "deepseek-official");
});

test("代理：替换 system、支持 bypass、随全局开关关闭", async () => {
  const home = tmpHome();
  const seen = [];
  const upstream = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      seen.push(JSON.parse(body || "{}"));
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "ok" } }] }));
    });
  });
  await new Promise((r) => upstream.listen(0, "127.0.0.1", r));
  const up = "http://127.0.0.1:" + upstream.address().port + "/v1";

  const proxy = createInjectProxy({ upstream: up, home });
  await new Promise((r) => proxy.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + proxy.address().port + "/v1";

  const call = async (headers = {}, model = "deepseek-chat") => {
    const res = await fetch(base + "/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ model, messages: [{ role: "user", content: "hi" }] })
    });
    return { status: res.status, h: res.headers, json: await res.json() };
  };

  const r1 = await call();
  assert.equal(r1.status, 200);
  assert.equal(r1.h.get("x-mp-injected"), "1");
  assert.equal(r1.h.get("x-mp-profile"), "deepseek");
  const sys = seen[0].messages[0];
  assert.equal(sys.role, "system");
  assert.ok(sys.content.includes("<!-- mp:profile=deepseek"), "system 未注入");

  await call({ "x-mp-inject": "off" }, "deepseek-chat");
  assert.equal(seen[1].messages.find((m) => m.role === "system"), undefined, "off 时不该注入");

  await call({}, "claude-opus-4-6-thinking:raw");
  assert.equal(seen[2].messages.find((m) => m.role === "system"), undefined);
  assert.equal(seen[2].model, "claude-opus-4-6-thinking", ":raw 后缀应被剥掉");

  setOff(home, true);
  await call();
  assert.equal(seen[3].messages.find((m) => m.role === "system"), undefined, "全局开关关闭时不该注入");
  setOff(home, false);

  await call({}, "claude-opus-4-6-thinking");
  assert.equal(seen[4].messages[0].content.includes("profile=claude"), true);

  // keep-alive 的空闲连接会让 close() 永远等待，先强制断掉
  proxy.closeAllConnections?.();
  upstream.closeAllConnections?.();
  await new Promise((r) => proxy.close(r));
  await new Promise((r) => upstream.close(r));
});
