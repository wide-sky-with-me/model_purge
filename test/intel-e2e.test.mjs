import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

/**
 * 端到端：对本地靶标真跑 nuclei，验证「扫描 → 发现 → 回灌 → 排序」整条链。
 *
 * 为什么要有这组测试：前面所有 scan 测试都只验「规划」与「解析」，
 * 没有一条证明「模板真的会命中」。而 DAST 的行为高度依赖 URL 是否带参数 ——
 * 2026-11-22 就是在无参数 URL 上跑，12 个模板全部 0 命中，看起来像引擎坏了。
 *
 * 依赖：nuclei 二进制 + 模板库。两者缺一个就整组 skip，不让 CI 变红。
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DB = path.join(ROOT, "intel", "cve.db");
const TEMPLATES = process.env.MP_NUCLEI_TEMPLATES || path.join(os.homedir(), "nuclei-templates");

function nucleiAvailable() {
  const bin = process.env.MP_NUCLEI_BIN || "nuclei";
  try {
    const r = spawn(bin, ["-version"], { stdio: "ignore" });
    r.unref();
    return true;
  } catch {
    return false;
  }
}

/**
 * 靶标被 .gitignore 忽略（它是故意带漏洞的本地 fixture，不该随仓库分发）。
 * 所以这里必须显式检查它存不存在 —— 否则新克隆的仓库会因为没有 fixture 而报
 * 「8 秒内未能起来」，把「缺前置条件」伪装成「代码坏了」。
 */
const FIXTURE = path.join(ROOT, "lab", "fixtures", "dast-target.py");
const missing = [];
if (!fs.existsSync(DB)) missing.push("intel/cve.db");
if (!fs.existsSync(TEMPLATES)) missing.push("nuclei-templates");
if (!fs.existsSync(FIXTURE)) missing.push("lab/fixtures/dast-target.py");
if (!nucleiAvailable()) missing.push("nuclei 二进制");
const skip = missing.length === 0 ? false : "缺少前置：" + missing.join(" / ");

/** 起靶标，返回 { port, close }。 */
async function startFixture(opts = {}) {
  const script = FIXTURE;
  // 让内核分配端口：先拿一个空闲端口再传给它
  const net = await import("node:net");
  const port = await new Promise((res, rej) => {
    const srv = net.createServer();
    srv.once("error", rej);
    srv.listen(0, "127.0.0.1", () => {
      const p = srv.address().port;
      srv.close(() => res(p));
    });
  });

  const env = { ...process.env };
  // ssrf: true 时靶标会真的出网取 url 参数（用于验证 OAST 回调链路）
  if (opts.ssrf) env.MP_FIXTURE_SSRF = "1";
  const child = spawn("python3", [script, String(port)], { stdio: ["ignore", "pipe", "pipe"], env });
  const up = await new Promise((res) => {
    let buf = "";
    const timer = setTimeout(() => res(false), 8000);
    child.stdout.on("data", (b) => {
      buf += b.toString();
      if (buf.includes("listening")) {
        clearTimeout(timer);
        res(true);
      }
    });
  });
  if (!up) {
    try { child.kill("SIGKILL"); } catch { /* 已退出 */ }
    throw new Error("fixture 未能在 8 秒内起来");
  }
  return {
    port,
    base: "http://127.0.0.1:" + port,
    close: () =>
      new Promise((r) => {
        try { child.kill("SIGKILL"); } catch { /* 已退出 */ }
        r();
      }),
  };
}

test("端到端：DAST 在带参 URL 上真的命中 SQLi", { skip }, async () => {
  const fx = await startFixture();
  try {
    const { runScan } = await import("../ops/intel-scan.mjs");
    const r = await runScan({
      target: fx.base + "/product?id=1",
      dast: true,
      severity: "critical",
      limit: 10,
      confirm: true,
      timeoutMs: 120000,
    });
    assert.equal(r.ok, true);
    assert.ok(r.counts.templatesRun > 0, "应有模板被执行");
    const hit = (r.findings || []).find((f) => f.templateId === "sqli-error-based");
    assert.ok(hit, "应在靶标上命中 sqli-error-based；实际: " +
      JSON.stringify((r.findings || []).map((f) => f.templateId)));
    assert.equal(hit.severity, "critical");
    assert.ok(hit.matchedAt.includes("/product"), "命中点应带参数: " + hit.matchedAt);
  } finally {
    await fx.close();
  }
});

test("端到端：DAST 在无参 URL 上不命中（参数是 DAST 的前提）", { skip }, async () => {
  const fx = await startFixture();
  try {
    const { runScan } = await import("../ops/intel-scan.mjs");
    // 同一个靶标，但给不带参数的根路径 —— DAST 没有可变的点，必然 0 命中。
    // 这条测试固定的是「DAST 需要参数」这个前提，不是「靶标没洞」。
    const r = await runScan({
      target: fx.base + "/",
      dast: true,
      severity: "critical",
      limit: 10,
      confirm: true,
      timeoutMs: 120000,
    });
    assert.equal(r.ok, true);
    assert.equal(r.findings.length, 0, "无参数时 DAST 不该产出命中");
  } finally {
    await fx.close();
  }
});

test("端到端：命中回灌后可被 mp intel hits 读到", { skip }, async () => {
  const fx = await startFixture();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mp-e2e-"));
  const prev = process.env.MP_STATE_DIR;
  process.env.MP_STATE_DIR = tmp;
  try {
    const { runScan } = await import("../ops/intel-scan.mjs");
    const r = await runScan({
      target: fx.base + "/product?id=1",
      dast: true,
      severity: "critical",
      limit: 10,
      confirm: true,
      record: true,
      timeoutMs: 120000,
    });
    assert.equal(r.ok, true);
    assert.ok(r.findings.length > 0, "应先有命中");
    assert.ok(r.recorded && r.recorded.ok, "应回填成功");

    const a = await import("../ops/assets.mjs");
    const idx = a.readHitIndex();
    assert.equal(idx.total > 0, true, "索引应有发现");
    assert.ok(idx.templates["sqli-error-based"], "非 CVE 命中应进 templates 段");
    assert.equal(idx.templates["sqli-error-based"].count >= 1, true);
  } finally {
    if (prev === undefined) delete process.env.MP_STATE_DIR;
    else process.env.MP_STATE_DIR = prev;
    fs.rmSync(tmp, { recursive: true, force: true });
    await fx.close();
  }
});


test("端到端：公共 OAST 能收到真实回调（blind-ssrf）", {
  // 这条要真实出网（靶标去取 oast.xxx 域名，interactsh 记录交互）。
  // 缺网络/模板/fixture 时跳过，不让 CI 变红。
  skip: skip ? skip : (process.env.MP_SKIP_NETWORK_TESTS === "1" ? "MP_SKIP_NETWORK_TESTS=1" : false),
}, async (t) => {
  const fx = await startFixture({ ssrf: true });
  // 这条测的是**公共** OAST 的连通性，必须屏蔽本机的 intel/oast.json：
  // 否则 runScan 会解析到自建实例，而靶标（本机 fake-IP 代理）回连不到自建实例，
  // 用例就会以「没收到回调」失败，原因与真实缺陷无关。
  const savedOast = {
    cfg: process.env.MP_OAST_CONFIG,
    srv: process.env.MP_OAST_SERVER,
    tok: process.env.MP_OAST_TOKEN,
  };
  const isolatedCfg = fs.mkdtempSync(path.join(os.tmpdir(), "mp-oast-none-")) + "/absent.json";
  process.env.MP_OAST_CONFIG = isolatedCfg;
  delete process.env.MP_OAST_SERVER;
  delete process.env.MP_OAST_TOKEN;
  t.after(() => {
    for (const [k, v] of [["MP_OAST_CONFIG", savedOast.cfg], ["MP_OAST_SERVER", savedOast.srv], ["MP_OAST_TOKEN", savedOast.tok]]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    fs.rmSync(path.dirname(isolatedCfg), { recursive: true, force: true });
  });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mp-oast-"));
  const prev = process.env.MP_STATE_DIR;
  process.env.MP_STATE_DIR = tmp;
  try {
    const { runScan } = await import("../ops/intel-scan.mjs");
    const r = await runScan({
      target: fx.base + "/fetch?url=http://placeholder",
      dast: true,
      oast: true,
      q: "blind-ssrf",
      limit: 1,
      confirm: true,
      record: true,
      timeoutMs: 180000,
    });
    assert.equal(r.ok, true);
    assert.ok(r.plan.counts.picked >= 1, "应选中 blind-ssrf");
    const hit = (r.findings || []).find((f) => f.templateId === "blind-ssrf");
    assert.ok(
      hit,
      "应命中 blind-ssrf（需要真实出网 + 公共 OAST）；实际: " +
        JSON.stringify((r.findings || []).map((f) => f.templateId))
    );
    // 命中点里应带真实的 OAST 域名，说明载荷确实注入了
    assert.match(String(hit.matchedAt), /oast.(pro|me|fun|live|site|online)/, "命中点应含 OAST 域名: " + hit.matchedAt);
  } finally {
    if (prev === undefined) delete process.env.MP_STATE_DIR;
    else process.env.MP_STATE_DIR = prev;
    fs.rmSync(tmp, { recursive: true, force: true });
    await fx.close();
  }
});

test("端到端：不开 --oast 时 blind-ssrf 被过滤（并报出跳过数）", { skip }, async () => {
  const { planScan } = await import("../ops/intel-scan.mjs");
  const r = await planScan({ target: "http://127.0.0.1:1", dast: true, q: "blind-ssrf", limit: 10 });
  assert.deepEqual(r.templates.map((t) => t.id), [], "不开 oast 不该选中依赖回调的模板");
  assert.ok(r.counts.skippedByOast.count >= 1, "必须报出被跳过的数量，不能静默");
  assert.ok(r.counts.skippedByOast.ids.includes("blind-ssrf"), "被跳过的列表里应含 blind-ssrf");
});
test("端到端：指纹模板能识别靶标（tech-detect）", { skip }, async () => {
  const fx = await startFixture();
  try {
    const { runScan } = await import("../ops/intel-scan.mjs");
    const r = await runScan({
      target: fx.base + "/",
      q: "tech-detect",
      limit: 1,
      confirm: true,
      timeoutMs: 60000,
    });
    assert.equal(r.ok, true);
    assert.ok(r.findings.length > 0, "tech-detect 应识别出靶标的服务端");
    const matchers = r.findings.map((f) => f.matcher);
    assert.ok(matchers.includes("python"), "应识别出 python；实际: " + matchers.join(","));
  } finally {
    await fx.close();
  }
});
