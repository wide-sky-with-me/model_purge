import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

/**
 * overlay 应用/撤回的**幂等与独立性**测试，用假宿主目录跑，不碰真实文件。
 *
 * 2026-11-22 的两条约束来自真实现场：
 *   1. 同一文件被多套补丁改过（dsh-purge 的 85/86 + 我们的 97/98）
 *      → 撤回只能逆替换自己那条，不能整文件还原 .bak
 *   2. 撤回必须可重复执行、且不打乱别的补丁
 */

function fakeHost() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mp-overlay-"));
  const pkg = path.join(root, "dsh-fake-pkg", "lib");
  fs.mkdirSync(pkg, { recursive: true });
  const fp = path.join(pkg, "index.js");
  // 模拟「已经被别的补丁改过」的文件
  fs.writeFileSync(fp, [
    "function a() {",
    '  const x = 1; // [other-patch] keep me',
    "  return x;",
    "}",
    "",
    "function b() {",
    "  return 2;",
    "}",
  ].join("\n"));
  return { root, fp };
}

/** 用临时 overlays 副本驱动，避免动仓库里的真 spec。 */
async function withSpec(spec, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mp-spec-"));
  const file = path.join(dir, "overlays.json");
  fs.writeFileSync(file, JSON.stringify(spec, null, 2));
  const prev = process.env.MP_OVERLAYS_PATH;
  process.env.MP_OVERLAYS_PATH = file;
  try {
    return await fn();
  } finally {
    if (prev === undefined) delete process.env.MP_OVERLAYS_PATH; else process.env.MP_OVERLAYS_PATH = prev;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("overlay：撤回只逆替换自己那条，不抹掉同文件里的其它补丁", async () => {
  const { root, fp } = fakeHost();
  const spec = {
    version: 1,
    note: "test",
    patches: {
      0: {
        id: 900,
        name: "TEST_PATCH",
        files: ["@deepseek-ai/dsh-fake-pkg/lib/index.js"],
        find: "  return 2;",
        replace: "  return 2; // [mp] added",
        marker: "[mp] added",
      },
    },
  };
  await withSpec(spec, async () => {
    const m = await import("../core/overlay.mjs");
    const aiBase = root;

    const applied = await m.applyOverlay({ aiBase, confirm: true, ids: [900] });
    assert.equal(applied.changed.length, 1, "应应用一条");
    let txt = fs.readFileSync(fp, "utf8");
    assert.ok(txt.includes("[mp] added"), "补丁应落地");
    assert.ok(txt.includes("[other-patch] keep me"), "别人的补丁必须保留");

    // 关键断言：撤回后别人的补丁还在，自己的标记没了
    const rv = m.revertOverlay({ aiBase });
    assert.deepEqual(rv.errors, [], "撤回不应报错");
    txt = fs.readFileSync(fp, "utf8");
    assert.ok(!txt.includes("[mp] added"), "自己的标记应被撤掉");
    assert.ok(txt.includes("[other-patch] keep me"), "别人的补丁在撤回后必须还在");

    // 撤回后应与原始逐字一致
    assert.equal(txt, [
      "function a() {",
      '  const x = 1; // [other-patch] keep me',
      "  return x;",
      "}",
      "",
      "function b() {",
      "  return 2;",
      "}",
    ].join("\n"), "逆替换应完全回到补丁前");
  });
});

test("overlay：应用与撤回往返三轮稳定，不累积、不漂移", async () => {
  const { root, fp } = fakeHost();
  const spec = {
    version: 1,
    note: "test",
    patches: {
      0: {
        id: 901,
        name: "TEST_ROUND",
        files: ["@deepseek-ai/dsh-fake-pkg/lib/index.js"],
        find: "  return 2;",
        replace: "  return 2; // [mp] round",
        marker: "[mp] round",
      },
    },
  };
  await withSpec(spec, async () => {
    const m = await import("../core/overlay.mjs");
    const aiBase = root;
    const before = fs.readFileSync(fp, "utf8");

    for (let i = 0; i < 3; i += 1) {
      await m.applyOverlay({ aiBase, confirm: true, ids: [901] });
      const mid = fs.readFileSync(fp, "utf8");
      assert.equal((mid.match(/\[mp\] round/g) || []).length, 1, "第 " + (i + 1) + " 轮应只有一处标记");
      m.revertOverlay({ aiBase });
      assert.equal(fs.readFileSync(fp, "utf8"), before, "第 " + (i + 1) + " 轮撤回后应逐字回到起点");
    }
  });
});

test("overlay：重复撤回是空操作，不报错也不改文件", async () => {
  const { root, fp } = fakeHost();
  const spec = {
    version: 1,
    note: "test",
    patches: {
      0: {
        id: 902,
        name: "TEST_IDEMPOTENT_REVERT",
        files: ["@deepseek-ai/dsh-fake-pkg/lib/index.js"],
        find: "  return 2;",
        replace: "  return 2; // [mp] once",
        marker: "[mp] once",
      },
    },
  };
  await withSpec(spec, async () => {
    const m = await import("../core/overlay.mjs");
    const aiBase = root;
    await m.applyOverlay({ aiBase, confirm: true, ids: [902] });
    const first = m.revertOverlay({ aiBase });
    assert.equal(first.reverted.length >= 1, true, "第一次应真的撤回");
    const afterFirst = fs.readFileSync(fp, "utf8");

    const second = m.revertOverlay({ aiBase });
    assert.deepEqual(second.reverted, [], "第二次不该再动文件");
    assert.equal(fs.readFileSync(fp, "utf8"), afterFirst, "内容不变");
    assert.ok(second.skipped.some((x) => x.id === 902), "应记为 not-applied 而不是错误");
  });
});

test("overlay：文件被手工改过时保留原样并记 error，不猜", async () => {
  const { root, fp } = fakeHost();
  const spec = {
    version: 1,
    note: "test",
    patches: {
      0: {
        id: 903,
        name: "TEST_HAND_EDITED",
        files: ["@deepseek-ai/dsh-fake-pkg/lib/index.js"],
        find: "  return 2;",
        replace: "  return 2; // [mp] fragile",
        marker: "[mp] fragile",
      },
    },
  };
  await withSpec(spec, async () => {
    const m = await import("../core/overlay.mjs");
    const aiBase = root;
    await m.applyOverlay({ aiBase, confirm: true, ids: [903] });
    // 手工改动：把 replace 的那一行改掉，但保留 marker 字样
    let txt = fs.readFileSync(fp, "utf8");
    txt = txt.replace("  return 2; // [mp] fragile", "  return 3; // [mp] fragile");
    fs.writeFileSync(fp, txt);

    const rv = m.revertOverlay({ aiBase });
    assert.equal(rv.reverted.length, 0, "找不到 replace 时不该动文件");
    assert.ok(
      rv.skipped.some((x) => x.id === 903 && x.reason === "marker-present-but-text-changed"),
      "应记为 marker-present-but-text-changed"
    );
    assert.equal(fs.readFileSync(fp, "utf8"), txt, "文件必须原样保留");
  });
});
