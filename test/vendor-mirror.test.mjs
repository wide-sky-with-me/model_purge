import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const V = path.join("vendor", "dsh-purge");

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const fp = path.join(dir, e.name);
    if (e.isDirectory()) walk(fp, acc);
    else acc.push(path.relative(V, fp));
  }
  return acc;
}

/**
 * 镜像形状守卫。
 *
 * 原假设「只复制入口 + ES import 闭包，产品层进不来」在 1.1.92-wxcvm.9 上不成立：
 * lib/redteam/vps-admin-config.js 与 vps-admin-probe.js 直接 import ../../scripts/vps-admin-check.mjs，
 * 于是闭包把一个产品层脚本带进了 vendor。这不是缺陷（少它这两个模块就 import 不了），
 * 但**必须被显式记下来**：下次同步如果多带了别的产品层文件，这条会红，逼人看一眼。
 */
const ROOT_FILES = ["LICENSE", "NOTICE", "MIRROR-NOTICE.md", "package.json", "README.md", "PIN.json"];
const KNOWN_NON_LIB = ["scripts/vps-admin-check.mjs"];

test("vendor 镜像形状：只有 lib/ + 根文件 + 一个已知的产品层脚本", () => {
  const files = walk(V);
  const outside = files.filter((f) => !f.startsWith("lib" + path.sep) && !ROOT_FILES.includes(f));
  assert.deepEqual(outside.sort(), KNOWN_NON_LIB, "出现了新的产品层文件，确认它是否真的被 lib/ 依赖");
  assert.ok(files.length > 100, "文件数异常少：" + files.length);
});

test("PIN 记录与目录一致：tag/commit/补丁数/文件清单都在", () => {
  const pin = JSON.parse(fs.readFileSync(path.join(V, "PIN.json"), "utf8"));
  assert.match(pin.tag, /^v\d+\.\d+\.\d+/);
  assert.ok(pin.commit && pin.commit.length === 40, "commit 应是完整 sha: " + pin.commit);
  assert.equal(pin.patchCount, 82, "补丁数变了就要重新核对变异体");
  assert.equal(pin.readOnly, true);
  const listed = new Set(pin.files);
  for (const rel of walk(V)) {
    if (rel === "PIN.json") continue;
    assert.ok(listed.has(rel), "PIN 里没登记：" + rel);
  }
});
