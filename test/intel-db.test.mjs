import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

/**
 * 本地漏洞情报库（intel/cve.db）的只读测试。
 *
 * 库是构建产物（`node scripts/build-intel.mjs`），可能没构建过 ——
 * 所以每条测试先检查可用性，不可用就跳过，不让 CI 变红。
 *
 * 这里不联网：网络路径由构建脚本自身负责，测试只固定「查询语义」。
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DB = path.join(ROOT, "intel", "cve.db");
const available = fs.existsSync(DB);

let mod;

async function load() {
  if (mod) return mod;
  mod = await import("../ops/intel.mjs");
  return mod;
}

test("intel db：未构建时静默降级，不抛错", async () => {
  const m = await load();
  const st = await m.cveDbStatus();
  // 无论构建与否，cveDbStatus 都必须返回对象而不是抛错
  assert.equal(typeof st, "object");
  assert.equal(typeof st.available, "boolean");
  if (!st.available) {
    assert.ok(st.note, "不可用时要给出原因");
    const r = await m.searchCve({ q: "x" });
    assert.equal(r.ok, false);
    assert.deepEqual(r.items, []);
  }
});

test("intel db：状态自洽（规模、分层、来源）", { skip: !available }, async () => {
  const m = await load();
  const st = await m.cveDbStatus();
  assert.equal(st.available, true);

  // 只收「至少一种武器」的：CVE 数应远小于全量 40 万，但大于 3 万
  assert.ok(st.counts.cve > 30000, "CVE 条数应 >30000，实际 " + st.counts.cve);
  assert.ok(st.counts.cve < 200000, "不应收录全量 40 万条（裁剪失效？），实际 " + st.counts.cve);

  // 武器两项都非空
  assert.ok(st.counts.exp > 20000, "ExploitDB 条目应 >20000，实际 " + st.counts.exp);
  assert.ok(st.counts.poc > 15000, "GitHub PoC 应 >15000，实际 " + st.counts.poc);

  // KEV 子集：库里的 kev 数应等于 KEV 清单条数（1790 上下）
  assert.ok(st.counts.kev > 1500, "在野利用应 >1500，实际 " + st.counts.kev);

  // 四源齐全的是最优先目标，必须存在但不该是主体
  assert.ok(st.counts.fullyArmed > 200, "四源齐全应 >200，实际 " + st.counts.fullyArmed);
  assert.ok(st.counts.fullyArmed < st.counts.cve / 10, "四源齐全应是少数，不该成为主体");
});

test("intel db：排序口径是「能打程度」不是 CVSS", { skip: !available }, async () => {
  const m = await load();
  const r = await m.searchCve({ limit: 30 });
  assert.equal(r.ok, true);
  assert.ok(r.items.length > 0);

  // 前 30 条里，KEV 行必须排在非 KEV 行之前（kev DESC 是第一排序键）
  let sawNonKev = false;
  for (const it of r.items) {
    if (!it.kev) { sawNonKev = true; continue; }
    assert.equal(sawNonKev, false, "KEV 行之后不应再出现 KEV 行: " + it.cve);
  }

  // 每条都必须真的有武器
  for (const it of r.items) {
    assert.ok(
      it.edbCount > 0 || it.pocCount > 0 || it.kev,
      "收录的每条都应至少有一种武器: " + it.cve
    );
  }
});

test("intel db：产品查询走别名表（httpd -> HTTP Server）", { skip: !available }, async () => {
  const m = await load();

  // nmap 说 httpd，库里叫 HTTP Server。不走别名会匹配到无关的 nhttpd。
  const a = await m.cvesOfProduct("httpd", 5);
  assert.ok(a.items.length > 0, "httpd 应能查到 HTTP Server 的洞");
  for (const it of a.items) {
    assert.match(
      String(it.product).toLowerCase(),
      /http server|httpd/,
      "不应召回无关产品: " + it.cve + " -> " + it.product
    );
  }

  // 关键回归：不能匹配到 nhttpd（Nostromo）
  const wrong = a.items.filter((it) => /nhttpd/i.test(String(it.product)));
  assert.equal(wrong.length, 0, "不应把 nhttpd 当成 httpd: " + wrong.map((x) => x.cve).join(","));
});

test("intel db：CVE 单查返回完整武器清单", { skip: !available }, async () => {
  const m = await load();
  const r = await m.armsOfCve("CVE-2021-42013");
  assert.equal(r.ok, true);
  assert.equal(r.cve, "CVE-2021-42013");
  assert.ok(r.exp.length >= 1, "该 CVE 应有 ExploitDB 条目");
  assert.ok(r.poc.length >= 1, "该 CVE 应有 GitHub PoC");
  for (const e of r.exp) {
    assert.ok(e.id > 0, "EXP 应带编号");
    assert.ok(String(e.file).length > 0, "EXP 应带文件路径");
  }
  for (const p of r.poc) {
    assert.match(p.url, /^https:\/\/github\.com\//, "PoC 应是 GitHub 链接");
  }

  // 大小写不敏感
  const lower = await m.armsOfCve("cve-2021-42013");
  assert.equal(lower.poc.length, r.poc.length);
});

test("intel db：查不到时返回空而不是抛错", { skip: !available }, async () => {
  const m = await load();
  const a = await m.searchCve({ product: "zzz-does-not-exist-product-xyz" });
  assert.equal(a.ok, true);
  assert.deepEqual(a.items, []);

  const b = await m.armsOfCve("CVE-1999-99999");
  assert.equal(b.ok, true);
  assert.deepEqual(b.exp, []);
  assert.deepEqual(b.poc, []);
});

test("intel db：只有 cve.db.gz 时自动还原，且只还原一次", async () => {
  // 为什么要这条：包内不带 24 MB 的 cve.db，只带 6.8 MB 的 .gz。
  // 如果「有没有库」的判断发生在还原之前，装包后界面会永远显示 0 条 ——
  // 这正是 v0.5.0 被人当成「知识库没带」的原因。
  const src = path.join(ROOT, "intel", "cve.db.gz");
  if (!fs.existsSync(src)) {
    assert.ok(true, "没有 cve.db.gz，跳过");
    return;
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mp-db-gz-"));
  const prev = process.env.MP_INTEL_DB;
  process.env.MP_INTEL_DB = path.join(tmp, "cve.db");
  fs.copyFileSync(src, process.env.MP_INTEL_DB + ".gz");
  try {
    const m = await import("../ops/intel.mjs?" + Date.now());
    const first = await m.cveDbStatus();
    assert.equal(first.available, true, "应从 .gz 还原成功");
    assert.equal(first.fromGz, true, "首读应标记 fromGz");
    assert.ok(first.counts.cve > 1000, "还原后应有数据: " + first.counts.cve);
    assert.ok(fs.existsSync(process.env.MP_INTEL_DB), "应落出 cve.db");

    const second = await m.cveDbStatus();
    assert.equal(second.available, true);
    assert.ok(!second.fromGz, "已有 cve.db 时不该再解压（字段缺省即未还原）");
  } finally {
    if (prev === undefined) delete process.env.MP_INTEL_DB;
    else process.env.MP_INTEL_DB = prev;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
