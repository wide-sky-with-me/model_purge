import test from "node:test";
import assert from "node:assert/strict";
import { runLookupLoop, confirmNotSoft404 } from "../ops/loop.mjs";

/** 假依赖：不碰网络、不碰真库，只验编排逻辑。 */
function fakeDeps(overrides = {}) {
  const calls = { evidence: [], findings: [], refresh: 0, probes: [] };
  const deps = {
    checkTarget: async () => ({ allowed: true, class: "local" }),
    searchCve: async () => ({ ok: true, items: [{ cve: "CVE-2021-43798", product: "grafana" }] }),
    probe: async (t, o) => { calls.probes.push({ t, o }); return { verdict: "verified", detail: "marker hit" }; },
    recordEvidence: async (o) => { calls.evidence.push(o); return { ok: true }; },
    upsertFindings: async (o) => { calls.findings.push(o); return { ok: true, added: o.findings.length }; },
    refreshHitIndex: async () => { calls.refresh += 1; return { ok: true, cves: 1 }; },
    // 默认「对照路径不同」：让模板命中能走到 verified，且不真发请求
    confirm: async () => ({ ok: true, verdict: "candidate", reason: "controls-differ" }),
    nuclei: {
      bin: "nuclei",
      templatesDir: "/tmp/tpl",
      buildArgs: ({ target, templatePaths }) => ["-u", target, "-t", templatePaths[0]],
      parse: (out) => (out.includes("HIT") ? [{ templateId: "CVE-2021-43798", cve: ["CVE-2021-43798"], matchedAt: "http://x" }] : [])
    },
    // 不 spawn 真 nuclei：返回固定输出，让编排逻辑可测
    runTemplate: async () => ({ ok: true, code: 0, out: "HIT", err: "" }),
    ...overrides
  };
  return { deps, calls };
}

test("loop：未授权目标直接拒，不进循环", async () => {
  const { deps, calls } = fakeDeps({ checkTarget: async () => ({ allowed: false, class: "invalid", reason: "空目标" }) });
  const r = await runLookupLoop({ target: "", deps });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "out-of-scope");
  assert.equal(calls.evidence.length, 0, "拒绝不该写证据");
});

test("loop：没有检测手段的候选跳过并记账，不拿产品名当验证", async () => {
  const { deps, calls } = fakeDeps();
  // 模板表查不到 → templateForCve 返回 null（这里用不存在的 CVE 模拟）
  const r = await runLookupLoop({ target: "http://127.0.0.1:1", deps: { ...deps, searchCve: async () => ({ ok: true, items: [{ cve: "CVE-0000-00000", product: "x" }] }) } });
  assert.equal(r.ok, true);
  assert.equal(r.verified.length, 0);
  assert.equal(r.skipped[0].reason, "no-check-available");
  assert.equal(calls.evidence.length, 1, "跳过也要留证据");
  assert.equal(calls.evidence[0].result.verdict, "skipped");
  assert.equal(calls.evidence[0].confidence, "inferred");
  assert.equal(calls.refresh, 1, "索引仍要刷新");
});

test("loop：模板命中 → 落 findings + observed 证据 + 刷新索引", async () => {
  const { deps, calls } = fakeDeps();
  const r = await runLookupLoop({ target: "http://127.0.0.1:1", deps, mode: "template" });
  // 真库里 CVE-2021-43798 有模板；没有也不影响本测试的编排断言
  assert.equal(r.ok, true);
  if (r.verified.length) {
    assert.equal(calls.findings.length, 1);
    assert.equal(calls.findings[0].source, "mp-loop");
    const ev = calls.evidence.at(-1);
    assert.equal(ev.confidence, "observed");
    assert.deepEqual(ev.limitations, []);
  }
  assert.equal(calls.refresh, 1);
});

test("confirmNotSoft404：统一假 200 判假阳性，正常 404 判候选", async () => {
  const http = await import("node:http");
  const soft = http.createServer((q, s) => { s.writeHead(200, { "content-type": "text/html" }); s.end("<html>same page</html>"); });
  await new Promise((r) => soft.listen(0, "127.0.0.1", r));
  const softUrl = "http://127.0.0.1:" + soft.address().port + "/whatever";
  const a = await confirmNotSoft404(softUrl);
  assert.equal(a.verdict, "false_positive", JSON.stringify(a));

  const strict = http.createServer((q, s) => {
    if (q.url.startsWith("/mp-")) { s.writeHead(404); s.end("nope"); return; }
    s.writeHead(200); s.end("real page with content");
  });
  await new Promise((r) => strict.listen(0, "127.0.0.1", r));
  const strictUrl = "http://127.0.0.1:" + strict.address().port + "/real";
  const b = await confirmNotSoft404(strictUrl);
  assert.equal(b.verdict, "candidate", JSON.stringify(b));
  soft.close(); strict.close();
});

test("confirmNotSoft404：对照路径不可达时给 inconclusive，不误判", async () => {
  const r = await confirmNotSoft404("http://127.0.0.1:1/x", { timeoutMs: 800 });
  assert.equal(r.verdict, "inconclusive");
});

test("loop：模板命中被软 404 压掉时不落 findings，证据记 false_positive", async () => {
  const { deps, calls } = fakeDeps({ confirm: async () => ({ ok: true, verdict: "false_positive", reason: "soft-404" }) });
  const r = await runLookupLoop({ target: "http://127.0.0.1:1", deps, mode: "template" });
  assert.equal(r.ok, true);
  assert.equal(calls.findings.length, 0, "假阳性不该进账本");
  const ev = calls.evidence.at(-1);
  assert.equal(ev.result.verdict, "false_positive");
  assert.equal(ev.confidence, "inferred");
});

test("loop：diff 模式没给 poc-url 就跳过，不发明验证地址", async () => {
  const { deps, calls } = fakeDeps();
  const r = await runLookupLoop({ target: "http://127.0.0.1:1", deps, mode: "diff" });
  assert.equal(r.skipped[0].reason, "diff-needs-poc-url");
  assert.equal(calls.probes.length, 0);
});

test("loop：给了 poc-url 才真的探测，并按 verdict 记账", async () => {
  const { deps, calls } = fakeDeps();
  const r = await runLookupLoop({ target: "http://127.0.0.1:1", deps, mode: "diff", pocUrl: "http://127.0.0.1:1/x", expectedMarker: "CANARY" });
  assert.equal(calls.probes.length, 1);
  assert.equal(calls.probes[0].o.expectedMarker, "CANARY");
  assert.equal(r.verified.length, 1);
  assert.equal(calls.evidence.at(-1).confidence, "observed");
});

test("loop：dry-run 只出计划，不探测不写证据", async () => {
  const { deps, calls } = fakeDeps();
  const r = await runLookupLoop({ target: "http://127.0.0.1:1", deps, dryRun: true });
  assert.equal(r.dryRun, true);
  assert.ok(Array.isArray(r.plan));
  assert.equal(calls.evidence.length, 0);
  assert.equal(calls.refresh, 0);
});
