import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildBlock, ensureBlock, checkBlock, MARK_BEGIN, MARK_END } from "../ops/oast-caddy.mjs";

function tmpCaddy(initial = "example.com {\n\trespond \"ok\"\n}\n") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mp-caddy-"));
  const file = path.join(dir, "Caddyfile");
  fs.writeFileSync(file, initial);
  return { file, dir };
}

test("buildBlock：从 server URL 推出站点块与反代目标", () => {
  const b = buildBlock({ server: "http://oast.example.com:8080" });
  assert.equal(b.ok, true);
  assert.equal(b.host, "oast.example.com");
  assert.equal(b.target, "127.0.0.1:8080");
  assert.ok(b.block.startsWith(MARK_BEGIN));
  assert.ok(b.block.endsWith(MARK_END));
  assert.match(b.block, /http:\/\/oast\.example\.com, http:\/\/\*\.oast\.example\.com \{/);
  assert.match(b.block, /reverse_proxy 127\.0\.0\.1:8080/);
  assert.equal(buildBlock({ server: "not a url" }).ok, false);
});

test("ensureBlock：无则追加、再跑一致、改 server 则更新（块只有一份）", () => {
  const { file } = tmpCaddy();
  const b1 = buildBlock({ server: "http://oast.example.com:8080" }).block;
  const r1 = ensureBlock({ file, block: b1 });
  assert.equal(r1.status, "created");
  const after1 = fs.readFileSync(file, "utf8");
  assert.ok(after1.startsWith("example.com {"), "原有内容必须保留在前面");
  assert.equal(after1.split(MARK_BEGIN).length - 1, 1);

  assert.equal(ensureBlock({ file, block: b1 }).status, "identical");

  const b2 = buildBlock({ server: "http://oast2.example.com:8080" }).block;
  assert.equal(ensureBlock({ file, block: b2 }).status, "updated");
  const after2 = fs.readFileSync(file, "utf8");
  assert.equal(after2.split(MARK_BEGIN).length - 1, 1, "更新不该产生第二份块");
  assert.match(after2, /oast2\.example\.com/);
  assert.ok(!/http:\/\/oast\.example\.com/.test(after2), "旧块内容应被替换");
});

test("ensureBlock：dry-run 不写盘", () => {
  const { file } = tmpCaddy();
  const before = fs.readFileSync(file, "utf8");
  const b = buildBlock({ server: "http://oast.example.com:8080" }).block;
  const r = ensureBlock({ file, block: b, dryRun: true });
  assert.equal(r.status, "planned:created");
  assert.equal(fs.readFileSync(file, "utf8"), before);
});

test("ensureBlock：原地写，不改 inode（bind mount 的容器才看得见）", () => {
  const { file } = tmpCaddy();
  const inoBefore = fs.statSync(file).ino;
  const b = buildBlock({ server: "http://oast.example.com:8080" }).block;
  ensureBlock({ file, block: b });
  const inoAfter = fs.statSync(file).ino;
  assert.equal(inoAfter, inoBefore, "rename 换 inode 会让容器继续读旧文件");
});

test("checkBlock：缺失/在位/需更新三态", () => {
  const { file } = tmpCaddy();
  const b = buildBlock({ server: "http://oast.example.com:8080" }).block;
  assert.equal(checkBlock({ file, block: b }).present, false);
  ensureBlock({ file, block: b });
  assert.deepEqual(
    (({ present, identical }) => ({ present, identical }))(checkBlock({ file, block: b })),
    { present: true, identical: true }
  );
  const b2 = buildBlock({ server: "http://other.example.com:8080" }).block;
  assert.equal(checkBlock({ file, block: b2 }).identical, false);
  assert.equal(checkBlock({ file: "/nonexistent/Caddyfile" }).reason, "file-not-found");
});
