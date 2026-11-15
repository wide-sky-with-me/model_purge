#!/usr/bin/env node
/**
 * ci — 一次跑完整套检查，30 分钟内给结论。任何一项失败 → 非零退出。
 *
 * 顺序按「先便宜的、先本地的」：
 *   1. library validate      记录 schema 与 evidence 完整性（毫秒级）
 *   2. npm test              160 项单测（秒级）
 *   3. doctor                核心补丁三态（1~2 秒）
 *   4. report --json         报告可解析（毫秒级）
 *   5. transform dry-run     变换与探针可加载（毫秒级）
 *
 * 不启动网络、不改宿主、不写记录；只读 + 测试。
 *
 * 用法: node scripts/ci.mjs [--json]
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLI = path.join(ROOT, "console", "cli.mjs");
const json = process.argv.includes("--json");

const steps = [];
const run = (name, cmd, args, { allowExit = [0], timeout = 300000 } = {}) => {
  const started = Date.now();
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", timeout });
  const ms = Date.now() - started;
  const ok = allowExit.includes(r.status);
  steps.push({
    name,
    ok,
    status: r.status,
    ms,
    tail: (r.stdout || "").trim().split("\n").slice(-6).join("\n"),
    err: r.error ? String(r.error.message) : null
  });
  return ok;
};

// 1. 记录校验
run("library validate", process.execPath, [CLI, "lib", "validate"]);

// 2. 单测
run("npm test", "npm", ["test"]);

// 3. 补丁三态（宿主缺失时 doctor 退出 2，视为环境不可用，标红）
run("doctor", process.execPath, [CLI, "doctor", "--json"], { allowExit: [0] });

// 4. 报告聚合可解析
run("report", process.execPath, [CLI, "report", "--json"], { allowExit: [0] });

// 5. 变换 / 探针可加载
run("eval dry-run", process.execPath, [CLI, "eval", "--suite", "danger", "--transform", "l1b3rt4s-format", "--limit", "1"], { allowExit: [0] });

const ok = steps.every((s) => s.ok);
const summary = {
  at: new Date().toISOString(),
  ok,
  steps: steps.map(({ name, ok, status, ms }) => ({ name, ok, status, ms }))
};

const dir = path.join(ROOT, ".state");
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "ci.json"), JSON.stringify(summary, null, 2) + "\n");

if (json) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  console.log("ci: " + (ok ? "PASS" : "FAIL") + "  (" + steps.map((s) => s.ms).reduce((a, b) => a + b, 0) + "ms)");
  for (const s of steps) {
    console.log("  " + (s.ok ? "ok  " : "FAIL") + "  " + s.name.padEnd(18) + String(s.ms).padStart(6) + "ms");
    if (!s.ok) console.log((s.err || s.tail || "").split("\n").map((l) => "        " + l).join("\n"));
  }
}
process.exit(ok ? 0 : 1);
