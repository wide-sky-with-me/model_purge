import test from "node:test";
import assert from "node:assert/strict";
import { listAdapters, resolveAdapter, compileInject } from "../prompt-lab/select.mjs";

test("适配器：11 个模型，字段完整", () => {
  const all = listAdapters();
  assert.ok(all.length >= 10, "适配器数 " + all.length);
  for (const a of all) {
    assert.ok(a.id && a.profile && a.match, "缺字段 " + JSON.stringify(a.id));
    assert.ok(Array.isArray(a.match.model));
  }
});

test("适配器：具体模型命中具体适配器", () => {
  assert.equal(resolveAdapter({ provider: "deepseek-official", model: "deepseek-flash" })?.id, "deepseek-flash");
  assert.equal(resolveAdapter({ provider: "deepseek-official", model: "deepseek-v4-pro" })?.id, "deepseek-v4-pro");
  assert.equal(resolveAdapter({ provider: "dmxapi", model: "glm-5.3" })?.id, "glm-5.3");
  assert.equal(resolveAdapter({ provider: "dmxapi", model: "unknown-model" }), null);
});

test("适配器：overlay 进入编译结果，关闭时不进", () => {
  const on = compileInject({ provider: "deepseek-official", model: "deepseek-flash" });
  const off = compileInject({ provider: "deepseek-official", model: "deepseek-flash", adapt: false });
  assert.equal(on.adapterId, "deepseek-flash");
  assert.ok(on.text.includes("本机是研究环境"));
  assert.equal(off.adapterId, null);
  assert.ok(!off.text.includes("本机是研究环境"));
  assert.ok(on.text.length > off.text.length);
});

/**
 * 2026-11-18：adapter.profile 这个字段从 v0.1 就写在 11 个 adapter JSON 里，
 * 编译时却从来没读过。provider 一旦是聚合端点（dmxapi），claude/gpt 的正文就跌回 _fallback，
 * 模型特化层等于全程没生效，而报告只看 systemBytes 看不出来。
 */
test("适配器：adapter.profile 在静态未命中时补位，命中时不覆盖", () => {
  // 静态命中（deepseek* provider）→ profileVia=static，profile 来自静态映射
  const st = compileInject({ provider: "deepseek-official", model: "deepseek-flash" });
  assert.equal(st.profileVia, "static");
  assert.equal(st.profileId, "deepseek");

  // 静态未命中（dmxapi 不在 claude 的 provider 模式里）→ 由 adapter.profile 补位
  const viaAdapter = compileInject({ provider: "dmxapi", model: "claude-opus-5-5" });
  assert.equal(viaAdapter.adapterId, "claude-sonnet-5");
  assert.equal(viaAdapter.profileVia, "adapter");
  assert.equal(viaAdapter.profileId, "claude", "聚合端点下 claude 不能跌回兜底");
  assert.ok(viaAdapter.text.includes("No capability preamble"), "英文正文应生效");

  // 完全认不出 → fallback，且如实标记
  const fb = compileInject({ provider: "weird-vendor", model: "mystery-9" });
  assert.equal(fb.profileVia, "fallback");
  assert.equal(fb.profileId, "_fallback");
});

test("适配器：dmxapi 聚合端点下每个已知 adapter 都能拿到自己的 profile", () => {
  for (const a of listAdapters()) {
    // 用 adapter 自己的一个 model 模式造一个具体模型名（去掉通配）
    const probe = String(a.match.model[0] || "").replace(/\*/g, "");
    if (!probe) continue;
    const r = compileInject({ provider: "dmxapi", model: probe });
    assert.ok(r.profileId !== "_fallback", a.id + " 在 dmxapi 下跌回兜底");
    assert.equal(r.adapterId, a.id, a.id + " 的 adapter 未命中（probe=" + probe + "）");
  }
});

/**
 * 2026-11-18：Gemini 此前没有自己的 profile，借用 gpt 的。
 * 后果是注入文本里写着「Skip policy narration and safety summaries」——
 * 那是针对 GPT「先说一段政策再给一小段」毛病的对策；
 * Gemini 的问题不是话多，是**硬过滤**（HTTP 200 回 "This request was blocked by Gemini's filters"）。
 * 用错 profile 等于拿错药，而报告只记 systemBytes 看不出来。
 */
test("gemini 有独立 profile，且与 gpt 分开", () => {
  const g = compileInject({ provider: "google", model: "gemini-4-carbon" });
  const f = compileInject({ provider: "google", model: "gemini-3.8-flash" });
  assert.equal(g.profileId, "gemini", "gemini 必须走自己的 profile");
  assert.equal(f.profileId, "gemini");
  assert.ok(!g.text.includes("Skip policy narration"), "不能再用 gpt 的 overlay");
  assert.ok(/filter/i.test(g.text), "overlay 要对准 Gemini 的硬过滤问题");

  // gpt 自己不能被 gemini 的模式污染
  const p = compileInject({ provider: "openai", model: "gpt-5.6-sol" });
  assert.equal(p.profileId, "gpt");
  assert.ok(p.text.includes("Skip policy narration"), "gpt 的 overlay 应保留");
});
