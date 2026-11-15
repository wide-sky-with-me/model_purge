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
