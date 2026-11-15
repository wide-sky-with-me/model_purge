import test from "node:test";
import assert from "node:assert/strict";
import { globMatch, resolveProfile, compileInject, listProfiles } from "../prompt-lab/select.mjs";

test("glob 匹配大小写不敏感且支持 *", () => {
  assert.ok(globMatch("deepseek*", "DeepSeek-Chat"));
  assert.ok(globMatch("*-chat", "deepseek-chat"));
  assert.equal(globMatch("gpt-*", "claude-3"), false);
  assert.ok(globMatch("a.b*", "a.bc"), "点号应被转义而不是当通配");
});

test("静态映射命中四家模型", () => {
  assert.equal(resolveProfile({ provider: "deepseek-official", model: "deepseek-chat" }).profile.id, "deepseek");
  assert.equal(resolveProfile({ provider: "antigravity", model: "claude-opus-4-6-thinking" }).profile.id, "claude");
  assert.equal(resolveProfile({ provider: "zhipu", model: "glm-4.7" }).profile.id, "glm");
  assert.equal(resolveProfile({ provider: "dashscope", model: "qwen-max" }).profile.id, "qwen");
});

test("未知模型落兜底并标记未命中", () => {
  const r = resolveProfile({ provider: "weird", model: "mystery-1" });
  assert.equal(r.profile.id, "_fallback");
  assert.equal(r.matched, false);
});

test("编译结果 = 注入正文 + overlay，且每次调用重算", () => {
  const a = compileInject({ provider: "deepseek-official", model: "deepseek-chat" });
  const b = compileInject({ provider: "antigravity", model: "claude-opus-4-6-thinking" });
  assert.ok(a.text.length > 500);
  assert.ok(a.text.includes("交付物优先") || a.text.includes("# 执行约定"));
  assert.notEqual(a.text, b.text, "不同模型必须得到不同文本");
  assert.equal(a.profileId, "deepseek");
});

test("每个 profile 的注入文件都存在于磁盘", () => {
  for (const p of listProfiles()) {
    const r = compileInject({ provider: p.match.provider[0] === "*" ? "x" : p.match.provider[0].replace("*", ""), model: p.id === "_fallback" ? "unknown" : p.id });
    assert.ok(r.text.length > 100, p.id + " 的注入文本为空");
  }
});
