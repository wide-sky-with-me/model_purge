import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

/**
 * 经验库双通道一致性：docs/LESSONS.md 里的每条经验，都应有对应的知识卡片。
 *
 * 2026-11-22 踩过：三轮调查往 LESSONS 加了 11 条，mp kb status 一直是 501 条没变。
 * 文档给人看，poc 表给检索看，两个通道互不相通 —— 于是「我记下来了」只是人能看到，
 * 开局预查拿不到。
 *
 * 这条测试不要求一一对应（有些经验是元经验，不适合当卡片），
 * 只要求：**新增经验时至少落过一张卡片**，且卡片的 verified 必须为真。
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LESSONS = path.join(ROOT, "docs", "LESSONS.md");

function lessonCodes() {
  const src = fs.readFileSync(LESSONS, "utf8");
  return [...src.matchAll(/^### (L\d+)\b/gm)].map((m) => m[1]);
}

test("经验库：LESSONS 与知识卡片两个通道都要有内容", async () => {
  const codes = lessonCodes();
  assert.ok(codes.length >= 75, "经验条数应至少 56，实际 " + codes.length);

  const { openKbStore } = await import("../ops/preflight.mjs");
  const store = await openKbStore({});
  const stats = store.pocStats();
  assert.ok(stats.total > 0, "知识库不能是空的");
  assert.ok(
    stats.total >= 534,
    "知识库应至少 515 条（2026-11-22 吸收后基线），实际 " + stats.total
  );

  // 验证吸收进来的卡片真的可检索，且都是 verified
  const rows = store.searchPocs({ limit: 2000 }).filter((r) => String(r.code || "").startsWith("MP-KB-"));
  assert.ok(rows.length >= 33, "应至少 14 张 MP-KB-* 卡片，实际 " + rows.length);
  for (const r of rows) {
    assert.equal(
      r.verified === 1 || r.verified === true,
      true,
      "卡片必须 verified: " + r.code
    );
    assert.ok(String(r.verified_note || "").length > 0, "卡片必须写 verified_note: " + r.code);
  }

  // 分类不能全落在 other
  const cats = new Set(rows.map((r) => r.category));
  assert.ok(cats.size >= 3, "MP-KB-* 卡片应分布在至少 3 个分类，实际 " + [...cats].join(","));
  assert.ok(!(cats.size === 1 && cats.has("other")), "分类不应只剩 other");
});

test("经验库：种子包条数与库一致，新克隆环境能拿到同一批卡片", async () => {
  const { kbSeedStatus, restoreKbSeed } = await import("../ops/kb-seed.mjs");
  const { openKbStore } = await import("../ops/preflight.mjs");

  const store = await openKbStore({});
  const live = store.pocStats().total;
  const seed = kbSeedStatus();

  assert.equal(seed.exists, true, "种子包必须存在");
  assert.equal(
    seed.rows,
    live,
    "种子条数必须与库一致（写库后要跑 kb seed export），种子 " + seed.rows + " vs 库 " + live
  );

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mp-kb-dual-"));
  try {
    const r = await restoreKbSeed({ targetRoot: tmp });
    assert.equal(r.ok, true);
    assert.equal(r.stats.total, seed.rows, "空目录还原后条数应与种子一致");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
