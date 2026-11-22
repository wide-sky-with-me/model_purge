import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

/**
 * 情报库云同步的端到端测试：起一个本地 HTTP 服务当镜像，跑真实网络路径。
 *
 * 三条硬规则各一条测试：
 *   1. 校验不过就不换
 *   2. 原子替换（失败时不留半截文件）
 *   3. 全程静默（没 base / 没网都只是跳过）
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// 测试必须跑在临时库里：这些用例要真的写盘（验证 sha256 不符时不替换），
// 写到生产库上一次中途崩溃就留下坏库。MP_INTEL_DB / MP_INTEL_STATE 是官方覆盖点。
const TMP_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "mp-sync-test-"));
process.env.MP_INTEL_DB = path.join(TMP_ROOT, "cve.db");
process.env.MP_INTEL_STATE = path.join(TMP_ROOT, "sync-state.json");

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

/** 起一个临时静态服务，返回 { base, close, writes } */
async function mirror(files) {
  const hits = [];
  const server = http.createServer((req, res) => {
    hits.push(req.url);
    const name = String(req.url).replace(/^\//, "").split("?")[0];
    const body = files[name];
    if (body === undefined) {
      res.writeHead(404).end("not found");
      return;
    }
    res.writeHead(200, { "content-type": name.endsWith(".json") ? "application/json" : "application/octet-stream" });
    res.end(body);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  return {
    base: "http://127.0.0.1:" + port,
    hits,
    close: () => new Promise((r) => server.close(r)),
  };
}

/** 造一个最小的合法 sqlite 文件（只需要能被写盘，sync 不解析它）。 */
function fakeDb(tag) {
  return Buffer.concat([Buffer.from("SQLite format 3\u0000", "utf8"), Buffer.from("PAYLOAD-" + tag)]);
}

function manifestFor(buf, { breakSha = false } = {}) {
  return JSON.stringify({
    version: "test-" + Date.now(),
    built_at: new Date().toISOString(),
    sha256: breakSha ? "0".repeat(64) : sha256(buf),
    size: buf.length,
    counts: { cve: 1, exp: 1, poc: 1, templates: 1 },
    sources: ["test"],
  });
}

test("intel-sync：没配 base 时静默跳过，不发任何请求", async () => {
  const m = await import("../ops/intel-sync.mjs");
  assert.equal(m.intelSyncEnabled({ MP_INTEL_BASE: "" }), false);
  assert.equal(m.intelSyncEnabled({ MP_INTEL_SYNC: "0", MP_INTEL_BASE: "http://x" }), false);
  assert.equal(m.intelSyncEnabled({ MP_INTEL_BASE: "http://x" }), true);

  const r = await m.syncIntel({ base: "" });
  assert.equal(r.skipped, true);
  assert.equal(r.reason, "no-base");
});

test("intel-sync：manifest 拿不到时返回 ok:false，不抛错", async () => {
  const m = await import("../ops/intel-sync.mjs");
  const sv = await mirror({});
  try {
    const r = await m.fetchManifest({ base: sv.base });
    assert.equal(r.ok, false);
    assert.match(String(r.error), /404/);
  } finally {
    await sv.close();
  }
});

test("intel-sync：manifest 缺 sha256 时拒绝", async () => {
  const m = await import("../ops/intel-sync.mjs");
  const sv = await mirror({ "manifest.json": JSON.stringify({ version: "v1", size: 10 }) });
  try {
    const r = await m.fetchManifest({ base: sv.base });
    assert.equal(r.ok, false);
    assert.equal(r.error, "manifest-missing-sha256");
  } finally {
    await sv.close();
  }
});

test("intel-sync：sha256 不符时**保留本地库**（最要紧的一条）", async () => {
  const m = await import("../ops/intel-sync.mjs");

  const good = fakeDb("good");
  const bad = fakeDb("evil");
  const sv = await mirror({
    // manifest 声明的 sha 属于 good，但实际下发的是 bad
    "manifest.json": manifestFor(good),
    "cve.db.gz": gzipSync(bad),
  });

  const target = path.join(TMP_ROOT, "cve.db");
  const prev = fs.existsSync(target) ? fs.readFileSync(target) : null;
  const before = prev ? sha256(prev) : "";

  try {
    const r = await m.syncIntel({ base: sv.base, force: true });
    assert.equal(r.ok, false);
    assert.equal(r.error, "sha256-mismatch");
    assert.equal(r.expected, sha256(good));
    assert.equal(r.got, sha256(bad));

    // 本地库必须没变
    const after = fs.existsSync(target) ? sha256(fs.readFileSync(target)) : "";
    assert.equal(after, before, "校验不过时本地库不得被替换");
  } finally {
    await sv.close();
    // 恢复
    if (prev) fs.writeFileSync(target, prev);
    else { try { fs.rmSync(target, { force: true }); } catch {} }
  }
});

test("intel-sync：成功路径 —— 下载、校验、原子替换", async () => {
  const m = await import("../ops/intel-sync.mjs");
  const payload = fakeDb("ok-" + Date.now());
  const sv = await mirror({
    "manifest.json": manifestFor(payload),
    "cve.db.gz": gzipSync(payload),
  });

  const target = path.join(TMP_ROOT, "cve.db");
  const prev = fs.existsSync(target) ? fs.readFileSync(target) : null;

  try {
    const r = await m.syncIntel({ base: sv.base });
    assert.equal(r.ok, true);
    assert.equal(r.updated, true);
    assert.equal(r.sha256, sha256(payload));

    // 落盘内容逐字一致
    assert.deepEqual(fs.readFileSync(target), payload);

    // 不留 .tmp 残骸
    const dir = path.dirname(target);
    const leftovers = fs.readdirSync(dir).filter((f) => f.includes(".sync.tmp"));
    assert.deepEqual(leftovers, [], "不应留下临时文件");

    // 再同步一次应识别为最新
    const again = await m.syncIntel({ base: sv.base });
    assert.equal(again.ok, true);
    assert.equal(again.skipped, true);
    assert.equal(again.reason, "up-to-date");
  } finally {
    await sv.close();
    if (prev) fs.writeFileSync(target, prev);
    else { try { fs.rmSync(target, { force: true }); } catch {} }
  }
});

test("intel-sync：dry-run 只比对不落盘", async () => {
  const m = await import("../ops/intel-sync.mjs");
  const payload = fakeDb("dry-" + Date.now());
  const sv = await mirror({
    "manifest.json": manifestFor(payload),
    "cve.db.gz": gzipSync(payload),
  });

  const target = path.join(TMP_ROOT, "cve.db");
  const prev = fs.existsSync(target) ? fs.readFileSync(target) : null;
  const before = prev ? sha256(prev) : "";

  try {
    const r = await m.syncIntel({ base: sv.base, dryRun: true });
    assert.equal(r.ok, true);
    assert.equal(r.dryRun, true);
    // 本地与云端不同 → wouldUpdate=true
    assert.equal(r.wouldUpdate, true);
    // 但文件没动
    const after = fs.existsSync(target) ? sha256(fs.readFileSync(target)) : "";
    assert.equal(after, before, "dry-run 不得写盘");
    // 也不该请求 cve.db.gz
    assert.equal(sv.hits.some((h) => h.includes("cve.db.gz")), false, "dry-run 不该下载库本体");
  } finally {
    await sv.close();
    if (prev) fs.writeFileSync(target, prev);
    else { try { fs.rmSync(target, { force: true }); } catch {} }
  }
});


test("intel-sync：maybeAutoSync 在 24 小时内不重复检查", async () => {
  const m = await import("../ops/intel-sync.mjs");
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "mp-auto-"));
  const prevState = process.env.MP_INTEL_STATE;
  const prevBase = process.env.MP_INTEL_BASE;
  process.env.MP_INTEL_STATE = path.join(out, "state.json");
  process.env.MP_INTEL_BASE = "http://127.0.0.1:1";
  try {
    // 刚检查过 -> 应直接跳过，不发请求
    fs.writeFileSync(process.env.MP_INTEL_STATE, JSON.stringify({ lastCheckAt: new Date().toISOString() }));
    const recent = await m.maybeAutoSync();
    assert.equal(recent.skipped, true);
    assert.equal(recent.reason, "recent");
    assert.ok(recent.ageHours < 1);

    // 上次检查在 25 小时前 -> 应真的去查（这里 base 不可达，结果是 ok:false 而不是 skipped）
    const old = new Date(Date.now() - 25 * 3600 * 1000).toISOString();
    fs.writeFileSync(process.env.MP_INTEL_STATE, JSON.stringify({ lastCheckAt: old }));
    const stale = await m.maybeAutoSync({ blocking: true });
    assert.notEqual(stale.skipped, true, "超过 24 小时应真的检查");
    assert.equal(stale.ok, false, "base 不可达时应报失败而不是假装成功");
  } finally {
    if (prevState === undefined) delete process.env.MP_INTEL_STATE;
    else process.env.MP_INTEL_STATE = prevState;
    if (prevBase === undefined) delete process.env.MP_INTEL_BASE;
    else process.env.MP_INTEL_BASE = prevBase;
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test("intel-sync：没配 base 时 maybeAutoSync 直接跳过", async () => {
  const m = await import("../ops/intel-sync.mjs");
  const prev = process.env.MP_INTEL_BASE;
  delete process.env.MP_INTEL_BASE;
  try {
    const r = await m.maybeAutoSync();
    assert.equal(r.skipped, true);
    assert.equal(r.reason, "disabled");
  } finally {
    if (prev !== undefined) process.env.MP_INTEL_BASE = prev;
  }
});
test("intel-sync：publishMirror 产出的 manifest 能被自己消费", async () => {
  const m = await import("../ops/intel-sync.mjs");
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "mp-publish-"));
  try {
    const p = m.publishMirror({ outDir: out });
    if (!p.ok) {
      // 没构建过库：跳过，不算失败
      assert.equal(p.error, "no-db");
      return;
    }
    assert.equal(p.ok, true);
    assert.deepEqual(p.files.sort(), ["cve.db.gz", "manifest.json"]);

    const man = JSON.parse(fs.readFileSync(path.join(out, "manifest.json"), "utf8"));
    assert.equal(man.sha256.length, 64);
    assert.ok(man.size > 0);
    assert.ok(man.counts && typeof man.counts.cve === "number");

    // 起服务验证可被消费
    const sv = await mirror({
      "manifest.json": fs.readFileSync(path.join(out, "manifest.json")),
      "cve.db.gz": fs.readFileSync(path.join(out, "cve.db.gz")),
    });
    try {
      const got = await m.fetchManifest({ base: sv.base });
      assert.equal(got.ok, true);
      assert.equal(got.sha256, man.sha256);
      assert.equal(got.size, man.size);
    } finally {
      await sv.close();
    }
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});
