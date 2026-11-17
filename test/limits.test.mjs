import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "mp-limits-test-"));
process.env.MP_STATE_DIR = TMP;

const limits = await import("../ops/limits.mjs");
const idx = await import("../plugin/index.mjs");
const live = await import("../plugin/live-config.mjs");

test("OVERLAY_KEYS 与插件 DEFAULTS 不漂移", () => {
  const decl = Object.keys(idx.DEFAULTS);
  for (const k of decl) assert.ok(limits.OVERLAY_KEYS.includes(k), "DEFAULTS 的 " + k + " 必须可覆盖");
  const extra = limits.OVERLAY_KEYS.filter((k) => !decl.includes(k)).sort();
  assert.deepEqual(extra, [...limits.RUNTIME_ONLY_KEYS].sort(), "只允许多出运行时键");
});

test("覆盖层：只认已知键，写-读-清往返", () => {
  limits.resetOverlay();
  assert.throws(() => limits.writeOverlay({ nope: 1 }), /未知阈值键/);
  const next = limits.writeOverlay({ retryRefusal: false, anchorEvery: 2 });
  assert.equal(next.retryRefusal, false);
  const back = limits.readOverlay({ force: true });
  assert.equal(back.anchorEvery, 2);
  assert.equal(JSON.parse(fs.readFileSync(limits.overlayFile(), "utf8")).retryRefusal, false);
  limits.resetOverlay(["anchorEvery"]);
  const left = limits.readOverlay({ force: true });
  assert.equal(left.anchorEvery, undefined);
  assert.equal(left.retryRefusal, false);
  limits.resetOverlay();
  assert.deepEqual(limits.readOverlay({ force: true }), {});
});

test("合并优先级：默认值 ← cordis 配置 ← 覆盖层", () => {
  limits.resetOverlay();
  const base = idx.normalizePluginConfig({ retryRefusal: false });
  assert.equal(limits.mergeLimits(idx.DEFAULTS, base).retryRefusal, false, "cordis 压过默认值");
  limits.writeOverlay({ retryRefusal: true });
  assert.equal(limits.mergeLimits(idx.DEFAULTS, base).retryRefusal, true, "覆盖层压过 cordis");
  assert.equal(limits.sourceOf("retryRefusal", idx.DEFAULTS, base), "overlay");
  limits.resetOverlay();
  assert.equal(limits.sourceOf("retryRefusal", idx.DEFAULTS, base), "cordis");
  assert.equal(limits.sourceOf("anchorEvery", idx.DEFAULTS, base), "default");
});

test("liveConfig：覆盖层改了立刻生效，清掉就回退（无须重启宿主）", () => {
  limits.resetOverlay();
  const base = idx.normalizePluginConfig({ maxRetries: 2 });
  const cfg = live.liveConfig(base, idx.normalizePluginConfig, { ttlMs: 0 });
  assert.equal(cfg.maxRetries, 2);
  limits.writeOverlay({ maxRetries: 9, roleGate: false });
  assert.equal(cfg.maxRetries, 9, "写覆盖层后应立刻读到新值");
  assert.equal(cfg.roleGate, false);
  assert.equal(cfg.anchor, idx.DEFAULTS.anchor, "未覆盖的键仍来自 base");
  limits.resetOverlay();
  assert.equal(cfg.maxRetries, 2, "清掉覆盖应回退");
  assert.equal(live.effectiveConfig(base, idx.normalizePluginConfig).roleGate, idx.DEFAULTS.roleGate);
});

test("buildReport：行带来源标签，缺口现算且两个入口都已接出", async () => {
  limits.resetOverlay();
  const base = idx.normalizePluginConfig({});
  const rep = await limits.buildReport({ defaults: idx.DEFAULTS, raw: base, effective: base });
  assert.ok(rep.rows.length > 10, "应有十几行生效值");
  assert.ok(
    rep.rows.some((r) => r.group === "目标作用域" && r.key === "档位"),
    "应包含作用域档位行"
  );
  assert.ok(rep.rows.some((r) => r.group === "预算" && /上限/.test(r.value)), "应包含 core 预算行");
  assert.equal(rep.gaps.find((g) => g.id === "cli-allow-destructive").ok, true, "CLI 必须接出 --allow-destructive");
  assert.equal(rep.gaps.find((g) => g.id === "console-allow-destructive").ok, true, "控制台必须接出 allowDestructive");
});
