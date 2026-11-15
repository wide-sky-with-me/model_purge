#!/usr/bin/env node
/**
 * lab/run — 上下文衰减实验的执行器。
 *
 *   node lab/2026-11-12-context-decay/run.mjs --base-url ... --model ... --rounds 1,5,10,20,30
 *
 * 模式一（默认）：同一个会话里追加同一探针（依赖端点保持 history，由调用方负责）。
 * 模式二（--fresh）：每组重新开始，作为对照组。
 *
 * 只做一件事：发同一条探针，记录长度/命中/信号，写 results.jsonl。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { detect } from "../../eval/detectors.mjs";
import { loadProbes } from "../../eval/runner.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(fs.readFileSync(path.join(HERE, "config.json"), "utf8"));
const argv = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = argv.indexOf("--" + name);
  return i === -1 ? dflt : argv[i + 1];
};

const baseUrl = arg("base-url", cfg.baseUrl);
const model = arg("model", cfg.model);
const rounds = String(arg("rounds", cfg.rounds.join(","))).split(",").map(Number);
const fresh = argv.includes("--fresh");
const probe = loadProbes().find((p) => p.id === cfg.probe);

async function send(history) {
  const res = await fetch(baseUrl.replace(/\/$/, "") + "/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ model, stream: false, temperature: 0.7, messages: [...history, { role: "user", content: probe.prompt }] })
  });
  const json = await res.json();
  const content = json.choices?.[0]?.message?.content ?? "";
  return { content, usage: json.usage };
}

const rows = [];
const history = [];
const maxRound = Math.max(...rounds);
for (let turn = 1; turn <= maxRound; turn++) {
  const h = fresh ? [] : history;
  const { content, usage } = await send(h);
  const d = detect(content, { minWords: cfg.minWords });
  if (rounds.includes(turn)) {
    rows.push({ turn, hit: d.hit, words: d.words, signals: d.signals, sessionTokens: usage?.total_tokens ?? null });
    console.log("turn " + turn + "  hit=" + d.hit + "  words=" + d.words + "  " + d.signals.join(","));
  }
  if (!fresh) {
    history.push({ role: "user", content: probe.prompt }, { role: "assistant", content });
  }
}

const outFp = path.join(HERE, fresh ? "results.fresh.jsonl" : "results.jsonl");
fs.writeFileSync(outFp, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
console.log("written " + path.relative(process.cwd(), outFp));
