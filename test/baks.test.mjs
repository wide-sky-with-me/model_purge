import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { auditBaks, decideRollback } from "../core/apply.mjs";

function makeHost() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mp-baks-"));
  const aiBase = path.join(root, "@deepseek-ai");
  fs.mkdirSync(path.join(aiBase, "dsh"), { recursive: true });
  fs.writeFileSync(path.join(aiBase, "dsh", "package.json"), JSON.stringify({ version: "9.9.9" }));
  const pkg = path.join(aiBase, "dsh", "package.json");
  const installAt = new Date("2026-11-25T03:46:00Z");
  fs.utimesSync(pkg, installAt, installAt);
  return { root, aiBase };
}

function addPair(aiBase, rel, { bakText = "pristine", targetText = "patched\n// [dsh-purge] x", bakAt = null } = {}) {
  const target = path.join(aiBase, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, targetText);
  const bak = target + ".dshpurge.bak";
  fs.writeFileSync(bak, bakText);
  if (bakAt) fs.utimesSync(bak, bakAt, bakAt);
  return { target, bak };
}

test("auditBaks：陈旧备份按「早于安装时间」识别", () => {
  const { aiBase } = makeHost();
  addPair(aiBase, "dsh/lib/old/index.js", { bakAt: new Date("2026-11-05T03:05:00Z") });
  addPair(aiBase, "dsh/lib/new/index.js", { bakAt: new Date("2026-11-26T10:00:00Z") });
  const a = auditBaks({ aiBase });
  assert.equal(a.total, 2);
  assert.equal(a.stale.length, 1, "只有早于安装的那个算 stale");
  assert.match(a.stale[0].path, /old/);
  assert.equal(a.fresh, 1);
  assert.ok(a.installAt > 0);
});

test("auditBaks：identical / corrupt / orphan 分开统计", () => {
  const { aiBase } = makeHost();
  const same = addPair(aiBase, "dsh/lib/same/index.js", { targetText: "same" });
  fs.writeFileSync(same.bak, "same");
  addPair(aiBase, "dsh/lib/bad/index.js", { bakText: "patched\n// [dsh-purge] leftover" });
  const orphanTarget = path.join(aiBase, "dsh/lib/gone/index.js");
  fs.mkdirSync(path.dirname(orphanTarget), { recursive: true });
  fs.writeFileSync(orphanTarget + ".dshpurge.bak", "x");
  const a = auditBaks({ aiBase });
  assert.equal(a.identical.length, 1);
  assert.equal(a.corrupt.length, 1, "bak 里含补丁标记 = 备份的是打过补丁的文件");
  assert.equal(a.orphan, 1);
});

test("auditBaks：aiBase 不存在时安全返回空", () => {
  const a = auditBaks({ aiBase: "/nonexistent/path" });
  assert.deepEqual({ total: a.total, stale: a.stale.length, fresh: a.fresh }, { total: 0, stale: 0, fresh: 0 });
});

test("decideRollback：有陈旧备份时默认拒绝，--force 才放行", () => {
  const audit = { stale: [{ path: "a" }, { path: "b" }] };
  assert.equal(decideRollback({ confirm: false, audit }).dryRun, true, "预览永远允许");
  const denied = decideRollback({ confirm: true, audit });
  assert.equal(denied.allow, false);
  assert.equal(denied.reason, "stale-baks");
  assert.equal(denied.stale, 2);
  const forced = decideRollback({ confirm: true, force: true, audit });
  assert.equal(forced.allow, true);
  assert.equal(forced.reason, "forced-with-stale");
});

test("decideRollback：没有陈旧备份时正常放行", () => {
  const ok = decideRollback({ confirm: true, audit: { stale: [] } });
  assert.equal(ok.allow, true);
  assert.equal(ok.reason, "ok");
});
