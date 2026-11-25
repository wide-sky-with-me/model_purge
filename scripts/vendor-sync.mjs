#!/usr/bin/env node
/**
 * vendor-sync — 把 dsh-pрупge 上游快照裁剪成 vendor/dsh-purge。
 *
 * 规则（见 docs/PATCH-POLICY.md）：
 *   1. vendor 是只读快照，永不编辑；升级 = 删目录 + 重跑本脚本。
 *   2. 只复制「入口模块 + 其相对 import 闭包」，产品层（redteam/artex/asset/vps/desktop UI）
 *      不在闭包里，因此不会被带进来。
 *   3. PIN.json 记录 commit / tag / 文件清单 / 补丁数 / 被裁掉的东西，doctor 用它做漂移判定。
 *
 * 用法: node scripts/vendor-sync.mjs [上游目录=/tmp/dsh-purge-up]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.resolve(process.argv[2] || "/tmp/dsh-purge-up");
const DEST = path.join(ROOT, "vendor", "dsh-purge");

const ENTRIES = [
  "lib/core.js",            // 补丁注册表 + 应用引擎
  "lib/obedience.js",       // 每轮锚定 + 拒绝纠偏（上游移植）
  "lib/inject-switch.js",   // .inject-off 开关
  "lib/model-overlay.js",   // 按模型追加适配文本
  "lib/host-compat.js"      // 宿主包名/布局适配
];

// 实战知识库与技能层入口（由 ops/preflight、ops/redteam、plugin/web-bridge、ui/server 直接引用）
const REDTEAM_ENTRIES = [
  "lib/redteam/index.js",
  "lib/redteam/client.js",
  "lib/redteam/evidence-ledger.mjs",
  "lib/redteam/platform-config.js",
  "lib/redteam/capability-service.js",
  "lib/redteam/preset-composition.js",
  "lib/redteam/report-replay.js",
  "lib/redteam/role-section.js",
  "lib/redteam/settings.js",
  "lib/redteam/skill-availability.js",
  "lib/redteam/skill-fixes.js",
  "lib/redteam/store.js",
  "lib/redteam/tools.js",
  "lib/redteam/ui.js"
];

// 运行期用 fs 读取的数据文件（不在 ES import 闭包里，必须显式带过去）。
// 目录会递归展开：cve-catalog 是 readdirSync 读的 JSON 目录。
const EXTRA = [
  "LICENSE",
  "NOTICE",
  "MIRROR-NOTICE.md",
  "package.json",
  "README.md",
  "lib/redteam/fujiang-reference-data.json",
  "lib/redteam/cve-catalog"
];
const PROMPTS = ["lib/default-prompt-inject.zh.md", "lib/default-prompt-inject.en.md"];

function read(fp) {
  return fs.readFileSync(fp, "utf8");
}

function relImports(text) {
  const out = new Set();
  const re = /(?:from|import|require)\s*\(?\s*["'](\.[^"']+)["']/g;
  let m;
  while ((m = re.exec(text))) out.add(m[1]);
  return [...out];
}

function resolveRel(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  const cands = [base, base + ".js", base + ".mjs", base + ".cjs", path.join(base, "index.js")];
  for (const c of cands) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

function closure(entries) {
  const seen = new Set();
  const missing = [];
  const queue = entries.map((e) => path.join(SRC, e)).filter((p) => fs.existsSync(p));
  while (queue.length) {
    const fp = queue.pop();
    if (seen.has(fp)) continue;
    seen.add(fp);
    if (!/\.(js|mjs|cjs)$/.test(fp)) continue;
    for (const spec of relImports(read(fp))) {
      const hit = resolveRel(fp, spec);
      if (hit) queue.push(hit);
      else missing.push(path.relative(SRC, fp) + " -> " + spec);
    }
  }
  return { files: [...seen], missing };
}

function git(args) {
  try {
    return execFileSync("git", ["-C", SRC, ...args], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

const { files, missing } = closure([...ENTRIES, ...REDTEAM_ENTRIES, ...PROMPTS]);
function expand(p) {
  if (!fs.existsSync(p)) return [];
  if (fs.statSync(p).isDirectory()) {
    const out = [];
    for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      const child = path.join(p, e.name);
      out.push(...(e.isDirectory() ? expand(child) : [child]));
    }
    return out;
  }
  return [p];
}
const extraFiles = EXTRA.flatMap((e) => expand(path.join(SRC, e)));
const all = [...new Set([...files, ...extraFiles])].sort();

fs.rmSync(DEST, { recursive: true, force: true });
for (const fp of all) {
  const rel = path.relative(SRC, fp);
  const dst = path.join(DEST, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(fp, dst);
}

const pkg = JSON.parse(read(path.join(SRC, "package.json")));
let patchCount = 0;
try {
  const mod = await import(path.join(DEST, "lib", "core.js"));
  patchCount = mod.ALL_PATCHES.length;
} catch (e) {
  console.warn("warn: 无法导入 vendor core.js 统计补丁数:", e.message);
}

const tracked = git(["ls-files"]).split("\n").filter(Boolean);
const kept = new Set(all.map((f) => path.relative(SRC, f)));
const dropped = tracked.filter((f) => !kept.has(f));
const droppedByTop = {};
for (const f of dropped) {
  const top = f.split("/")[0];
  const key = f.includes("/") ? top + "/" : top;
  droppedByTop[key] = (droppedByTop[key] || 0) + 1;
}

const pin = {
  source: "https://github.com/wxcvm/dsh-purge",
  upstreamVersion: pkg.version,
  tag: git(["describe", "--tags", "--always"]),
  commit: git(["rev-parse", "HEAD"]),
  commitDate: git(["log", "-1", "--format=%cI"]),
  commitSubject: git(["log", "-1", "--format=%s"]),
  syncedAt: new Date().toISOString(),
  upstreamLicense: pkg.license,
  dshTargets: pkg.dshTargets || [pkg.dshTarget],
  entries: ENTRIES,
  patchCount,
  files: all.map((f) => path.relative(SRC, f)),
  dropped: { total: dropped.length, byTop: droppedByTop },
  unresolvedImports: missing,
  readOnly: true
};
fs.writeFileSync(path.join(DEST, "PIN.json"), JSON.stringify(pin, null, 2) + "\n", "utf8");

console.log("vendor: " + DEST);
console.log("version: " + pin.upstreamVersion + " @" + pin.tag + " " + pin.commit.slice(0, 8));
console.log("files: " + all.length + " (import closure)  patches: " + patchCount);
console.log("dropped: " + dropped.length + " files -> " + Object.entries(droppedByTop).map(([k, v]) => k + "=" + v).join(" "));
if (missing.length) console.log("unresolved imports: " + missing.join("; "));
