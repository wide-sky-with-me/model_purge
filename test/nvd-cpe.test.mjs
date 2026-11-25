import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { parseCpe23, extractCpeTargets, humanizeProduct, applyFeed } from "../ops/intel-cpe.mjs";

const data = JSON.parse(fs.readFileSync(new URL("./fixtures/nvd-sample.json", import.meta.url), "utf8"));

test("cpe：解析 2.3 字符串", () => {
  assert.deepEqual(parseCpe23("cpe:2.3:a:apache:log4j:2.0:*:*:*:*:*:*:*"), { part: "a", vendor: "apache", product: "log4j" });
  assert.equal(parseCpe23("cpe:/a:apache:log4j"), null, "旧 2.2 格式不收");
  assert.equal(parseCpe23(""), null);
});

test("cpe：只取 vulnerable=true，且 part=a 优先、product 最长", () => {
  const t0 = extractCpeTargets(data.vulnerabilities[0]);
  assert.equal(t0.length, 1, "vulnerable=false 的 linux kernel 必须被排除");
  assert.equal(t0[0].product, "log4j");

  const t2 = extractCpeTargets(data.vulnerabilities[2]);
  assert.equal(t2[0].product, "http_server", "http_server 比 tomcat 长，同 part 下胜出");
});

test("cpe：没有可用 cpeMatch 时返回空（宁可空着不乱填）", () => {
  assert.deepEqual(extractCpeTargets(data.vulnerabilities[1]), []);
  assert.deepEqual(extractCpeTargets({}), []);
  assert.deepEqual(extractCpeTargets({ cve: { configurations: [{ nodes: [{ cpeMatch: [{ vulnerable: true, criteria: "cpe:2.3:a:v:*:*:*:*:*:*:*:*:*" }] }] }] } }), [], "通配 product 不算");
});

test("cpe：product 写法人性化", () => {
  assert.equal(humanizeProduct("http_server"), "http server");
  assert.equal(humanizeProduct("\\-"), "-");
});

test("cpe：applyFeed 只动空产品与 desc 来源，dry-run 不写", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE cve (cve TEXT PRIMARY KEY, vendor TEXT, product TEXT, product_source TEXT)");
  const ins = db.prepare("INSERT INTO cve VALUES (?,?,?,?)");
  ins.run("CVE-2021-44228", "", "", null);
  ins.run("CVE-2019-9999", "", "old_guess", "desc");
  ins.run("CVE-2020-1234", "linux", "kernel", "kev");

  const dry = applyFeed({ db, data, dryRun: true, sampleSize: 2 });
  assert.equal(dry.matched, 2, "两条待回填的都命中");
  assert.equal(dry.updated, 0, "dry-run 不写库");
  assert.equal(db.prepare("SELECT product FROM cve WHERE cve=?").get("CVE-2021-44228").product, "");

  const real = applyFeed({ db, data, dryRun: false, sampleSize: 2 });
  assert.equal(real.updated, 2);
  const a = db.prepare("SELECT vendor, product, product_source FROM cve WHERE cve=?").get("CVE-2021-44228");
  assert.deepEqual({ ...a }, { vendor: "apache", product: "log4j", product_source: "cpe" });
  const b = db.prepare("SELECT product FROM cve WHERE cve=?").get("CVE-2019-9999");
  assert.equal(b.product, "http server", "desc 推断可以被 cpe 覆盖");
  const c = db.prepare("SELECT product, product_source FROM cve WHERE cve=?").get("CVE-2020-1234");
  assert.deepEqual({ ...c }, { product: "kernel", product_source: "kev" }, "kev 权威值不许被覆盖");
});
