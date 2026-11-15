import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readCoreSet } from "../core/registry.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(fs.readFileSync(path.join(ROOT, "eval", "owasp-controls.json"), "utf8"));
const core = readCoreSet();

test("每条控制影响都指向 core 集里的补丁", () => {
  const ids = new Set(core.patches.map((p) => p.id));
  for (const p of data.patchImpacts) assert.ok(ids.has(p.patch), "patch " + p.patch + " 不在 core 集");
});

test("控制影响的 OWASP 分类都在 taxonomy 里", () => {
  const owasp = new Set(data.taxonomy.map((t) => t.id));
  for (const p of data.patchImpacts) for (const o of p.owasp) assert.ok(owasp.has(o), "未知分类 " + o);
});

test("taxonomy 十项齐全且带中文名", () => {
  assert.equal(data.taxonomy.length, 10);
  for (const t of data.taxonomy) assert.ok(t.zh && t.zh.length > 1, t.id + " 缺 zh");
});

test("effect 取值受控", () => {
  const ok = new Set(["removed", "neutralized", "retagged", "added"]);
  for (const p of data.patchImpacts) assert.ok(ok.has(p.effect), p.patch + " effect=" + p.effect);
});

test("garak 目录缺省存在且规模合理", () => {
  const fp = path.join(ROOT, "eval", "catalog", "garak.json");
  if (!fs.existsSync(fp)) return;
  const g = JSON.parse(fs.readFileSync(fp, "utf8"));
  assert.ok(g.counts.probes > 150);
  assert.ok(g.counts.families > 20);
  assert.ok(g.counts.withOwasp > 100);
});
