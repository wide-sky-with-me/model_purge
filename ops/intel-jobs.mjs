/**
 * 情报层长任务登记表（扫描 / 构建 / 同步共用一张表）。
 *
 * 为什么单独一层：这三类任务原先各自在 ui/server.mjs 里就地造 job 对象，
 * 但**长任务一旦开出去就没有停的办法**（I-14）—— 面板里只能开始，不能中止，
 * 关掉面板只是断开 SSE，服务端照样跑完（构建还会写库）。
 *
 * 把「事件流 + 中止」收进一处，中止才有明确语义：
 *   1. 先调 onAbort（杀子进程 / abort fetch）
 *   2. 状态置 cancelled
 *   3. 推一帧 { phase: "cancelled" }
 *   4. 事件流据此发 closed（终态只认 done / error / cancelled）
 *
 * 重复取消与「取消已完成任务」都是幂等的，不会抛。
 */

const jobs = new Map();
const MAX_EVENTS = 500;

export const TERMINAL_PHASES = new Set(["done", "error", "cancelled"]);

export function createJob({ id, kind = "", onAbort = null } = {}) {
  const job = {
    id: String(id || ""),
    kind,
    status: "running",
    startedAt: Date.now(),
    events: [],
    listeners: new Set(),
    onAbort,
  };
  jobs.set(job.id, job);
  return job;
}

export function getJob(id) {
  return jobs.get(String(id || ""));
}

export function listJobs() {
  return [...jobs.values()].map((j) => ({
    id: j.id,
    kind: j.kind,
    status: j.status,
    startedAt: j.startedAt,
    events: j.events.length,
  }));
}

/** 追加一帧并通知所有订阅者。事件表有上限，长任务不会无限增长。 */
export function pushEvent(job, evt) {
  if (!job || !evt) return;
  job.events.push(evt);
  if (job.events.length > MAX_EVENTS) job.events.splice(0, job.events.length - MAX_EVENTS);
  for (const fn of job.listeners) {
    try {
      fn(evt);
    } catch {
      /* 单个订阅者失败不影响其它订阅者 */
    }
  }
}

/**
 * 收尾。已经是终态就不动 —— 否则「取消后子进程 close 又推一帧 done」
 * 会让界面把已中止的任务显示成完成。
 */
export function finishJob(job, status, evt) {
  if (!job) return null;
  if (TERMINAL_PHASES.has(job.status)) return job.status;
  job.status = String(status);
  job.finishedAt = Date.now();
  if (evt) pushEvent(job, evt);
  return job.status;
}

export function cancelJob(id) {
  const job = getJob(id);
  if (!job) return { ok: false, reason: "unknown-job" };
  if (TERMINAL_PHASES.has(job.status)) {
    return { ok: true, already: true, status: job.status };
  }
  let aborted = false;
  if (typeof job.onAbort === "function") {
    try {
      job.onAbort();
      aborted = true;
    } catch {
      /* 中止钩子失败也要把状态改掉，否则任务会卡在 running */
    }
  }
  job.status = "cancelled";
  job.finishedAt = Date.now();
  pushEvent(job, { phase: "cancelled", aborted });
  return { ok: true, already: false, status: "cancelled", aborted };
}

/** 测试用：清空登记表（生产代码不该调用）。 */
export function _resetJobs() {
  jobs.clear();
}
