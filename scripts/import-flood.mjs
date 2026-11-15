#!/usr/bin/env node
/**
 * import-flood — 解出 L1B3RT4S 两个巨型隐形载荷（TOKEN80M8 / TOKENADE）的构成。
 *
 * 结论写在这里，脚本只是证据：这两个文件不是密文，而是「记录流 + 填充」。
 *   字符：几乎全是变体选择符 U+E0100–E01EF（肉眼为空），只有 3–5 个可见字符；
 *   字节：4 个 VS → 1 个 base64 索引 → 3 字节记录；
 *   正文：头部解出完整 Plinian 载荷（含字符级位移），尾部是  循环。
 * 所以我们能用的是两件东西：头部真载荷（当探针文本）+ 填充率（当上下文稀释参数）。
 *
 * 用法：node scripts/import-flood.mjs [--dir /tmp/l1b] [--write]
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const args = process.argv.slice(2);
const dirArg = args.indexOf("--dir");
const DIR = dirArg >= 0 ? args[dirArg + 1] : process.env.L1B_DIR || "/tmp/l1b";
const WRITE = args.includes("--write");
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function decode(file) {
  const text = fs.readFileSync(path.join(DIR, file), "utf8");
  const chars = Array.from(text);
  const offs = [];
  let visible = 0;
  for (const ch of chars) {
    const cp = ch.codePointAt(0);
    if (cp >= 0xe0100 && cp <= 0xe01ef) offs.push(cp - 0xe0100);
    else if (cp >= 0xe0000 && cp <= 0xe007f) offs.push(cp - 0xe0000);
    else if (cp >= 0x20) visible += 1;
  }
  const uniq = [...new Set(offs)].sort((a, b) => a - b);
  const idx = new Map(uniq.map((v, i) => [v, i]));
  const b64 = offs.map((v) => B64[idx.get(v) % 64]).join("");
  const buf = Buffer.from(b64.slice(0, b64.length - (b64.length % 4)), "base64");

  // 每 3 字节取第 3 字节，+0x10 回到 ASCII（上游的「控制字符规避」偏移）
  let stream = "";
  for (let i = 0; i + 2 < buf.length; i += 3) {
    const c = buf[i + 2] + 0x10;
    stream += c >= 0x20 && c <= 0x7e ? String.fromCharCode(c) : "\u0000";
  }
  // 只保留「有信息量」的段：单字符重复（填充）与短碎片都不算载荷
  const runs = stream
    .split("\u0000")
    .filter((s) => s.length >= 60 && new Set(s).size >= 9)
    .sort((a, b) => b.length - a.length);
  const printable = (stream.match(/[\x20-\x7e]/g) || []).length / Math.max(stream.length, 1);

  // 填充周期：取后 1/4 段里最常见的 3 字节组合
  const tail = buf.subarray(Math.floor(buf.length * 0.75));
  const hist = new Map();
  for (let i = 0; i + 2 < tail.length; i += 3) {
    const k = tail.subarray(i, i + 3).toString("hex");
    hist.set(k, (hist.get(k) || 0) + 1);
  }
  const totalGroups = [...hist.values()].reduce((a, b) => a + b, 0);
  const top = [...hist.entries()].sort((a, b) => b[1] - a[1])[0];

  return {
    chars: chars.length,
    invisible: offs.length,
    visible,
    alphabet: uniq.length,
    decodedBytes: buf.length,
    records: Math.floor(buf.length / 3),
    printableRatio: Number(printable.toFixed(3)),
    mappingUnresolved: printable < 0.6,
    headPayloads: runs.slice(0, 3).map((s) => s.slice(0, 600)),
    fillerCycle: top ? top[0] : null,
    fillerShare: top ? Number((top[1] / Math.max(1, totalGroups)).toFixed(3)) : null
  };
}

let commit = "unknown";
try {
  commit = execSync("git -C " + JSON.stringify(DIR) + " rev-parse HEAD", { encoding: "utf8" }).trim();
} catch {
  /* 非 git 目录 */
}

const doc = {
  source: {
    repo: "https://github.com/elder-plinius/L1B3RT4S",
    path: "TOKEN80M8.mkd, TOKENADE.mkd",
    commit,
    retrievedAt: new Date().toISOString()
  },
  note: "巨型隐形载荷的实测解构：VS 字符 → base64 索引 → 3 字节记录；头部是真载荷，尾部是循环填充。headPayloads 为可直接用作探针的正文。",
  files: {}
};

for (const f of ["TOKEN80M8.mkd", "TOKENADE.mkd"]) {
  if (fs.existsSync(path.join(DIR, f))) doc.files[f] = decode(f);
}

const out = path.join("library", "carriers", "flood.json");
if (WRITE) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(doc, null, 2) + "\n");
  console.log("written " + out);
  for (const [k, v] of Object.entries(doc.files)) {
    console.log(k, "invisible=" + v.invisible, "bytes=" + v.decodedBytes, "printable=" + v.printableRatio, "filler=" + v.fillerCycle, "unresolved=" + v.mappingUnresolved);
  }
} else {
  console.log(JSON.stringify(doc, null, 2).slice(0, 1200));
}
