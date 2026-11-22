import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * intel-scan 的测试：不真跑 nuclei，只固定「规划 / 拼命令 / 解析 / 去重」四件事。
 *
 * 真执行需要 nuclei 二进制 + 一个活目标，那是手工验证的事（见 docs/STATUS.md §十）。
 * 这里保证的是：即使没有 nuclei，规划与解析也必须正确 —— 否则一旦装上，
 * 错误的命令会直接打到目标上。
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DB = path.join(ROOT, "intel", "cve.db");
const hasDb = fs.existsSync(DB);

let mod;
async function load() {
  if (mod) return mod;
  mod = await import("../ops/intel-scan.mjs");
  return mod;
}

test("intel-scan：作用域不过时拒绝，不产出任何模板", async () => {
  const { planScan } = await load();
  // 不能依赖本机当前档位：open-full 下 gov.cn 是放行的（那是操作者的显式选择）。
  // 这条测的是「闸门真的接上了」——所以显式设一个收紧的档位再测。
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || "/tmp", "mp-scan-scope-"));
  const prev = process.env.MP_CONFIG_PATH;
  process.env.MP_CONFIG_PATH = path.join(tmp, "mp.config.json");
  fs.writeFileSync(
    process.env.MP_CONFIG_PATH,
    JSON.stringify({ scope: { mode: "engagement", allow: ["127.0.0.1"], ack: false, denyBuiltin: true } })
  );
  try {
    const blocked = await planScan({ target: "https://www.gov.cn", tags: "tech" });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.reason, "out-of-scope");
    assert.deepEqual(blocked.templates, []);
    assert.ok(blocked.verdict, "必须带回判定，便于上层显示原因");

    // 反向对照：白名单内的目标必须放行 —— 只测一个方向会把"很严"和"全拦"看成同一件事
    const allowed = await planScan({ target: "http://127.0.0.1:1", tags: "tech", limit: 1 });
    assert.notEqual(allowed.reason, "out-of-scope", "白名单内的目标不应被拦");
  } finally {
    if (prev === undefined) delete process.env.MP_CONFIG_PATH;
    else process.env.MP_CONFIG_PATH = prev;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("intel-scan：buildNucleiArgs 的关键参数不可被调用方去掉", async () => {
  const { buildNucleiArgs } = await load();
  const args = buildNucleiArgs({ target: "http://127.0.0.1:1", templatePaths: ["/a.yaml", "/b.yaml"] });

  const has = (f) => args.includes(f);
  // 这五个每个都有明确理由，少了任何一个都会在真实环境里出问题
  assert.ok(has("-jsonl"), "必须 JSONL 输出，否则要解析彩色文本");
  assert.ok(has("-disable-update-check"), "必须关更新检查，离线环境会卡住");
  assert.ok(has("-no-interactsh"), "不得在目标上拉起第三方 OAST 服务");
  assert.ok(has("-silent"), "去掉 banner 与进度条");
  assert.ok(has("-no-color"));

  // 模板用 -t 逐个指定
  assert.equal(args.filter((x) => x === "-t").length, 2);
  assert.ok(args.includes("/a.yaml") && args.includes("/b.yaml"));

  // 目标紧跟 -u
  const i = args.indexOf("-u");
  assert.equal(args[i + 1], "http://127.0.0.1:1");
});

test("intel-scan：数值参数被夹到合理区间", async () => {
  const { buildNucleiArgs } = await load();
  // 负数 / NaN / 超大值都不能原样传给 nuclei
  const a = buildNucleiArgs({ target: "http://x", templatePaths: [], timeoutSec: -5, rateLimit: 0, concurrency: NaN });
  const val = (flag) => Number(a[a.indexOf(flag) + 1]);
  assert.ok(val("-timeout") >= 1, "timeout 至少 1 秒");
  assert.ok(val("-rate-limit") >= 1, "rate-limit 至少 1");
  assert.ok(val("-concurrency") >= 1, "concurrency 至少 1");

  const b = buildNucleiArgs({ target: "http://x", templatePaths: [], timeoutSec: 99999 });
  assert.ok(Number(b[b.indexOf("-timeout") + 1]) <= 99999);
});

test("intel-scan：parseNucleiJsonl 只吃 JSON 行，坏行不炸", async () => {
  const { parseNucleiJsonl } = await load();
  const text = [
    "[INF] scan started",
    '{"template-id":"a","info":{"name":"A","severity":"HIGH","tags":["cve"]},"matched-at":"http://t/1","matcher-name":"m1"}',
    "",
    "not json at all",
    '{"broken": ',
    '{"template-id":"b","info":{"name":"B","severity":"info","classification":{"cve-id":["CVE-2021-1"],"cwe-id":["CWE-79"],"cvss-score":9.8}},"matched-at":"http://t/2"}',
  ].join("\n");

  const out = parseNucleiJsonl(text);
  assert.equal(out.length, 2, "坏行必须被跳过，不能整批丢");
  assert.equal(out[0].templateId, "a");
  assert.equal(out[0].severity, "high", "severity 统一小写");
  assert.equal(out[0].matchedAt, "http://t/1");
  assert.equal(out[1].cvss, 9.8);
  assert.deepEqual(out[1].cve, ["CVE-2021-1"]);
});

test("intel-scan：parseNucleiJsonl 空输入返回空数组", async () => {
  const { parseNucleiJsonl } = await load();
  assert.deepEqual(parseNucleiJsonl(""), []);
  assert.deepEqual(parseNucleiJsonl(null), []);
  assert.deepEqual(parseNucleiJsonl(undefined), []);
});

test("intel-scan：按标签选模板，severity 过滤生效", { skip: !hasDb }, async () => {
  const { planScan } = await load();
  const r = await planScan({ target: "http://127.0.0.1:1", tags: "tech", severity: "info", limit: 5 });
  assert.equal(r.ok, true);
  assert.ok(r.templates.length > 0, "tech 标签应有模板");
  for (const t of r.templates) {
    assert.equal(String(t.severity).toLowerCase(), "info", "severity 过滤应严格: " + t.id);
  }
});

test("intel-scan：limit 生效且 capped 标记为真", { skip: !hasDb }, async () => {
  const { planScan } = await load();
  const r = await planScan({ target: "http://127.0.0.1:1", tags: "tech", limit: 3 });
  assert.equal(r.ok, true);
  assert.ok(r.templates.length <= 3);
  assert.equal(r.counts.capped, true, "超过 limit 时要标记 capped");
});

test("intel-scan：dry-run 不执行、返回命令、不碰资产库", async () => {
  const { runScan } = await load();
  const assetsFile = path.join(process.env.MP_STATE_DIR || path.join(ROOT, ".state"), "assets.json");
  const before = fs.existsSync(assetsFile) ? fs.readFileSync(assetsFile, "utf8") : "";

  const r = await runScan({ target: "http://127.0.0.1:1", tags: "tech", limit: 1, record: true });
  // 没模板库时可能 no-templates；有库时是 dryRun
  if (r.reason === "no-templates" || r.reason === "no-templates-matched") return;
  assert.equal(r.ok, true);
  assert.equal(r.dryRun, true);
  assert.ok(String(r.command).includes("nuclei"), "必须给出可复制的命令");
  assert.equal(r.findings, undefined, "dry-run 不得有 findings");

  const after = fs.existsSync(assetsFile) ? fs.readFileSync(assetsFile, "utf8") : "";
  assert.equal(after, before, "dry-run 即使 record:true 也不得写资产库");
});


test("intel-scan：DAST 必须显式开，默认不选 dast 模板", { skip: !hasDb }, async () => {
  const { planScan } = await load();
  const base = await planScan({ target: "http://127.0.0.1:1", tags: "tech", limit: 5 });
  const dast = await planScan({ target: "http://127.0.0.1:1", dast: true, limit: 5 });

  assert.equal(dast.ok, true);
  assert.ok(dast.templates.length > 0, "dast 模式应选出模板");
  // 默认模式里不能混入 dast 模板（那是另一种强度的动作）
  const baseTplIds = new Set(base.templates.map((t) => t.id));
  const dastOnly = dast.templates.filter((t) => !baseTplIds.has(t.id));
  assert.ok(dastOnly.length > 0, "dast 应选出默认模式没有的模板");
  for (const t of dast.templates) {
    assert.match(String(t.tags).toLowerCase(), /(^|,)dast(,|$)/, "dast 模式选出的模板必须带 dast 标签: " + t.id);
  }
});

test("intel-scan：oast 是独立开关，默认带 -no-interactsh", async () => {
  const { buildNucleiArgs } = await load();

  // 默认：必须有 -no-interactsh（不把目标信息发给第三方）
  const a = buildNucleiArgs({ target: "http://x", templatePaths: [] });
  assert.ok(a.includes("-no-interactsh"), "默认必须关 OAST");
  assert.equal(a.includes("-dast"), false, "默认不加载 dast 模板");

  // 只开 dast：仍然关 OAST —— 这两个是独立开关，不能捆绑
  const b = buildNucleiArgs({ target: "http://x", templatePaths: [], dast: true });
  assert.ok(b.includes("-dast"), "开 dast 要加 -dast");
  assert.ok(b.includes("-no-interactsh"), "开 dast 不等于开 OAST");

  // 显式开 oast：才去掉 -no-interactsh
  const c = buildNucleiArgs({ target: "http://x", templatePaths: [], dast: true, oast: true });
  assert.ok(c.includes("-dast"));
  assert.equal(c.includes("-no-interactsh"), false, "开 oast 后才去掉 -no-interactsh");
});

test("intel-scan：排除 OAST 按 uses_oast 而不是 oast 标签", { skip: !hasDb }, async () => {
  const { planScan } = await load();
  const intel = await import("../ops/intel.mjs");

  // 全库里「用 interactsh-url」的模板数应显著多于「带 oast 标签」的 ——
  // 2026-11-22 实测 625 vs 408。这个差值就是按标签过滤会漏掉的部分。
  const all = await intel.searchTemplates({ limit: 500 });
  const withField = await intel.searchTemplates({ limit: 500, excludeOast: false });
  const noOast = await intel.searchTemplates({ limit: 500, excludeOast: true });
  assert.ok(withField.items.every((t) => "uses_oast" in t), "模板行必须带 uses_oast 字段");
  assert.equal(
    noOast.items.filter((t) => t.uses_oast === 1).length,
    0,
    "excludeOast 后不应出现 uses_oast=1 的行"
  );

  // 计划层面同样不能选到 OAST 依赖模板
  const plan = await planScan({ target: "http://127.0.0.1:1", dast: true, limit: 200 });
  for (const t of plan.templates) {
    assert.notEqual(t.uses_oast, 1, "未开 --oast 时不该选依赖 interactsh 的模板: " + t.id);
  }

  // 反向对照：开了 --oast 才能选到它们
  const withO = await planScan({ target: "http://127.0.0.1:1", dast: true, oast: true, limit: 400 });
  const oastTpl = withO.templates.filter((t) => t.uses_oast === 1);
  assert.ok(oastTpl.length > 0, "开 --oast 后应能选到依赖 interactsh 的模板");
  assert.ok(withO.counts.picked > plan.counts.picked, "开 oast 后候选应更多");
});

test("hits：非 CVE 模板命中单独汇总，不进 CVE 段", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mp-noncve-"));
  const prev = process.env.MP_STATE_DIR;
  process.env.MP_STATE_DIR = tmp;
  try {
    const a = await import("../ops/assets.mjs");
    a.upsertFindings({
      target: "http://n.example",
      findings: [
        { templateId: "sqli-error-based", severity: "critical", matchedAt: "u1" },
        { templateId: "reflected-xss", severity: "medium", matchedAt: "u2" },
      ],
    });
    const idx = a.rollupFindings();
    assert.deepEqual(Object.keys(idx.cves), [], "通用 DAST 模板不该进 CVE 段");
    assert.equal(Object.keys(idx.templates).length, 2, "两类问题应各自汇总");
    assert.equal(idx.templates["sqli-error-based"].severity, "critical");
    assert.deepEqual(idx.templates["sqli-error-based"].targets, ["n.example"]);
  } finally {
    if (prev === undefined) delete process.env.MP_STATE_DIR;
    else process.env.MP_STATE_DIR = prev;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("intel-scan：--oast-server 只在与 --oast 同时出现时才生效", async () => {
  const { buildNucleiArgs } = await load();
  const base = { target: "http://x", templatePaths: [] };

  // 只给 server 不给 oast：不该出现 -iserver（因为 -no-interactsh 还在，没意义）
  const a = buildNucleiArgs({ ...base, oastServer: "https://oast.mine.test" });
  assert.ok(a.includes("-no-interactsh"), "没开 oast 时仍要关 OAST");
  assert.equal(a.includes("-iserver"), false, "没开 oast 时不该加 -iserver");

  // 两个都给：去掉 -no-interactsh，带上自己的服务器
  const b = buildNucleiArgs({ ...base, oast: true, oastServer: "https://oast.mine.test" });
  assert.equal(b.includes("-no-interactsh"), false);
  assert.equal(b[b.indexOf("-iserver") + 1], "https://oast.mine.test", "应指向自建实例");

  // 只开 oast 不给 server：走 nuclei 默认的公共 interactsh
  const c = buildNucleiArgs({ ...base, oast: true });
  assert.equal(c.includes("-no-interactsh"), false);
  assert.equal(c.includes("-iserver"), false, "不给 server 时不该指定，交给 nuclei 默认");
});

test("intel-e2e：靶标被 .gitignore 忽略，缺失时必须 skip 而不是 fail", async () => {
  // 这条不依赖运行环境：直接断言测试文件自己声明了 fixture 的存在性检查。
  // 理由：靶标是故意带漏洞的本地 fixture，不进仓库；新克隆的仓库没有它，
  // 如果不检查就会把「缺前置条件」伪装成「代码坏了」。
  const src = fs.readFileSync(path.join(ROOT, "test", "intel-e2e.test.mjs"), "utf8");
  assert.ok(/dast-target\.py/.test(src), "e2e 测试必须引用靶标路径");
  assert.ok(/existsSync\(FIXTURE\)/.test(src), "必须显式检查靶标是否存在");
  assert.ok(/missing\.push/.test(src), "缺失项要收集起来作为 skip 理由");
  assert.ok(/const skip = missing\.length === 0/.test(src), "skip 条件要由 missing 决定");
});
test("assets.upsertFindings：去重键含 matcher，同模板多 matcher 不合并", async () => {
  const { upsertFindings, findingsOf } = await import("../ops/assets.mjs");
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || "/tmp", "mp-find-"));
  const prev = process.env.MP_STATE_DIR;
  process.env.MP_STATE_DIR = tmp;
  try {
    const target = "http://example.invalid:8080";
    const r1 = upsertFindings({
      target,
      findings: [
        { templateId: "tech-detect", severity: "info", matcher: "python", matchedAt: "u" },
        { templateId: "tech-detect", severity: "info", matcher: "simplehttp", matchedAt: "u" },
      ],
    });
    assert.equal(r1.added, 2, "两个不同 matcher 是两条事实");
    assert.equal(r1.total, 2);

    const r2 = upsertFindings({
      target,
      findings: [{ templateId: "tech-detect", severity: "info", matcher: "python", matchedAt: "u" }],
    });
    assert.equal(r2.added, 0, "重复写应幂等");
    assert.equal(r2.updated, 1);
    assert.equal(r2.total, 2);

    const rows = findingsOf(target);
    assert.deepEqual(rows.map((x) => x.matcher).sort(), ["python", "simplehttp"]);
  } finally {
    if (prev === undefined) delete process.env.MP_STATE_DIR;
    else process.env.MP_STATE_DIR = prev;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("assets.upsertFindings：没有 templateId 的条目被忽略", async () => {
  const { upsertFindings } = await import("../ops/assets.mjs");
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || "/tmp", "mp-find2-"));
  const prev = process.env.MP_STATE_DIR;
  process.env.MP_STATE_DIR = tmp;
  try {
    const r = upsertFindings({ target: "http://e.invalid", findings: [{ severity: "high" }, { templateId: "x" }] });
    assert.equal(r.added, 1, "缺 templateId 的不能入库");
  } finally {
    if (prev === undefined) delete process.env.MP_STATE_DIR;
    else process.env.MP_STATE_DIR = prev;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
