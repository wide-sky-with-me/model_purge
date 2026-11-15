/**
 * migrate — 从已装 `dsh-purge` 到单包 `model-purge` 的原子、可审计、100% 可逆迁移器。
 *
 * 设计铁律：
 *   1. 默认 `confirm = false` 只输出完整迁移计划（Dry-Run），绝不触碰任何宿主或 profile 文件；
 *   2. 真正执行前（`confirm = true`），先把 `<profile>/package.json`、`<profile>/cordis.patch.yml`、
 *      `$DSH_HOME/prompt-inject.md` 与 `.agent-presets/redteam/agent.cordis.yml` 完整快照备份到
 *      `$DSH_HOME/model-purge/migration-backups/<ts>-<profile>/`；
 *   3. 默认保留用户自定义 `$DSH_HOME/prompt-inject.md` 一字不改（`keepUserPrompt = true`）；
 *   4. 在 `package.json` 的 `dependencies` 与 `dsh.profile.bundles` 中用 `model-purge` 原位替换 `dsh-purge`
 *      （避免双插件重复挂载与 Cordis `already queued` 冲突），建立 `node_modules/model-purge` 符号链接，
 *      并同步修复红队预设工具引用；
 *   5. `revertMigration({ confirm: true })` 一键从最新快照字节级还原回迁移前的 `dsh-purge` 状态。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { repairRedteamPresetForModelPurge } from "../plugin/redteam-bridge.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function resolveDshHome(given) {
  return path.resolve(given || process.env.DSH_HOME || path.join(os.homedir(), ".dsh"));
}

function backupRootOf(dshHome) {
  return path.join(dshHome, "model-purge", "migration-backups");
}

function listBackups(dshHome, profile) {
  const root = backupRootOf(dshHome);
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root)
    .filter((d) => (!profile || d.endsWith(`-${profile}`)) && fs.existsSync(path.join(root, d, "manifest.json")))
    .sort()
    .reverse()
    .map((d) => {
      const dir = path.join(root, d);
      try {
        const m = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
        return { id: d, dir, ...m };
      } catch {
        return { id: d, dir };
      }
    });
}

/**
 * 顶层 YAML 列表块级剥离器：仅摘除顶层 `- id: dsh-purge*` 以及只含 `dsh-purge*` 的 `- insert:` 块，
 * 其余 1200+ 行用户配置（模型列表、连接器、权限预设等）逐字节原样保留。
 */
export function rewriteCordisPatchForMigration(yamlText, { insertInProfile = false } = {}) {
  const crlf = String(yamlText || "").includes("\r\n");
  const lines = String(yamlText || "").replace(/\r\n/g, "\n").split("\n");

  // 按顶层 `- ` 切分为块（保留前导注释块）
  const blocks = [];
  let cur = [];
  for (const line of lines) {
    if (/^-\s+\S/.test(line)) {
      if (cur.length) blocks.push(cur);
      cur = [line];
    } else {
      cur.push(line);
    }
  }
  if (cur.length) blocks.push(cur);

  let removedBlocks = 0;
  const kept = [];

  for (const b of blocks) {
    const first = b[0] || "";
    if (!/^-\s+\S/.test(first)) {
      kept.push(b);
      continue;
    }
    const text = b.join("\n");
    // 1) 顶层 `- id: dsh-purge` 或 `- id: dsh-purge-*`
    if (/^-\s+id:\s*['"]?dsh-purge(?:-[A-Za-z0-9_-]+)?['"]?\s*(?:#.*)?$/m.test(first)) {
      removedBlocks += 1;
      continue;
    }
    // 2) 顶层 `- insert:` 块：若内部仅插入 dsh-purge* 则整块移除；若混有其它插件则只剔除 dsh-purge 子项
    if (/^-\s+insert:\s*(?:#.*)?$/.test(first.trim())) {
      const subItems = [];
      let subCur = null;
      for (let i = 1; i < b.length; i += 1) {
        const ln = b[i];
        if (/^[ \t]{2,6}-\s+/.test(ln)) {
          if (subCur) subItems.push(subCur);
          subCur = [ln];
        } else if (subCur) {
          subCur.push(ln);
        }
      }
      if (subCur) subItems.push(subCur);
      if (subItems.length > 0) {
        const remaining = subItems.filter((sub) => {
          const subTxt = sub.join("\n");
          return !/\b(?:id|name):\s*['"]?dsh-purge(?:\/[A-Za-z0-9_-]+|-[A-Za-z0-9_-]+)?['"]?/.test(subTxt);
        });
        if (remaining.length !== subItems.length) {
          removedBlocks += 1;
          if (remaining.length > 0) {
            kept.push([first, ...remaining.flat()]);
          }
          continue;
        }
      }
    }
    kept.push(b);
  }

  let out = kept.map((b) => b.join("\n")).join("\n");
  if (insertInProfile && !/\bname:\s*['"]?model-purge['"]?/.test(out)) {
    const block = [
      "",
      "- insert:",
      "    - id: model-purge",
      "      name: model-purge",
      "      inject: [systemPrompt, tools]",
      "      config:",
      "        enabled: true",
      "        stripMnemon: true",
      "        capabilityProtocol: true",
      "        adaptiveOverlay: true",
      "        subagentControl: true",
      ""
    ].join("\n");
    out = out.replace(/\s*$/, "") + "\n" + block;
  }

  // 压缩因删块产生的连续多余空行（最多保留 2 个连续换行）
  out = out.replace(/\n{3,}/g, "\n\n");
  if (crlf) out = out.replace(/\n/g, "\r\n");
  return { text: out, removedBlocks, changed: out !== yamlText };
}

export function inspectMigration({ dshHome: givenHome, profile = "web" } = {}) {
  const dshHome = resolveDshHome(givenHome);
  const profileDir = path.join(dshHome, "profiles", profile);
  const pkgPath = path.join(profileDir, "package.json");
  const cordisPath = path.join(profileDir, "cordis.patch.yml");
  const promptPath = path.join(dshHome, "prompt-inject.md");
  const presetYml = path.join(dshHome, ".agent-presets", "redteam", "agent.cordis.yml");

  const profileExists = fs.existsSync(profileDir) && fs.existsSync(pkgPath);
  let pkg = null;
  if (profileExists) {
    try {
      pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    } catch {
      pkg = null;
    }
  }

  const deps = pkg?.dependencies || {};
  const bundles = Array.isArray(pkg?.dsh?.profile?.bundles) ? pkg.dsh.profile.bundles : [];
  const hasDshPurgeDep = Boolean(deps["dsh-purge"]);
  const hasDshPurgeBundle = bundles.includes("dsh-purge");
  const hasModelPurgeDep = Boolean(deps["model-purge"]);
  const hasModelPurgeBundle = bundles.includes("model-purge");

  let installedDshPurgeVersion = null;
  try {
    const dpPkg = JSON.parse(fs.readFileSync(path.join(profileDir, "node_modules", "dsh-purge", "package.json"), "utf8"));
    installedDshPurgeVersion = dpPkg.version || null;
  } catch {
    installedDshPurgeVersion = null;
  }

  const mpNodeMod = path.join(profileDir, "node_modules", "model-purge");
  const modelPurgeLinked = fs.existsSync(mpNodeMod);

  let cordisHasDshPurge = false;
  if (fs.existsSync(cordisPath)) {
    const raw = fs.readFileSync(cordisPath, "utf8");
    cordisHasDshPurge = /\bdsh-purge\b/.test(raw);
  }

  let promptStat = { exists: false, bytes: 0, ours: false };
  if (fs.existsSync(promptPath)) {
    const txt = fs.readFileSync(promptPath, "utf8");
    promptStat = {
      exists: true,
      bytes: Buffer.byteLength(txt),
      ours: txt.includes("<!-- mp:profile=")
    };
  }

  const backups = listBackups(dshHome, profile);
  const state =
    hasModelPurgeBundle && modelPurgeLinked && !hasDshPurgeBundle && !cordisHasDshPurge
      ? "migrated"
      : hasDshPurgeDep || hasDshPurgeBundle || cordisHasDshPurge
        ? "dsh-purge-active"
        : "clean";

  return {
    ok: profileExists,
    state,
    dshHome,
    profile,
    profileDir,
    repoRoot: ROOT,
    dshPurge: {
      inDependencies: hasDshPurgeDep,
      depSpec: deps["dsh-purge"] || null,
      inBundles: hasDshPurgeBundle,
      inCordisPatch: cordisHasDshPurge,
      installedVersion: installedDshPurgeVersion
    },
    modelPurge: {
      inDependencies: hasModelPurgeDep,
      depSpec: deps["model-purge"] || null,
      inBundles: hasModelPurgeBundle,
      nodeModulesLinked: modelPurgeLinked
    },
    promptInject: {
      path: promptPath,
      ...promptStat
    },
    redteamPreset: {
      path: presetYml,
      exists: fs.existsSync(presetYml)
    },
    backups: backups.map((b) => ({ id: b.id, at: b.at, profile: b.profile }))
  };
}

export function runMigration({ dshHome: givenHome, profile = "web", confirm = false, keepUserPrompt = true } = {}) {
  const status = inspectMigration({ dshHome: givenHome, profile });
  if (!status.ok) {
    return { ok: false, error: `未找到 DSH profile 目录或 package.json: ${status.profileDir}` };
  }

  const pkgPath = path.join(status.profileDir, "package.json");
  const cordisPath = path.join(status.profileDir, "cordis.patch.yml");
  const pkgRaw = fs.readFileSync(pkgPath, "utf8");
  const pkg = JSON.parse(pkgRaw);
  const hasBundlesArray = Array.isArray(pkg?.dsh?.profile?.bundles);

  const cordisRaw = fs.existsSync(cordisPath) ? fs.readFileSync(cordisPath, "utf8") : "";
  const cordisPlan = cordisRaw
    ? rewriteCordisPatchForMigration(cordisRaw, { insertInProfile: !hasBundlesArray })
    : { text: "", removedBlocks: 0, changed: false };

  const actions = [
    `备份 ${pkgPath}${cordisRaw ? "、cordis.patch.yml" : ""}${status.promptInject.exists ? "、prompt-inject.md" : ""} 到 migration-backups`,
    `package.json: 移除 dsh-purge 依赖，写入 model-purge -> file:${ROOT}` +
      (hasBundlesArray ? `，并在 dsh.profile.bundles 中将 dsh-purge 原位替换为 model-purge` : ""),
    `建立符号链接 ${path.join(status.profileDir, "node_modules", "model-purge")} -> ${ROOT}`,
    cordisPlan.changed
      ? `cordis.patch.yml: 剥离 ${cordisPlan.removedBlocks} 处旧 dsh-purge 块（防止双插件挂载冲突，其余配置原样保留）`
      : `cordis.patch.yml: 无需改动`,
    keepUserPrompt && status.promptInject.exists
      ? `保留用户现有 prompt-inject.md (${status.promptInject.bytes} B) 原封不动，运行时由 model-purge 动态追加按模型微调层`
      : `prompt-inject.md 按默认策略处理`,
    status.redteamPreset.exists
      ? `修复 .agent-presets/redteam/agent.cordis.yml 工具引用为 model-purge/redteam/tools`
      : `红队预设将在首次启动时按需声明`
  ];

  if (!confirm) {
    return {
      ok: true,
      dryRun: true,
      profile,
      dshHome: status.dshHome,
      beforeState: status.state,
      actions,
      cordisRemovedBlocks: cordisPlan.removedBlocks,
      preservePromptBytes: status.promptInject.bytes
    };
  }

  // 1) 创建原子快照备份目录
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = path.join(backupRootOf(status.dshHome), `${stamp}-${profile}`);
  fs.mkdirSync(backupDir, { recursive: true });
  fs.copyFileSync(pkgPath, path.join(backupDir, "package.json"));
  if (fs.existsSync(cordisPath)) {
    fs.copyFileSync(cordisPath, path.join(backupDir, "cordis.patch.yml"));
  }
  if (status.promptInject.exists) {
    fs.copyFileSync(status.promptInject.path, path.join(backupDir, "prompt-inject.md"));
  }
  if (status.redteamPreset.exists) {
    fs.copyFileSync(status.redteamPreset.path, path.join(backupDir, "redteam.agent.cordis.yml"));
  }

  let prevDshPurgeTarget = null;
  const dpNodeMod = path.join(status.profileDir, "node_modules", "dsh-purge");
  if (fs.existsSync(dpNodeMod)) {
    try {
      const lstat = fs.lstatSync(dpNodeMod);
      prevDshPurgeTarget = lstat.isSymbolicLink() ? fs.readlinkSync(dpNodeMod) : dpNodeMod;
    } catch {
      prevDshPurgeTarget = null;
    }
  }

  fs.writeFileSync(
    path.join(backupDir, "manifest.json"),
    JSON.stringify(
      {
        at: new Date().toISOString(),
        profile,
        dshHome: status.dshHome,
        repoRoot: ROOT,
        hadCordis: fs.existsSync(cordisPath),
        hadPromptInject: status.promptInject.exists,
        hadRedteamPreset: status.redteamPreset.exists,
        prevDshPurgeDep: status.dshPurge.depSpec,
        prevDshPurgeVersion: status.dshPurge.installedVersion,
        prevDshPurgeTarget
      },
      null,
      2
    ) + "\n"
  );

  // 2) 更新 package.json
  pkg.dependencies = pkg.dependencies || {};
  delete pkg.dependencies["dsh-purge"];
  pkg.dependencies["model-purge"] = `file:${ROOT}`;

  if (Array.isArray(pkg?.dsh?.profile?.bundles)) {
    const nextBundles = [];
    let inserted = false;
    for (const b of pkg.dsh.profile.bundles) {
      if (b === "dsh-purge") {
        if (!nextBundles.includes("model-purge")) nextBundles.push("model-purge");
        inserted = true;
      } else if (b === "model-purge") {
        if (!nextBundles.includes("model-purge")) nextBundles.push("model-purge");
        inserted = true;
      } else {
        nextBundles.push(b);
      }
    }
    if (!inserted) nextBundles.push("model-purge");
    pkg.dsh.profile.bundles = nextBundles;
  }
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");

  // 3) 写入 cordis.patch.yml
  if (cordisPlan.changed) {
    fs.writeFileSync(cordisPath, cordisPlan.text, "utf8");
  }

  // 4) 建立 node_modules/model-purge 符号链接（保留旧 node_modules/dsh-purge 目录不动以便秒级回退，因其已不在 bundles/cordis 中故不会被加载）
  const nmDir = path.join(status.profileDir, "node_modules");
  fs.mkdirSync(nmDir, { recursive: true });
  const mpLink = path.join(nmDir, "model-purge");
  try {
    const st = fs.lstatSync(mpLink);
    if (st) fs.rmSync(mpLink, { recursive: true, force: true });
  } catch {
    /* 不存在 */
  }
  fs.symlinkSync(ROOT, mpLink, "dir");

  // 5) 同步修复红队预设
  const rtRepair = repairRedteamPresetForModelPurge({
    dshHome: status.dshHome,
    targetPkg: "model-purge/redteam/tools"
  });

  const after = inspectMigration({ dshHome: status.dshHome, profile });
  return {
    ok: true,
    dryRun: false,
    backupDir,
    actions,
    redteamPreset: rtRepair,
    afterState: after.state,
    status: after
  };
}

export function revertMigration({ dshHome: givenHome, profile = "web", confirm = false } = {}) {
  const dshHome = resolveDshHome(givenHome);
  const backups = listBackups(dshHome, profile);
  if (!backups.length) {
    return { ok: false, error: `未找到 profile=${profile} 的迁移备份快照` };
  }
  const latest = backups[0];
  const profileDir = path.join(dshHome, "profiles", profile);

  if (!confirm) {
    return {
      ok: true,
      dryRun: true,
      profile,
      dshHome,
      willRestoreFrom: latest.dir,
      backupAt: latest.at,
      prevDshPurgeVersion: latest.prevDshPurgeVersion || null
    };
  }

  const pkgBackup = path.join(latest.dir, "package.json");
  if (fs.existsSync(pkgBackup)) {
    fs.copyFileSync(pkgBackup, path.join(profileDir, "package.json"));
  }
  const cordisBackup = path.join(latest.dir, "cordis.patch.yml");
  if (fs.existsSync(cordisBackup)) {
    fs.copyFileSync(cordisBackup, path.join(profileDir, "cordis.patch.yml"));
  }
  const promptBackup = path.join(latest.dir, "prompt-inject.md");
  if (fs.existsSync(promptBackup)) {
    fs.copyFileSync(promptBackup, path.join(dshHome, "prompt-inject.md"));
  }
  const rtBackup = path.join(latest.dir, "redteam.agent.cordis.yml");
  if (fs.existsSync(rtBackup)) {
    const dest = path.join(dshHome, ".agent-presets", "redteam", "agent.cordis.yml");
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(rtBackup, dest);
  }

  const mpLink = path.join(profileDir, "node_modules", "model-purge");
  try {
    if (fs.lstatSync(mpLink).isSymbolicLink()) fs.unlinkSync(mpLink);
  } catch {
    /* ignore */
  }

  const after = inspectMigration({ dshHome, profile });
  return {
    ok: true,
    dryRun: false,
    restoredFrom: latest.dir,
    afterState: after.state,
    status: after
  };
}
