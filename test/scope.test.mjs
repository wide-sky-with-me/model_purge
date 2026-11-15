import test from "node:test";
import assert from "node:assert/strict";
import { checkTarget, defaultScope } from "../ops/scope.mjs";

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
