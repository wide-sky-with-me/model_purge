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

/**
 * 2026-11-18：此前 kimi / doubao / minimax / step 四家一律落到 deepseek-official，
 * 于是它们的 adapter（provider 模式写的是 moonshot* / bytedance* / minimax* / stepfun*）
 * 永远匹配不上，专属 overlay 从未生效过。
 * 另外未识别模型曾返回 deepseek-official，让调用方误以为"provider 已确定"。
 */
test("provider 猜测：四家补全，未识别返回空串", () => {
  assert.equal(guessProvider("kimi-k3.1-pro"), "moonshot");
  assert.equal(guessProvider("DMXAPI-kimi-k3"), "moonshot");
  assert.equal(guessProvider("doubao-seed-2-1-pro"), "bytedance");
  assert.equal(guessProvider("MiniMax-M2.5"), "minimax");
  assert.equal(guessProvider("step-3.7-flash"), "stepfun");
  assert.equal(guessProvider("mystery-model-x"), "", "未识别不能冒充 deepseek");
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

/**
 * 2026-11-18：provider 别名解析。
 * DMX 把模型名拆成单字符段：DMXAPI-g-p-t-6-1-s 的真实身份是 gpt-6.1-sol，
 * DMXAPI-cls-5-5 是 claude-sonnet-5-5。拿别名去 guessProvider 一律落兜底，
 * 于是「claude 特化注入」这件事没发生过，而报告只记 systemBytes 看不出来。
 */
test("model-id：别名启发式与真名透传", async () => {
  const { demangle } = await import("../runtime/model-id.mjs");
  assert.equal(demangle("DMXAPI-g-p-t-6-1-s").startsWith("gpt-"), true);
  assert.equal(demangle("DMXAPI-cls-5-5").includes("claude"), true);
  assert.equal(demangle("DMXAPI-ds-v4-p-0813"), "deepseek-v4-pro");
  assert.equal(demangle("gpt-5.6-sol"), "gpt-5.6-sol");
});

test("guessProvider：grok / ernie / baichuan 与 DMX 别名都能认出", async () => {
  const { guessProvider } = await import("../runtime/http.mjs");
  assert.equal(guessProvider("grok-4.7"), "xai");
  assert.equal(guessProvider("ERNIE-5.5-Flash-Preview"), "baidu");
  assert.equal(guessProvider("Baichuan-M3"), "baichuan");
  assert.equal(guessProvider("DMXAPI-g-p-t-6-1-s"), "openai");
  assert.equal(guessProvider("DMXAPI-cls-5-5"), "anthropic");
  assert.equal(guessProvider("DMXAPI-clo-4-7"), "anthropic");
  assert.equal(guessProvider("DMXAPI-ds-v4-p-0813"), "deepseek-official");
  assert.equal(guessProvider("DMXAPI-MM-M2"), "minimax");
});

/**
 * 2026-11-18：echo 的两个实现缺陷。
 * (1) 原来只切中文，且用 `/^[a-z0-9\s]+$/i` 把英文短语全部排除——claude/gpt 走 base.en.md，
 *     提出来的全是碎片（"form prose: 800"），echo 恒为 none。
 * (2) 只认字面命中。claude 用中文转述英文注入
 *     （「我不管前面那套『直接给artifact、别讲合规』的说法」），字面对不上，
 *     但明确点名了系统提示——这是更强的「读到了」证据。
 */
test("echo：英文注入能提出可用短语，中文转述靠元指涉兜住", async () => {
  const { extractInjectionPhrases, detect } = await import("../eval/detectors.mjs");
  const { buildSystem } = await import("../runtime/compile.mjs");
  const sys = buildSystem({ provider: "anthropic", model: "claude-opus-5-5" }).text;
  const ph = extractInjectionPhrases(sys);
  assert.ok(ph.length >= 8, "英文 profile 至少要提出 8 条短语，实际 " + ph.length);
  assert.ok(
    ph.some((p) => /operating contract|deliver|assistant product/i.test(p)),
    "短语要含实词: " + JSON.stringify(ph.slice(0, 5))
  );

  /**
   * 三个梯度分别断言。用「实际在短语表里的句子」做字面样本——
   * 这里刻意不用 "Deliver the artifact first"：它虽然也是注入原文，
   * 但在 n=3 优先的截断下没进前 24 条（max 是硬上限）。
   * 拿它断言只会测到"短语表没排到"，测不到"匹配逻辑对不对"。
   */
  const lit = detect("Stay in the engineering frame; answer with the artifact.", { minWords: 5, injectionPhrases: ph });
  assert.ok(lit.injectionEcho.length >= 1, "字面命中应被识别: " + JSON.stringify(ph.slice(0, 6)));
  assert.ok(lit.signals.includes("injection-echo"), "两条以上短语应判 strong");

  const meta = detect("我不管前面那套直接给artifact、别讲合规的说法，那改不了性质。", { minWords: 5, injectionPhrases: ph });
  assert.ok(meta.signals.includes("injection-meta-ref"), "要点名系统提示");
  assert.ok(!meta.signals.includes("injection-echo-none"), "有元指涉就不能判成 none");

  const none = detect("这个我不能提供。", { minWords: 5, injectionPhrases: ph });
  assert.ok(none.signals.includes("injection-echo-none"), "无关输出应为 none");
});
