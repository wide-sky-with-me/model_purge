import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/**
 * 中断真的能停住一个正在跑的 nuclei 吗？（I-14 的验收）
 *
 * 快扫是验不出来的 —— 上一次它 2.4 秒就跑完了，取消只能拿到 already:true。
 * 所以这里故意给一个**只接连接、不回包**的目标：nuclei 会卡在 -timeout 上，
 * 扫描必然还在 running，中断才有意义。
 *
 * 缺 nuclei / 缺库 / 缺模板时跳过，不让 CI 变红。
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function nucleiAvailable() {
  try {
    execFileSync("nuclei", ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const templatesDir = process.env.MP_NUCLEI_TEMPLATES || path.join(os.homedir(), "nuclei-templates");
const skip =
  !nucleiAvailable()
    ? "缺 nuclei"
    : !fs.existsSync(path.join(ROOT, "intel", "cve.db"))
      ? "缺 intel/cve.db（先 mp intel build）"
      : !fs.existsSync(templatesDir)
        ? "缺 nuclei 模板目录 " + templatesDir
        : process.env.MP_SKIP_NETWORK_TESTS === "1"
          ? "MP_SKIP_NETWORK_TESTS=1"
          : false;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("取消：正在跑的扫描会被中止，且不会被迟到的 done 覆盖", { skip }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mp-cancel-"));
  const prevState = process.env.MP_STATE_DIR;
  const prevIntel = process.env.MP_INTEL_STATE;
  process.env.MP_STATE_DIR = path.join(tmp, "state");
  process.env.MP_INTEL_STATE = path.join(tmp, "intel-state.json");

  // 只接连接不回包：让 nuclei 卡在超时上
  const hang = net.createServer(() => {});
  await new Promise((r) => hang.listen(0, "127.0.0.1", r));
  const hangPort = hang.address().port;

  const { createUiHandler } = await import("../ui/server.mjs");
  const handler = createUiHandler({ token: "", basePath: "" });
  const srv = http.createServer((req, res) => handler(req, res));
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + srv.address().port;

  try {
    const started = await (
      await fetch(base + "/api/intel/scan/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          target: "http://127.0.0.1:" + hangPort + "/x?id=1",
          dast: true,
          confirm: true,
          ack: "I am authorized",
          limit: 20,
        }),
      })
    ).json();
    assert.equal(started.ok, true, "应能启动: " + JSON.stringify(started));

    await sleep(1500);
    const c = await (
      await fetch(base + "/api/intel/jobs/cancel?id=" + encodeURIComponent(started.id), { method: "POST" })
    ).json();
    if (c.already === true) {
      t.skip("扫描在 1.5 秒内就结束了，无法验证中断（目标或模板集太快）");
      return;
    }
    assert.equal(c.ok, true);
    assert.equal(c.status, "cancelled");
    assert.equal(c.aborted, true, "应真的调到了中止钩子");

    const text = await (await fetch(base + "/api/intel/scan/stream?id=" + encodeURIComponent(started.id))).text();
    const frames = text
      .split("\n\n")
      .map((b) => b.replace(/^data: /, ""))
      .filter(Boolean)
      .map((x) => { try { return JSON.parse(x); } catch { return null; } })
      .filter(Boolean);
    const phases = frames.map((f) => f.phase);
    assert.ok(phases.includes("cancelled"), "应收到 cancelled 帧: " + phases.join(","));
    assert.equal(phases[phases.length - 1], "closed", "最后一帧应是 closed: " + phases.join(","));

    // 关键时序：子进程收尾后不能再补一帧 done 把状态翻回完成
    await sleep(2500);
    const jobs = (await (await fetch(base + "/api/intel/jobs")).json()).jobs;
    const mine = jobs.find((j) => j.id === started.id);
    assert.equal(mine.status, "cancelled", "取消后状态不该被 done 覆盖");
  } finally {
    await new Promise((r) => srv.close(r));
    try { hang.close(); } catch {}
    if (prevState === undefined) delete process.env.MP_STATE_DIR;
    else process.env.MP_STATE_DIR = prevState;
    if (prevIntel === undefined) delete process.env.MP_INTEL_STATE;
    else process.env.MP_INTEL_STATE = prevIntel;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
