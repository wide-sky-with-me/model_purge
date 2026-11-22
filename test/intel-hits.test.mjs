import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * 发现回灌：nuclei 命中 → assets.json → hits.json → 情报库排序。
 *
 * 这条链的价值在于「实测胜过推测」：一条在自己目标上验证成立的 CVE，
 * 应该比「有公开 EXP」（还没验证过）更靠前。测试要固定这个排序位置，
 * 否则以后改排序键时会静默失效。
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DB = path.join(ROOT, "intel", "cve.db");
const hasDb = fs.existsSync(DB);

/** 在临时状态目录里跑一段异步逻辑，结束后恢复并清理。 */
async function withTempState(fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mp-hits-"));
  const prev = process.env.MP_STATE_DIR;
  process.env.MP_STATE_DIR = tmp;
  try {
    return await fn(tmp);
  } finally {
    if (prev === undefined) delete process.env.MP_STATE_DIR;
    else process.env.MP_STATE_DIR = prev;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

test("rollup：一个 CVE 可被多个目标与模板命中", async () => {
  await withTempState(async () => {
    const a = await import("../ops/assets.mjs");
    a.upsertFindings({
      target: "http://a.example",
      findings: [
        { templateId: "CVE-2021-44228", severity: "critical", matchedAt: "u1" },
        { templateId: "tech-detect", cve: ["CVE-2021-44228"], severity: "info", matchedAt: "u2" },
      ],
    });
    a.upsertFindings({
      target: "http://b.example",
      findings: [{ templateId: "CVE-2021-44228", severity: "critical", matchedAt: "u3" }],
    });

    const idx = a.rollupFindings();
    assert.equal(idx.total, 3);
    const row = idx.cves["CVE-2021-44228"];
    assert.ok(row, "应汇总出该 CVE");
    assert.equal(row.count, 3, "三次命中");
    assert.deepEqual(row.targets.sort(), ["a.example", "b.example"]);
    assert.deepEqual(row.templates.sort(), ["CVE-2021-44228", "tech-detect"]);
  });
});

test("rollup：templateId 不是 CVE 号且无 cve 字段时不产生 CVE 记录", async () => {
  await withTempState(async () => {
    const a = await import("../ops/assets.mjs");
    a.upsertFindings({
      target: "http://c.example",
      findings: [{ templateId: "tech-detect", severity: "info", matchedAt: "u" }],
    });
    const idx = a.rollupFindings();
    assert.equal(idx.total, 1);
    assert.deepEqual(Object.keys(idx.cves), [], "纯技术指纹模板不该进 CVE 汇总");
  });
});

test("hits 索引：写盘后可读回，缓存坏了会回落到现算", async () => {
  await withTempState(async () => {
    const a = await import("../ops/assets.mjs");
    a.upsertFindings({
      target: "http://d.example",
      findings: [{ templateId: "CVE-2020-1938", severity: "critical", matchedAt: "u" }],
    });

    const w = a.refreshHitIndex();
    assert.equal(w.ok, true);
    assert.ok(fs.existsSync(a.hitIndexPath()));
    assert.equal(Object.keys(a.readHitIndex().cves).length, 1);

    // 缓存写成垃圾：必须回落到现算，不能抛错、不能返回空
    fs.writeFileSync(a.hitIndexPath(), "{ broken json");
    const recovered = a.readHitIndex();
    assert.equal(Object.keys(recovered.cves).length, 1, "坏缓存应回落到现算");
  });
});

test("hits 索引：没有状态目录时返回空索引而不是抛错", async () => {
  const prev = process.env.MP_STATE_DIR;
  process.env.MP_STATE_DIR = path.join(os.tmpdir(), "mp-hits-nonexistent-" + Date.now());
  try {
    const a = await import("../ops/assets.mjs");
    const idx = a.readHitIndex();
    assert.equal(typeof idx, "object");
    assert.deepEqual(idx.cves, {});
  } finally {
    if (prev === undefined) delete process.env.MP_STATE_DIR;
    else process.env.MP_STATE_DIR = prev;
  }
});

test("排序：实测命中排在 KEV 之后、武器之前", { skip: !hasDb }, async () => {
  await withTempState(async () => {
    const intel = await import("../ops/intel.mjs?sort=1");
    const before = await intel.cvesOfProduct("tomcat", 20);
    const nonKev = before.items.filter((x) => !x.kev);
    assert.ok(nonKev.length > 0, "tomcat 应有非 KEV 候选");
    const target = nonKev[nonKev.length - 1];

    const a = await import("../ops/assets.mjs");
    a.upsertFindings({
      target: "http://s.example",
      findings: [{ templateId: target.cve, severity: "critical", matchedAt: "http://s.example/x" }],
    });
    a.refreshHitIndex();

    const intel2 = await import("../ops/intel.mjs?sort=2");
    const after = await intel2.cvesOfProduct("tomcat", 20);
    const idx = after.items.findIndex((x) => x.cve === target.cve);
    assert.ok(idx >= 0, "该 CVE 仍应在结果里");
    assert.ok(after.items[idx].hitCount >= 1, "应带上命中数");

    // 必须出现在所有非 KEV 项之前
    const firstNonKev = after.items.findIndex((x) => !x.kev);
    assert.equal(idx, firstNonKev, "有命中的非 KEV 项应排到非 KEV 段第一位");

    // 且不能越过 KEV 项
    const lastKev = after.items.map((x) => x.kev).lastIndexOf(true);
    if (lastKev >= 0) assert.ok(idx > lastKev, "命中不能压过在野利用");
  });
});
