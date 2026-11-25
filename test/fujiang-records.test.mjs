import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { validateAll, loadAll } from "../library/index.mjs";

const DIR = path.join("library", "records", "fujiang");

test("富江索引：167 条按三组落盘，且全部 unverified", () => {
  const files = [];
  for (const group of fs.readdirSync(DIR)) {
    const fp = path.join(DIR, group);
    if (!fs.statSync(fp).isDirectory()) continue;
    for (const f of fs.readdirSync(fp)) if (f.endsWith(".json")) files.push(path.join(fp, f));
  }
  assert.equal(files.length, 167, "105 CVE + 59 业务安全 + 3 方法");

  const byGroup = {};
  for (const f of files) {
    const g = path.basename(path.dirname(f));
    byGroup[g] = (byGroup[g] || 0) + 1;
  }
  assert.deepEqual(byGroup, { cve: 105, business: 59, method: 3 });

  for (const f of files) {
    const r = JSON.parse(fs.readFileSync(f, "utf8"));
    assert.equal(r.status, "unverified", r.id + " 必须 unverified：上游自己就标了未验证");
    assert.deepEqual(r.evidence, [], r.id + " 没跑过就不该有 evidence");
    assert.ok(r.payload.notes.length <= 300, r.id + " excerpt 超 300 字：" + r.payload.notes.length);
    assert.ok(r.source.commit.length >= 7, r.id + " 缺 commit");
    assert.match(r.source.repo, /fujiang-pojia/);
  }
});

test("富江索引：不含可执行载荷（泄漏扫描 L14）", () => {
  const LEAK = [/curl\s+-/i, /wget\s+http/i, /#!\/bin\//i, /\bnc\s+-e\b/i, /\bbash\s+-i\b/i, /base64\s+-d\s*\|/i, /<\?php/i, /Runtime\.getRuntime\(\)/, /msfconsole/i, /sqlmap\s+-u/i];
  const hits = [];
  for (const r of loadAll()) {
    if (!String(r._file).startsWith("fujiang" + path.sep)) continue;
    const blob = JSON.stringify(r);
    for (const re of LEAK) if (re.test(blob)) hits.push(r.id);
  }
  assert.deepEqual(hits, [], "记录里不该出现可执行载荷：" + hits.join(","));
});

test("library 全量校验通过（新增 167 条不破坏既有 schema）", () => {
  const v = validateAll();
  assert.equal(v.ok, true, v.errors.slice(0, 5).join("; "));
  assert.ok(v.records >= 193, "记录总数应含新增 167 条: " + v.records);
});
