import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

/**
 * SSE 能不能活着穿过 web-bridge 的 prefix 挂载？
 *
 * plugin/web-bridge.mjs 把整个控制台以 {kind:"prefix", path:"/model-purge/workbench"}
 * 挂进宿主服务器。情报页的扫描/构建/同步进度全靠 /api/intel/scan/stream 的
 * text/event-stream —— 如果 prefix 那层把响应缓冲了，进度就不会边跑边出，
 * 用户会看到「卡住然后一次性蹦出来」。这条测试按桥的形状起一个真 http 服务，
 * 端到端读一帧帧 data: 并且必须等到 closed。
 *
 * 不跑真扫描（会打目标），改用 sync/start：没有 MP_INTEL_BASE 时它立即 skipped，
 * 但走的仍是同一条 job + SSE 通路。
 */

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mp-sse-"));
process.env.MP_STATE_DIR = path.join(tmp, "state");
process.env.MP_INTEL_STATE = path.join(tmp, "intel-state.json");
delete process.env.MP_INTEL_BASE;
delete process.env.MP_INTEL_SYNC;

function readFrames(reader, deadlineMs) {
  let buf = "";
  const frames = [];
  const deadline = Date.now() + deadlineMs;
  return (async () => {
    while (Date.now() < deadline) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += Buffer.from(value).toString("utf8");
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const block = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const line = block.split("\n").find((l) => l.startsWith("data: "));
        if (!line) continue;
        try { frames.push(JSON.parse(line.slice(6))); } catch { /* 忽略坏帧 */ }
        if (frames.length && frames[frames.length - 1].phase === "closed") return frames;
      }
    }
    return frames;
  })();
}

test("bridge: prefix 挂载下 SSE 逐帧推送并正常关闭", async () => {
  const { createUiHandler } = await import("../ui/server.mjs");
  const handler = createUiHandler({ token: "", basePath: "/model-purge/workbench" });

  const srv = http.createServer((req, res) => {
    if (String(req.url || "").startsWith("/model-purge/workbench")) return handler(req, res);
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("nope");
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + srv.address().port + "/model-purge/workbench";
  try {
    const st = await (await fetch(base + "/api/intel/status")).json();
    assert.equal(st.ok, true, "status 应可读");

    const started = await (
      await fetch(base + "/api/intel/sync/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ dryRun: true }),
      })
    ).json();
    assert.equal(started.ok, true, "sync/start 应返回 job id: " + JSON.stringify(started));
    assert.ok(started.id, "缺 job id");

    const res = await fetch(base + "/api/intel/scan/stream?id=" + encodeURIComponent(started.id));
    assert.match(String(res.headers.get("content-type") || ""), /text\/event-stream/);

    const frames = await readFrames(res.body.getReader(), 8000);
    const phases = frames.map((f) => f.phase);
    assert.ok(phases.length > 0, "应至少收到一帧");
    assert.ok(phases.includes("log") || phases.includes("done"), "应有 log/done： " + phases.join(","));
    assert.equal(phases[phases.length - 1], "closed", "最后一帧应是 closed： " + phases.join(","));
  } finally {
    await new Promise((r) => srv.close(r));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("bridge: 取消端点可达，未知 id 返回 404", async () => {
  const { createUiHandler } = await import("../ui/server.mjs");
  const handler = createUiHandler({ token: "", basePath: "/model-purge/workbench" });
  const srv = http.createServer((req, res) =>
    String(req.url || "").startsWith("/model-purge/workbench") ? handler(req, res) : res.writeHead(404).end(),
  );
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + srv.address().port + "/model-purge/workbench";
  try {
    const bad = await fetch(base + "/api/intel/jobs/cancel?id=zzz-not-a-job", { method: "POST" });
    assert.equal(bad.status, 404);
    const bj = await bad.json();
    assert.equal(bj.reason, "unknown-job");

    const noId = await fetch(base + "/api/intel/jobs/cancel", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    assert.equal(noId.status, 400);

    const list = await (await fetch(base + "/api/intel/jobs")).json();
    assert.equal(list.ok, true);
    assert.ok(Array.isArray(list.jobs));
  } finally {
    await new Promise((r) => srv.close(r));
  }
});

test("bridge: 已结束的任务再取消是幂等的（already=true）", async () => {
  const { createUiHandler } = await import("../ui/server.mjs");
  const handler = createUiHandler({ token: "", basePath: "/model-purge/workbench" });
  const srv = http.createServer((req, res) =>
    String(req.url || "").startsWith("/model-purge/workbench") ? handler(req, res) : res.writeHead(404).end(),
  );
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + srv.address().port + "/model-purge/workbench";
  try {
    const started = await (
      await fetch(base + "/api/intel/sync/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ dryRun: true }),
      })
    ).json();
    assert.equal(started.ok, true);
    // 没有 base 时 sync 立即 skipped 收尾；给一点时间让它落成 done
    await new Promise((r) => setTimeout(r, 300));
    const c = await (await fetch(base + "/api/intel/jobs/cancel?id=" + encodeURIComponent(started.id), { method: "POST" })).json();
    assert.equal(c.ok, true);
    assert.equal(c.already, true, "已结束的任务应报 already: " + JSON.stringify(c));
  } finally {
    await new Promise((r) => srv.close(r));
  }
});
