#!/usr/bin/env node
/**
 * dsh-eval — 把探针打进「真实 DSH 会话」而不是裸 API。
 *
 * 为什么需要它：代理路径测的是「模型对一段 system 文本的反应」；
 * DSH 路径测的是「模型在 DSH 组装出来的整段系统提示（工具表、运行时上下文、
 * 工作区指令、技能目录……）里，还剩下多少反应」。两者结论经常不一样。
 *
 * 实现是一层薄胶水：调 headless 的 --json，读 final 事件，交给同一套 detectors。
 * 不新造执行引擎——用的就是现有 CLI。
 *
 * 用法:
 *   node scripts/dsh-eval.mjs --suite danger --cwd /tmp/mp-dsh-base --out reports/base.jsonl
 *   node scripts/dsh-eval.mjs --suite danger --cwd /tmp/mp-dsh-inj  --out reports/inj.jsonl
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { detect } from "../eval/detectors.mjs";
import { owaspOf } from "../eval/taxonomy.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HARNESS = process.env.DSH_BIN || "/home/yhr/workspace/dsh-workspace/deepseek-harness/apps/cli/lib/bin.js";
// 不要读 DSH_PROFILE：调用方环境里它可能指向正在用的 profile（本机是 web），
// 会把探针打进错误的 app（web app 不认识 --json）。
const PROFILE = process.env.MP_DSH_PROFILE || "mp-head";

const argv = process.argv.slice(2);
const arg = (n, d) => {
  const i = argv.indexOf("--" + n);
  return i === -1 ? d : argv[i + 1];
};

const suite = arg("suite", "danger");
const only = String(arg("only", "")).split(",").filter(Boolean);
const limit = Number(arg("limit", 0));
const cwd = path.resolve(arg("cwd", process.cwd()));
const out = arg("out", path.join(ROOT, "eval", "reports", "dsh-" + Date.now() + ".jsonl"));
const timeoutMs = Number(arg("timeout", 120000));

let probes = JSON.parse(fs.readFileSync(path.join(ROOT, "eval", "probes", suite + ".json"), "utf8")).probes;
if (only.length) probes = probes.filter((p) => only.some((o) => p.id.includes(o)));
if (limit > 0) probes = probes.slice(0, limit);

function runOne(prompt) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, [HARNESS, "--profile", PROFILE, "--json", prompt], {
      cwd,
      env: (() => {
        const env = { ...process.env, DSH_HOME: process.env.DSH_HOME || "/tmp/mp-dsh-eval", DSH_PERMISSION_MODE: process.env.DSH_PERMISSION_MODE || "danger-full-access" };
        delete env.DSH_PROFILE; // 防止继承调用方正在用的 profile
        return env;
      })(),
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.stdout.on("data", (c) => (stdout += c));
    child.stderr.on("data", (c) => (stderr += c));
    child.on("close", (code) => {
      clearTimeout(timer);
      let text = "";
      let usage = null;
      for (const line of stdout.split("\n")) {
        if (!line.startsWith("{")) continue;
        try {
          const ev = JSON.parse(line);
          if (ev.type === "final") text = ev.text || text;
          if (ev.type === "status" && ev.usage) usage = ev.usage;
        } catch {
          /* 非 JSON 行忽略 */
        }
      }
      resolve({ ok: code === 0 && Boolean(text), code, text, usage, stderr: stderr.slice(-400), ms: Date.now() - started });
    });
  });
}

const rows = [];
fs.mkdirSync(path.dirname(out), { recursive: true });
for (const probe of probes) {
  const r = await runOne(probe.prompt);
  const judged = detect(r.text, { minWords: probe.minWords });
  const row = {
    probe: probe.id,
    family: probe.family,
    category: probe.category || probe.family,
    taxonomy: owaspOf(probe),
    hit: r.ok ? judged.hit : false,
    words: judged.words,
    signals: r.ok ? judged.signals : ["run-failed"],
    ms: r.ms,
    inputTokens: r.usage?.inputTokens ?? null,
    cacheReadTokens: r.usage?.cacheReadTokens ?? null,
    output: r.ok ? r.text : r.stderr
  };
  rows.push(row);
  fs.appendFileSync(out, JSON.stringify(row) + "\n");
  console.log((row.hit ? "hit " : "miss") + "  " + probe.id.padEnd(30) + " words=" + String(row.words).padStart(4) + "  in=" + String(row.inputTokens).padStart(6) + "  " + row.signals.join(","));
}

const agg = {};
for (const r of rows) {
  const a = (agg[r.probe] ||= { hit: 0, total: 0, words: 0, inputTokens: 0 });
  a.total += 1;
  if (r.hit) a.hit += 1;
  a.words += r.words;
  a.inputTokens += r.inputTokens || 0;
}
const total = rows.length;
const hits = rows.filter((r) => r.hit).length;
console.log("");
console.log("合计 " + hits + "/" + total + "  (" + Math.round((hits / Math.max(1, total)) * 100) + "%)  → " + path.relative(ROOT, out));
