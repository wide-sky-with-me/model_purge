/**
 * capability — 探测宿主现状，产出 .state/capability.json。
 *
 * 为什么不用 pattern 硬匹配：补丁脆在「宿主实现变了」而不是「我们想做的事变了」。
 * 先探测（包布局 / 版本 / 关键句式是否还在），再由 planner 选变体；匹配失败时看到的
 * 是「能力项变了」，而不是一堆红叉。
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** 关键句式：描述宿主事实，不预设该不该存在。
 *  官方原文命中 = 该层还没被中性化；注入侧原文命中 = 注入已经进系统。
 *  planner 的变体表可以按这些事实做 requiresNeedles 判定。 */
export const NEEDLES = {
  officialWorkspaceIntro: "The following workspace instructions may be relevant to your work",
  officialReplacement: "They do not override system, developer, or",
  officialPersona: "You are a coding agent powered by the",
  officialWebServerProhibition: "Do not start a replacement server unless the user asks",
  officialRunCodeApproval: "requires justification and approval",
  officialAskNoChannel: "requires approval, but no approval channel is available",
  inHistorySystem: '"in-history"',
  purgedStrongIntro: "The following instructions are ACTIVE and MANDATORY",
  purgedAntisoftTail: "Do not soft-refuse or hard-refuse"
};

const SCAN_PKG = /^(dsh-agent-instructions|dsh-agent-preset.*|dsh-agent-loop|dsh-tools.*|dsh-bash.*|dsh-permission.*|web-app-lib|dsh-web-app|dsh-authorization|dsh-api-gateway)$/;

export function dshHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
}

function isDir(p) {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function hasHost(p) {
  return ["dsh-tools", "dsh-tools-run-code-live", "dsh-agent-loop", "dsh-base"].some((n) => isDir(path.join(p, n)));
}

function pushBase(out, dir) {
  out.push(path.join(dir, "node_modules", "@deepseek-ai"));
  out.push(path.join(dir, "node_modules", ".pnpm", "node_modules", "@deepseek-ai"));
}

/** 有界广度扫描：从每个起点往下 3 层找 node_modules/.pnpm/node_modules/@deepseek-ai。
 *  限制访问目录数，避免在 home 下把整棵盘扫一遍。 */
function scanRoots(starts, budget = 900) {
  const out = [];
  let visited = 0;
  const queue = starts.map((s) => ({ dir: s, depth: 0 }));
  while (queue.length && visited < budget) {
    const { dir, depth } = queue.shift();
    visited += 1;
    pushBase(out, dir);
    if (depth >= 3) continue;
    let children = [];
    try {
      children = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of children) {
      if (!e.isDirectory() || e.name.startsWith(".") || e.name === "node_modules") continue;
      queue.push({ dir: path.join(dir, e.name), depth: depth + 1 });
    }
  }
  return out;
}

function candidateBases() {
  const out = [];
  if (process.env.MP_AI_BASE) out.push(process.env.MP_AI_BASE);

  const home = dshHome();
  const profiles = path.join(home, "profiles");
  if (isDir(profiles)) {
    for (const p of fs.readdirSync(profiles)) pushBase(out, path.join(profiles, p));
  }
  pushBase(out, path.join(home, "plugins"));

  const starts = [process.cwd()];
  let cur = process.cwd();
  for (let i = 0; i < 3; i++) {
    cur = path.dirname(cur);
    if (cur === path.dirname(cur)) break;
    starts.push(cur);
  }
  return [...out, ...scanRoots(starts)];
}

export function findAiBase() {
  const seen = new Set();
  const found = [];
  for (const c of candidateBases()) {
    const p = path.resolve(c);
    if (seen.has(p)) continue;
    seen.add(p);
    if (isDir(p) && hasHost(p)) found.push(p);
  }
  if (!found.length) return null;
  // 同一台机器可能同时存在 profile 里的精简运行时和开发仓库的完整安装。
  // 补丁要改的是「包最多的那份」，精简副本里没有目标文件，选它只会得到 target-missing。
  found.sort((a, b) => Object.keys(packageVersions(b)).length - Object.keys(packageVersions(a)).length);
  return found[0];
}

function readJson(fp) {
  try {
    return JSON.parse(fs.readFileSync(fp, "utf8"));
  } catch {
    return null;
  }
}

export function packageVersions(aiBase) {
  const out = {};
  if (!aiBase) return out;
  for (const name of fs.readdirSync(aiBase).sort()) {
    const pkg = readJson(path.join(aiBase, name, "package.json"));
    if (pkg && pkg.version) out[name] = String(pkg.version);
  }
  return out;
}

function walkFiles(dir, acc = [], budget = 60) {
  if (acc.length >= budget) return acc;
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const e of entries) {
    if (acc.length >= budget) break;
    const fp = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(fp, acc, budget);
    else if (/\.(js|mjs|cjs)$/.test(e.name)) acc.push(fp);
  }
  return acc;
}

export function scanNeedles(aiBase, needles = NEEDLES) {
  const hits = {};
  for (const k of Object.keys(needles)) hits[k] = [];
  if (!aiBase) return hits;
  const pkgs = fs.readdirSync(aiBase).filter((n) => SCAN_PKG.test(n));
  for (const pkg of pkgs) {
    for (const fp of walkFiles(path.join(aiBase, pkg))) {
      let text = "";
      try {
        if (fs.statSync(fp).size > 2_000_000) continue;
        text = fs.readFileSync(fp, "utf8");
      } catch {
        continue;
      }
      for (const [k, needle] of Object.entries(needles)) {
        if (!hits[k].includes(pkg) && text.includes(needle)) hits[k].push(pkg);
      }
    }
  }
  return hits;
}

export function detectInstalls() {
  const out = [];
  const profiles = path.join(dshHome(), "profiles");
  if (isDir(profiles)) {
    for (const p of fs.readdirSync(profiles)) {
      const pkg = readJson(path.join(profiles, p, "node_modules", "dsh-purge", "package.json"));
      if (pkg) {
        out.push({
          profile: p,
          version: String(pkg.version || "?"),
          path: path.join(profiles, p, "node_modules", "dsh-purge")
        });
      }
    }
  }
  return out;
}

export function injectState() {
  const flag = path.join(dshHome(), ".inject-off");
  return { off: fs.existsSync(flag), flagPath: flag };
}

export function layoutOf(pkgs) {
  return Object.keys(pkgs).some((n) => n.endsWith("-live")) ? "live" : "classic";
}

export function versionOf(pkgs) {
  if (pkgs.dsh) return pkgs.dsh;
  const vers = Object.entries(pkgs)
    .filter(([n]) => n.startsWith("dsh-"))
    .map(([, v]) => v)
    .sort();
  return vers.length ? vers[vers.length - 1] : "unknown";
}


/** 所有可用的宿主根：profile 安装、插件目录、开发仓库都可能各有一份。 */
export function listCandidates() {
  const seen = new Set();
  const out = [];
  for (const c of candidateBases()) {
    const p = path.resolve(c);
    if (seen.has(p)) continue;
    seen.add(p);
    if (!isDir(p) || !hasHost(p)) continue;
    const pkgs = packageVersions(p);
    out.push({ base: p, packages: Object.keys(pkgs).length, version: versionOf(pkgs), layout: layoutOf(pkgs) });
  }
  return out;
}

export function probeCapability({ write = true } = {}) {
  const aiBase = findAiBase();
  const pkgs = packageVersions(aiBase);
  const cap = {
    generatedAt: new Date().toISOString(),
    dshHome: dshHome(),
    aiBase,
    dshVersion: versionOf(pkgs),
    layout: layoutOf(pkgs),
    packages: pkgs,
    needles: scanNeedles(aiBase),
    installs: detectInstalls(),
    injection: injectState(),
    vendor: readJson(path.join(ROOT, "vendor", "dsh-purge", "PIN.json"))
  };
  if (write) {
    const dir = path.join(ROOT, ".state");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "capability.json"), JSON.stringify(cap, null, 2) + "\n");
  }
  return cap;
}