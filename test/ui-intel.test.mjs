import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createServer } from "../ui/server.mjs";

/**
 * 情报页的 API 契约。
 *
 * 这里固定四件不能变的事：
 *   1. 库没构建时返回 ok:false 而不是抛错（页面要能显示「未构建」而不是白屏）
 *   2. 扫描默认只规划 —— 不带 confirm 绝不执行
 *   3. confirm 但没 ack 必须拒绝（网页误点的最后一道闸）
 *   4. 风险提示字段（skippedByOast）必须出现在响应里
 *      —— CLI 有这条提示，网页丢了就等于没做
 */

const hasDb = fs.existsSync(path.join(path.dirname(new URL(import.meta.url).pathname), "..", "intel", "cve.db"));

function withServer(fn) {
  return async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mp-ui-intel-"));
    const prev = { MP_STATE_DIR: process.env.MP_STATE_DIR, MP_CONFIG_PATH: process.env.MP_CONFIG_PATH };
    process.env.MP_STATE_DIR = path.join(tmp, "state");
    process.env.MP_CONFIG_PATH = path.join(tmp, "mp.config.json");
    const server = createServer();
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const base = "http://127.0.0.1:" + server.address().port;
    try {
      await fn(base, tmp);
    } finally {
      await new Promise((r) => server.close(r));
      for (const [k, v] of Object.entries(prev)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  };
}

const post = async (base, body) =>
  (await fetch(base + "/api/intel/scan", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  })).json();

test("情报页：页面含新视图与全部控件", withServer(async (base) => {
  const html = await (await fetch(base + "/")).text();
  for (const id of ["view-intel", "intel-kpis", "intel-rows", "intel-scan-target", "intel-hits", "intel-scan-ack"]) {
    assert.ok(html.includes('id="' + id + '"'), "页面应包含 #" + id);
  }
  assert.ok(html.includes('data-view="intel"'), "导航应有情报入口");
  // 快捷键提示要跟着更新，否则 8 个视图只标了 1–7
  assert.match(html, /1<\/kbd>–<kbd>8/, "快捷键提示应为 1–8");
}));

test("情报页：status 返回库规模与命中汇总（库缺失时也要 ok 响应结构）", withServer(async (base) => {
  const d = await (await fetch(base + "/api/intel/status")).json();
  assert.equal(typeof d, "object");
  assert.ok("db" in d, "必须带 db 字段");
  assert.ok("hits" in d, "必须带 hits 字段");
  assert.ok("sync" in d, "必须带 sync 字段");
  assert.ok("nuclei" in d, "必须带 nuclei 字段");
  if (d.ok && d.db && d.db.available) {
    assert.ok(d.db.counts.cve > 30000, "CVE 条数应 >30000，实际 " + d.db.counts.cve);
    assert.ok(d.db.counts.templates > 10000, "模板数应 >10000");
  }
}));

test("情报页：cve 查询与单条详情", { skip: hasDb ? false : "intel/cve.db 未构建" }, withServer(async (base) => {
  const list = await (await fetch(base + "/api/intel/cve?product=tomcat&limit=5")).json();
  assert.equal(list.ok, true);
  assert.ok(list.items.length > 0, "tomcat 应有结果");
  for (const it of list.items) {
    assert.ok(it.cve, "每条必须带 cve");
    assert.equal(typeof it.edbCount, "number");
    assert.equal(typeof it.tplCount, "number");
  }
  // 排序：KEV 在非 KEV 之前
  let sawNonKev = false;
  for (const it of list.items) {
    if (!it.kev) sawNonKev = true;
    else assert.equal(sawNonKev, false, "KEV 行之后不应再有 KEV 行: " + it.cve);
  }

  const one = await (await fetch(base + "/api/intel/cve?cve=CVE-2021-42013")).json();
  assert.equal(one.ok, true);
  assert.equal(one.item.cve, "CVE-2021-42013");
  assert.ok(one.arms.exp.length >= 1, "应有 ExploitDB 条目");
  assert.ok(one.arms.poc.length >= 1, "应有 GitHub PoC");
}));

test("情报页：模板查询不带 oast 时排除依赖回调的模板", { skip: hasDb ? false : "intel/cve.db 未构建" }, withServer(async (base) => {
  const noOast = await (await fetch(base + "/api/intel/templates?tags=dast&limit=100")).json();
  for (const t of noOast.items) {
    assert.notEqual(t.uses_oast, 1, "未开 oast 时不该返回依赖 interactsh 的模板: " + t.id);
  }
  const withOast = await (await fetch(base + "/api/intel/templates?tags=dast&limit=100&oast=1")).json();
  assert.ok(withOast.items.length > noOast.items.length, "开 oast 后候选应更多");
}));

test("情报页：scan 缺目标直接拒绝", withServer(async (base) => {
  const r = await post(base, {});
  assert.equal(r.ok, false);
  assert.equal(r.reason, "no-target");
}));

test("情报页：scan 默认只规划，不执行", withServer(async (base) => {
  const r = await post(base, { target: "http://127.0.0.1:1", q: "tech-detect", limit: 2 });
  if (r.reason === "no-templates") return; // 没装模板库时跳过
  assert.equal(r.ok, true);
  assert.equal(r.dryRun, true, "不带 confirm 必须只规划");
  assert.equal(r.findings, undefined, "dry-run 不应有 findings");
  assert.ok(String(r.command).includes("nuclei"), "必须返回可复核的命令");
}));

test("情报页：scan 带 confirm 但没 ack → 拒绝且仍返回计划", withServer(async (base) => {
  const r = await post(base, { target: "http://127.0.0.1:1", q: "tech-detect", limit: 2, confirm: true });
  if (r.reason === "no-templates") return;
  assert.equal(r.ok, false);
  assert.equal(r.reason, "need-ack");
  assert.ok(r.plan, "拒绝时仍应返回计划，便于确认要跑什么");
}));

test("情报页：scan 的 ack 值写错也拒绝", withServer(async (base) => {
  const r = await post(base, { target: "http://127.0.0.1:1", q: "tech-detect", confirm: true, ack: "yes" });
  if (r.reason === "no-templates") return;
  assert.equal(r.ok, false);
  assert.equal(r.reason, "need-ack");
}));

test("情报页：规划结果里必须带 OAST 跳过数（网页不能丢这条提示）", { skip: hasDb ? false : "intel/cve.db 未构建" }, withServer(async (base) => {
  const r = await post(base, { target: "http://127.0.0.1:1", dast: true, limit: 40 });
  if (r.reason === "no-templates") return;
  assert.equal(r.ok, true);
  const sk = r.plan.counts.skippedByOast;
  assert.ok(sk, "必须有 skippedByOast 字段");
  assert.ok(sk.count > 0, "不开 oast 时 dast 模板应有被跳过的，实际 " + sk.count);
  assert.ok(sk.bySev && Object.keys(sk.bySev).length > 0, "必须带严重度分布");
  assert.ok(Object.prototype.hasOwnProperty.call(sk.bySev, "critical"), "应含 critical 计数");
}));

test("情报页：hits 返回两段（带 CVE 与非 CVE）", withServer(async (base) => {
  const d = await (await fetch(base + "/api/intel/hits")).json();
  assert.equal(d.ok, true);
  assert.ok(d.index, "必须带 index");
  assert.equal(typeof d.index.cves, "object", "必须有 cves 段");
  assert.equal(typeof d.index.templates, "object", "必须有 templates 段");
  assert.equal(typeof d.assets, "number");
  assert.equal(typeof d.findings, "number");
}));
test("情报页：scan/start 缺 ack 时 400，且不创建作业", withServer(async (base) => {
  const r = await (await fetch(base + "/api/intel/scan/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ target: "http://127.0.0.1:1", confirm: true }),
  })).json();
  assert.equal(r.ok, false);
  assert.equal(r.reason, "need-ack");
  assert.equal(r.id, undefined, "被拒绝时不应产出作业 id");
}));

test("情报页：scan/start + scan/stream 走 SSE，事件顺序固定", withServer(async (base) => {
  const st = await (await fetch(base + "/api/intel/scan/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ target: "http://127.0.0.1:1", q: "tech-detect", limit: 1, confirm: true, ack: "I am authorized" }),
  })).json();
  if (!st.ok) return; // 没装模板库时返回 ok:false，跳过
  assert.ok(st.id, "应返回作业 id");

  // 未知 id 必须 404，不能挂住连接
  const bad = await fetch(base + "/api/intel/scan/stream?id=nope");
  assert.equal(bad.status, 404);

  const resp = await fetch(base + "/api/intel/scan/stream?id=" + st.id);
  assert.ok(String(resp.headers.get("content-type") || "").includes("text/event-stream"), "必须是 SSE");
  const reader = resp.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  const phases = [];
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf(String.fromCharCode(10, 10))) >= 0) {
      const line = buf.slice(0, i).replace(/^data: /, "");
      buf = buf.slice(i + 2);
      if (!line.trim()) continue;
      let e;
      try { e = JSON.parse(line); } catch { continue; }
      phases.push(e.phase);
    }
    if (phases.includes("closed")) break;
  }
  assert.ok(phases.includes("planning"), "应有 planning；实际 " + phases.join(","));
  assert.ok(phases.includes("planned"), "应有 planned");
  assert.ok(phases.includes("closed"), "结束时应发 closed");
  // 顺序：planning 必须在 planned 之前
  assert.ok(phases.indexOf("planning") < phases.indexOf("planned"), "planning 应先于 planned");
}));

test("情报页：sync 未配 base 时 skipped 而不是报错", withServer(async (base) => {
  const prev = process.env.MP_INTEL_BASE;
  delete process.env.MP_INTEL_BASE;
  try {
    const r = await (await fetch(base + "/api/intel/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    })).json();
    assert.equal(r.skipped, true);
    assert.equal(r.reason, "no-base");
  } finally {
    if (prev !== undefined) process.env.MP_INTEL_BASE = prev;
  }
}));

test("情报页：build 端点存在且返回退出码", withServer(async (base, tmp) => {
  // 只验路由存在与响应形状，不真跑完整构建。
  // 关键：让构建写到临时目录（MP_INTEL_OUT），否则一次测试就会把生产库
  // 替换成「不带模板」的版本 —— 2026-11-22 踩过，14 条 e2e 因此全红。
  const prevOut = process.env.MP_INTEL_OUT;
  process.env.MP_INTEL_OUT = path.join(tmp, "intel-build-test");
  let r;
  try {
    r = await (await fetch(base + "/api/intel/build", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ offline: true, templates: "/nonexistent-templates-dir" }),
    })).json();
  } finally {
    if (prevOut === undefined) delete process.env.MP_INTEL_OUT;
    else process.env.MP_INTEL_OUT = prevOut;
  }
  assert.equal(typeof r.ok, "boolean", "必须返回 ok");
  assert.ok("exitCode" in r || "error" in r, "必须带 exitCode 或 error");
}));
test("情报页：按目标反查返回该目标的全部发现", withServer(async (base, tmp) => {
  const prevState = process.env.MP_STATE_DIR;
  const prevRt = process.env.MP_REDTEAM_ROOT;
  process.env.MP_STATE_DIR = path.join(tmp, "state-target");
  process.env.MP_REDTEAM_ROOT = path.join(tmp, "rt-target");
  try {
    const a = await import("../ops/assets.mjs");
    a.upsertFindings({
      target: "http://10.0.0.9:8080/x?id=1",
      findings: [
        { templateId: "sqli-error-based", name: "SQLi", severity: "critical", matchedAt: "http://10.0.0.9:8080/x?id=1%27" },
        { templateId: "reflected-xss", name: "XSS", severity: "medium", matchedAt: "http://10.0.0.9:8080/x?id=1" },
      ],
    });
    const d = await (await fetch(base + "/api/intel/target?target=" + encodeURIComponent("http://10.0.0.9:8080/x?id=1"))).json();
    assert.equal(d.ok, true);
    assert.equal(d.count, 2, "应返回两条发现");
    assert.equal(d.bySev.critical, 1);
    assert.equal(d.bySev.medium, 1);
  } finally {
    if (prevState === undefined) delete process.env.MP_STATE_DIR;
    else process.env.MP_STATE_DIR = prevState;
    if (prevRt === undefined) delete process.env.MP_REDTEAM_ROOT;
    else process.env.MP_REDTEAM_ROOT = prevRt;
  }
}));

test("情报页：按目标反查缺 target 时 400", withServer(async (base) => {
  const r = await fetch(base + "/api/intel/target");
  assert.equal(r.status, 400);
  const d = await r.json();
  assert.equal(d.ok, false);
}));

test("情报页：build/start 缺 confirm 时拒绝", withServer(async (base) => {
  const r = await (await fetch(base + "/api/intel/build/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ offline: true }),
  })).json();
  assert.equal(r.ok, false);
  assert.equal(r.reason, "need-confirm");
}));

test("情报页：sync/start 起作业并走 SSE", withServer(async (base) => {
  const prev = process.env.MP_INTEL_BASE;
  delete process.env.MP_INTEL_BASE;
  try {
    const st = await (await fetch(base + "/api/intel/sync/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    })).json();
    assert.equal(st.ok, true);
    assert.ok(st.id);
    const txt = await (await fetch(base + "/api/intel/scan/stream?id=" + st.id)).text();
    assert.ok(txt.includes("no-base") || txt.includes("跳过"), "应报告未配 base 并跳过");
    assert.ok(txt.includes("closed"), "应发 closed");
  } finally {
    if (prev !== undefined) process.env.MP_INTEL_BASE = prev;
  }
}));

test("落库桥接：nuclei 发现写进 vendor vuln 表且幂等", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mp-vuln-"));
  const prev = process.env.MP_REDTEAM_ROOT;
  process.env.MP_REDTEAM_ROOT = tmp;
  try {
    const rt = await import("../ops/redteam.mjs");
    const f = [{ templateId: "sqli-error-based", name: "SQLi", severity: "critical", matchedAt: "http://h/x?id=1%27" }];
    const r1 = await rt.ingestFindingsToVuln({ target: "http://h/x?id=1", findings: f });
    assert.equal(r1.ok, true);
    assert.equal(r1.added, 1, "首次应新增");
    assert.ok(r1.assetId, "应回带 assetId");
    const r2 = await rt.ingestFindingsToVuln({ target: "http://h/x?id=1", findings: f });
    assert.equal(r2.added, 0, "重复写不应新增");
    assert.equal(r2.updated, 1, "重复写应更新");
    const s = await rt.store();
    const st = s.vulnStats(r1.engagement);
    assert.equal(st.total, 1, "库里应只有一条 vuln");
    assert.equal(st.bySeverity.critical, 1);
  } finally {
    if (prev === undefined) delete process.env.MP_REDTEAM_ROOT;
    else process.env.MP_REDTEAM_ROOT = prev;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
