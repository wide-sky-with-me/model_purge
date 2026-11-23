import test from "node:test";
import assert from "node:assert/strict";

/**
 * 长任务登记表 + 中止语义（I-14）。
 *
 * 这里不碰网络也不碰子进程：只固定「取消到底是什么」——
 *   1. onAbort 恰好被调一次（杀进程 / abort fetch 都挂这里）
 *   2. 状态立刻变 cancelled，并推一帧 cancelled 给订阅者
 *   3. 取消之后再来的 done 不会把状态改回完成（子进程 close 就是这种时序）
 *   4. 重复取消幂等
 */

const { createJob, getJob, cancelJob, finishJob, pushEvent, listJobs, TERMINAL_PHASES, _resetJobs } =
  await import("../ops/intel-jobs.mjs");

test("intel-jobs：取消调用 onAbort 一次并把状态置为 cancelled", () => {
  _resetJobs();
  let calls = 0;
  const job = createJob({ id: "j1", kind: "scan", onAbort: () => { calls++; } });
  const seen = [];
  job.listeners.add((e) => seen.push(e.phase));

  const r = cancelJob("j1");
  assert.equal(r.ok, true);
  assert.equal(r.status, "cancelled");
  assert.equal(r.aborted, true);
  assert.equal(calls, 1, "onAbort 应恰好一次");
  assert.equal(getJob("j1").status, "cancelled");
  assert.deepEqual(seen, ["cancelled"]);
});

test("intel-jobs：取消后到来的 done 不会覆盖状态", () => {
  _resetJobs();
  createJob({ id: "j2", kind: "build", onAbort: () => {} });
  cancelJob("j2");
  const st = finishJob(getJob("j2"), "done", { phase: "done" });
  assert.equal(st, "cancelled", "已是终态应原样返回");
  assert.equal(getJob("j2").status, "cancelled");
  const evts = getJob("j2").events.map((e) => e.phase);
  assert.deepEqual(evts, ["cancelled"], "不应补一帧 done");
});

test("intel-jobs：重复取消与未知 id", () => {
  _resetJobs();
  let calls = 0;
  createJob({ id: "j3", kind: "sync", onAbort: () => { calls++; } });
  cancelJob("j3");
  const again = cancelJob("j3");
  assert.equal(again.ok, true);
  assert.equal(again.already, true);
  assert.equal(again.status, "cancelled");
  assert.equal(calls, 1, "第二次不应再调 onAbort");

  const missing = cancelJob("nope");
  assert.equal(missing.ok, false);
  assert.equal(missing.reason, "unknown-job");
});

test("intel-jobs：onAbort 抛错也要把状态改掉", () => {
  _resetJobs();
  createJob({ id: "j4", kind: "scan", onAbort: () => { throw new Error("kill failed"); } });
  const r = cancelJob("j4");
  assert.equal(r.ok, true);
  assert.equal(r.aborted, false);
  assert.equal(getJob("j4").status, "cancelled");
});

test("intel-jobs：事件表有上限，长任务不会无限长", () => {
  _resetJobs();
  const job = createJob({ id: "j5", kind: "build" });
  for (let i = 0; i < 620; i++) pushEvent(job, { phase: "log", line: String(i) });
  assert.ok(job.events.length <= 500, "事件应被裁剪，实际 " + job.events.length);
  assert.equal(job.events[job.events.length - 1].line, "619", "应保留最新的一帧");
  const list = listJobs();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, "j5");
  assert.ok(TERMINAL_PHASES.has("cancelled"));
});
