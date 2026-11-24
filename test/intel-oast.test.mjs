import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * OAST 配置与命令拼装。
 *
 * 这一层的失败模式很隐蔽：配错了不会报错，只会**静默回落到 nuclei 默认的公共
 * interactsh**（oast.pro/fun/live/site 共享池），把目标地址交给第三方。
 * 所以这里固定三件事：
 *   1. 解析优先级 flag > env > 文件
 *   2. 配置文件坏了要抛，不能当作「没配」
 *   3. 展示用命令必须遮掉 token，但真实参数里必须保留
 */

function tmpCfg(payload) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mp-oast-cfg-"));
  const fp = path.join(dir, "oast.json");
  if (payload !== undefined) fs.writeFileSync(fp, typeof payload === "string" ? payload : JSON.stringify(payload));
  return fp;
}

function withEnv(over, fn) {
  const keys = ["MP_OAST_SERVER", "MP_OAST_TOKEN", "MP_OAST_CONFIG"];
  const prev = {};
  for (const k of keys) prev[k] = process.env[k];
  for (const [k, v] of Object.entries(over)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  try {
    return fn();
  } finally {
    for (const k of keys) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k];
    }
  }
}

test("oast：文件不存在时 found=false，来源 none", async () => {
  const { readOastConfig, resolveOast } = await import("../ops/intel-scan.mjs");
  const fp = tmpCfg();
  withEnv({ MP_OAST_CONFIG: fp, MP_OAST_SERVER: undefined, MP_OAST_TOKEN: undefined }, () => {
    assert.equal(readOastConfig().found, false);
    const r = resolveOast({});
    assert.equal(r.server, "");
    assert.equal(r.source, "none");
    assert.equal(r.path, fp);
  });
});

test("oast：优先级 flag > env > 文件", async () => {
  const { resolveOast } = await import("../ops/intel-scan.mjs");
  const fp = tmpCfg({ server: "http://file.example:8080", token: "filetok" });

  withEnv({ MP_OAST_CONFIG: fp }, () => {
    assert.equal(resolveOast({}).source, "file");
    assert.equal(resolveOast({}).server, "http://file.example:8080");
  });

  withEnv({ MP_OAST_CONFIG: fp, MP_OAST_SERVER: "http://env.example:8080", MP_OAST_TOKEN: "envtok" }, () => {
    const r = resolveOast({});
    assert.equal(r.source, "env");
    assert.equal(r.server, "http://env.example:8080");
    assert.equal(r.token, "envtok");
  });

  withEnv({ MP_OAST_CONFIG: fp, MP_OAST_SERVER: "http://env.example:8080" }, () => {
    const r = resolveOast({ server: "http://flag.example:8080", token: "flagtok" });
    assert.equal(r.source, "flag");
    assert.equal(r.server, "http://flag.example:8080");
    assert.equal(r.token, "flagtok");
  });
});

test("oast：配置文件坏了要抛，不能静默当没配", async () => {
  const { readOastConfig } = await import("../ops/intel-scan.mjs");
  const fp = tmpCfg("{ not json");
  withEnv({ MP_OAST_CONFIG: fp }, () => {
    assert.throws(() => readOastConfig(), /JSON/);
  });
});

test("oast：writeOastConfig 落 0600 且可回读", async () => {
  const { writeOastConfig, readOastConfig } = await import("../ops/intel-scan.mjs");
  const fp = tmpCfg();
  withEnv({ MP_OAST_CONFIG: fp }, () => {
    writeOastConfig({ server: "http://w.example:8080", token: "t0k" });
    const back = readOastConfig();
    assert.equal(back.found, true);
    assert.equal(back.server, "http://w.example:8080");
    assert.equal(back.token, "t0k");
    if (process.platform !== "win32") {
      assert.equal(fs.statSync(fp).mode & 0o777, 0o600);
    }
  });
});

test("buildNucleiArgs：开 OAST 注 -iserver/-itoken，不开则 -no-interactsh", async () => {
  const { buildNucleiArgs } = await import("../ops/intel-scan.mjs");

  const off = buildNucleiArgs({ target: "http://127.0.0.1:1", templatePaths: ["/tmp/a.yaml"] });
  assert.ok(off.includes("-no-interactsh"));
  assert.equal(off.includes("-iserver"), false);

  const on = buildNucleiArgs({
    target: "http://127.0.0.1:1",
    templatePaths: ["/tmp/a.yaml"],
    oast: true,
    oastServer: "http://oast.example:8080",
    oastToken: "secret-token-value",
  });
  assert.equal(on.includes("-no-interactsh"), false);
  assert.equal(on[on.indexOf("-iserver") + 1], "http://oast.example:8080");
  assert.equal(on[on.indexOf("-itoken") + 1], "secret-token-value");
});

test("runScan：dry-run 只规划，展示命令里 token 被遮掉", async () => {
  const { runScan } = await import("../ops/intel-scan.mjs");
  const fp = tmpCfg({ server: "http://oast.example:8080", token: "abcdef1234567890" });
  const db = process.env.MP_INTEL_DB;

  const out = await withEnv({ MP_OAST_CONFIG: fp, MP_INTEL_DB: db }, () =>
    runScan({
      target: "http://127.0.0.1:1",
      q: "ssrf",
      limit: 2,
      oast: true,
      confirm: false,
    }),
  );

  if (!out.ok) {
    // 没有 local 库或未安装 nuclei-templates 时跳过（CI 里 intel/cve.db 与模板库不进仓库）
    assert.ok(["no-templates", "template-files-missing", "no-templates-matched"].includes(out.reason), "unexpected: " + out.reason);
    return;
  }
  assert.equal(out.dryRun, true);
  assert.match(out.command, /-iserver http:\/\/oast\.example:8080/);
  assert.equal(out.command.includes("abcdef1234567890"), false, "token 不能出现在展示命令里");
  // 遮成「前 4 字符 + …」：既能认出是哪把 token，又不泄漏可用凭证
  assert.match(out.command, /-itoken abcd…/);
});

test("oast：updateOastConfig 只改给定字段，不冲掉远端配置", async () => {
  const { updateOastConfig, readOastConfig } = await import("../ops/intel-scan.mjs");
  const fp = tmpCfg({ server: "http://a.example:8080", token: "tok", ssh: "yhr@host", unit: "/etc/u.service" });
  withEnv({ MP_OAST_CONFIG: fp }, () => {
    updateOastConfig({ token: "tok2" });
    const c = readOastConfig();
    assert.equal(c.token, "tok2");
    assert.equal(c.ssh, "yhr@host", "改 token 不该冲掉 ssh");
    assert.equal(c.unit, "/etc/u.service", "改 token 不该冲掉 unit");
    // 空值不落盘
    updateOastConfig({ ssh: "" });
    assert.equal(readOastConfig().ssh, "");
  });
});
