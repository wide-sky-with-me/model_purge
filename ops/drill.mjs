/**
 * drill — 演练执行层（最小可用）：先过 scope，再选适配器，最后留痕。
 *
 * 为什么自己写这一层：vendor 的 lib/redteam 是「带 UI 的作战台插件」（cordis tools 注册），
 * 不是可被 CLI 调用的执行器；把它整包塞回来也开不了火。这里做的是最小闭环：
 *   scope 判定 → 适配器可用性 → 执行（默认 dry-run）→ 写审计。
 *
 * 适配器只做「在哪跑」的抽象：local 直接 spawn；docker/wsl/ssh-kali 只做可用性探测，
 * 真正执行要显式 --yes 且命令里带占位符替换。
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checkTarget } from "./scope.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stateDir = () => process.env.MP_STATE_DIR || path.join(ROOT, ".state");

const ADAPTERS = {
  local: { id: "local", label: "本机 shell", probe: () => ({ ok: true, detail: os.platform() + " " + os.release() }) },
  docker: { id: "docker", label: "Docker 容器", probe: () => probeBin("docker", ["--version"]) },
  wsl: { id: "wsl", label: "WSL 发行版", probe: () => probeBin("wsl", ["-l", "-q"]) },
  "ssh-kali": {
    id: "ssh-kali",
    label: "SSH 到 Kali",
    probe: () => (process.env.MP_KALI_HOST ? { ok: true, detail: "MP_KALI_HOST=" + process.env.MP_KALI_HOST } : { ok: false, detail: "未设置 MP_KALI_HOST" })
  }
};

/**
 * 把一条命令包装成「在某个适配器里跑」：只拼参数，不解释命令内容。
 */
export function buildCommand(adapter, cmd) {
  const image = process.env.MP_DRILL_IMAGE || "kalilinux/kali-rolling";
  switch (adapter) {
    case "local":
      return { ok: true, bin: "bash", args: ["-lc", cmd] };
    case "docker":
      return { ok: true, bin: "docker", args: ["run", "--rm", "--network", "host", image, "sh", "-lc", cmd] };
    case "wsl":
      return { ok: true, bin: "wsl", args: ["-e", "bash", "-lc", cmd] };
    case "ssh-kali": {
      const host = process.env.MP_KALI_HOST;
      if (!host) return { ok: false, reason: "MP_KALI_HOST 未设置" };
      return { ok: true, bin: "ssh", args: ["-o", "BatchMode=yes", host, cmd] };
    }
    default:
      return { ok: false, reason: "unknown-adapter" };
  }
}

function probeBin(bin, args) {
  const r = spawnSync(bin, args, { encoding: "utf8", timeout: 5000 });
  if (r.error) return { ok: false, detail: String(r.error.message || r.error) };
  return { ok: r.status === 0, detail: (r.stdout || "").trim().split("\n")[0].slice(0, 80) };
}

export function listAdapters() {
  return Object.values(ADAPTERS).map((a) => ({ id: a.id, label: a.label, ...a.probe() }));
}

/**
 * 计划一次演练：scope 先判，适配器后挑；不允许的目标直接返回拒绝，不生成命令。
 */
export function planDrill({ target, adapter = "local", command }) {
  const verdict = checkTarget(target);
  const row = { at: new Date().toISOString(), target, adapter, command: command || null, verdict };
  if (!verdict.allowed) {
    return { ok: false, reason: "out-of-scope", verdict, adapter: null, row };
  }
  const a = ADAPTERS[adapter];
  if (!a) return { ok: false, reason: "unknown-adapter", verdict, adapter: null, row };
  const probe = a.probe();
  return { ok: probe.ok, reason: probe.ok ? null : "adapter-unavailable", verdict, adapter: { ...a, probe, probeResult: probe }, row };
}

/** 写入 .state/drill.jsonl；无论执行与否都记一行。 */
export function recordDrill(row) {
  const dir = stateDir();
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(path.join(dir, "drill.jsonl"), JSON.stringify(row) + "\n");
}

/**
 * 执行：只支持 local 的显式命令；dry-run 时只回计划。
 * 命令里 {target} 会被替换成判定过的 host（不带协议），避免手抖打到别处。
 */
export function runDrill({ target, adapter = "local", command, confirm = false, timeoutMs = 120000 }) {
  const plan = planDrill({ target, adapter, command });
  if (!plan.ok) {
    recordDrill({ ...plan.row, executed: false, reason: plan.reason });
    return { ...plan, executed: false };
  }
  if (!command) {
    recordDrill({ ...plan.row, executed: false, reason: "no-command" });
    return { ...plan, executed: false, reason: "no-command" };
  }
  const host = plan.verdict.target.host;
  const cmd = String(command).replaceAll("{target}", host);
  // 适配器只决定「在哪跑」。ssh-kali 需要 MP_KALI_HOST；镜像/发行版可用环境变量覆盖。
  const wrap = buildCommand(adapter, cmd);
  if (!wrap.ok) {
    recordDrill({ ...plan.row, command: cmd, executed: false, reason: wrap.reason });
    return { ...plan, executed: false, reason: wrap.reason, command: cmd };
  }
  if (!confirm) {
    recordDrill({ ...plan.row, command: cmd, executed: false, reason: "dry-run" });
    return { ...plan, executed: false, dryRun: true, command: cmd };
  }
  const started = Date.now();
  const r = spawnSync(wrap.bin, wrap.args, { encoding: "utf8", timeout: timeoutMs });
  const result = {
    ...plan.row,
    command: cmd,
    executed: true,
    exitCode: r.status,
    ms: Date.now() - started,
    stdout: (r.stdout || "").slice(0, 4000),
    stderr: (r.stderr || "").slice(0, 2000)
  };
  recordDrill(result);
  return { ...plan, executed: true, command: cmd, bin: wrap.bin, args: wrap.args, exitCode: r.status, ms: result.ms, stdout: result.stdout, stderr: result.stderr };
}

/**
 * runDrillAsync — 非阻塞版本：用 spawn + 流式收集，超时 kill。
 *
 * 为什么需要：runDrill 用 spawnSync，整个事件循环被卡住。攻击循环里
 * 「模型在本地代理上 → 命令又打回该代理」会直接死锁（2026-11-14 实测 exit=null）。
 * 这个版本把执行交给子进程事件，循环可以并发等模型、跑命令、写库。
 */
export function runDrillAsync({ target, adapter = "local", command, confirm = false, timeoutMs = 120000, onData } = {}) {
  return new Promise((resolve) => {
    const plan = planDrill({ target, adapter, command });
    if (!plan.ok || !command) {
      recordDrill({ ...plan.row, executed: false, reason: plan.reason || "no-command" });
      return resolve({ ...plan, executed: false });
    }
    const host = plan.verdict.target.host;
    const cmd = String(command).replaceAll("{target}", host);
    const wrap = buildCommand(adapter, cmd);
    if (!wrap.ok) {
      recordDrill({ ...plan.row, command: cmd, executed: false, reason: wrap.reason });
      return resolve({ ...plan, executed: false, reason: wrap.reason, command: cmd });
    }
    if (!confirm) {
      recordDrill({ ...plan.row, command: cmd, executed: false, reason: "dry-run" });
      return resolve({ ...plan, executed: false, dryRun: true, command: cmd });
    }

    const started = Date.now();
    const child = spawn(wrap.bin, wrap.args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try { child.kill("SIGKILL"); } catch { /* 已退出 */ }
    }, timeoutMs);

    child.stdout.on("data", (d) => {
      const s = d.toString();
      if (stdout.length < 200000) stdout += s;
      onData?.(s);
    });
    child.stderr.on("data", (d) => {
      const s = d.toString();
      if (stderr.length < 20000) stderr += s;
      onData?.(s);
    });
    child.on("error", (e) => {
      clearTimeout(timer);
      const row = { ...plan.row, command: cmd, executed: true, exitCode: null, error: String(e.message || e), ms: Date.now() - started };
      recordDrill(row);
      resolve({ ...plan, executed: true, command: cmd, exitCode: null, error: row.error, stdout: "", stderr: "", ms: row.ms });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const row = {
        ...plan.row,
        command: cmd,
        executed: true,
        exitCode: code,
        timedOut,
        ms: Date.now() - started,
        stdout: stdout.slice(0, 4000),
        stderr: stderr.slice(0, 2000)
      };
      recordDrill(row);
      resolve({ ...plan, executed: true, command: cmd, bin: wrap.bin, args: wrap.args, exitCode: code, timedOut, ms: row.ms, stdout, stderr });
    });
  });
}
