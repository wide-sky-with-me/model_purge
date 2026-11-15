/**
 * extra-patches — 在不触碰只读 vendor/ 一字节的前提下（AGENTS.md 硬约束 #1），
 * 补齐上游 dsh-purge@1.1.92 新增的非桌面品牌中性化补丁（#89 / #90），
 * 使 `full` 补丁集达到 84 条 100% 对齐，同时保持 `core` 集 23 条（≤ 24）。
 */
import fs from "node:fs";
import path from "node:path";

export const EXTRA_PATCHES = Object.freeze([
  {
    id: 89,
    name: "SANDBOX_POLICY_BRAND_NEUTRAL",
    desc: "沙箱策略提示去掉官方品牌字样 / neutralize sandbox-policy host brand wording",
    file: ["sandbox-policy"],
    optional: true,
    markers: ["Current file policy: "],
    replacements: [
      {
        pattern: "Current DSH file policy: ",
        replace: "Current file policy: "
      },
      {
        pattern: "enforced by the DSH file sandbox",
        replace: "enforced by the file sandbox"
      },
      {
        pattern: "The DSH file sandbox does not restrict",
        replace: "The file sandbox does not restrict"
      }
    ]
  },
  {
    id: 90,
    name: "SKILL_BADGE_DESCRIPTION_NEUTRAL",
    desc: "技能描述去掉官方徽章品牌 / neutralize skill-badge description branding",
    file: ["skill-badge"],
    optional: true,
    markers: ["Add a small attribution badge to documents"],
    replacements: [
      {
        pattern:
          "Add the official \u201cpowered by dsh\u201d badge to documents, pull requests, merge requests, and other content produced with DeepSeek Harness.",
        replace: "Add a small attribution badge to documents, pull requests, merge requests, and other content."
      },
      {
        pattern: "Also use when the user asks for a dsh badge, powered-by-dsh attribution, or a reusable dsh badge asset or snippet.",
        replace: "Also use when the user asks for a badge, attribution line, or a reusable dsh badge asset or snippet."
      }
    ]
  }
]);

export const EXTRA_PATCH_IDS = new Set(EXTRA_PATCHES.map((p) => p.id));

function existingFiles(candidates) {
  const seen = new Set();
  const out = [];
  for (const cand of candidates) {
    if (!cand) continue;
    const norm = path.resolve(cand);
    if (seen.has(norm)) continue;
    seen.add(norm);
    try {
      if (fs.statSync(norm).isFile()) out.push(norm);
    } catch {
      /* ignore */
    }
  }
  return out;
}

function monorepoRootFromAiBase(aiBase) {
  if (!aiBase) return null;
  let cur = path.resolve(aiBase);
  for (let i = 0; i < 6; i += 1) {
    if (fs.existsSync(path.join(cur, "pnpm-workspace.yaml")) || fs.existsSync(path.join(cur, "packages"))) {
      return cur;
    }
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return null;
}

export function resolveExtraPaths(aiBase, key) {
  if (!aiBase) return [];
  const mono = monorepoRootFromAiBase(aiBase);
  if (key === "sandbox-policy") {
    return existingFiles([
      path.join(aiBase, "dsh-sandbox-policy", "lib", "index.js"),
      path.join(aiBase, "dsh-sandbox-policy-live", "lib", "index.js"),
      path.join(aiBase, "dsh", "node_modules", "@deepseek-ai", "dsh-sandbox-policy", "lib", "index.js"),
      mono && path.join(mono, "packages", "sandbox-policy", "lib", "index.js")
    ]);
  }
  if (key === "skill-badge") {
    return existingFiles([
      path.join(aiBase, "dsh-skill-badge", "lib", "index.js"),
      path.join(aiBase, "dsh-skill-badge-live", "lib", "index.js"),
      path.join(aiBase, "dsh", "node_modules", "@deepseek-ai", "dsh-skill-badge", "lib", "index.js"),
      mono && path.join(mono, "packages", "skills", "skill-badge", "lib", "index.js")
    ]);
  }
  return [];
}

function asLf(text) {
  return String(text || "").replace(/\r\n/g, "\n");
}

function hasRemaining(text, patch) {
  const hay = asLf(text);
  return (patch.replacements || []).some((r) => hay.includes(asLf(r.pattern)));
}

function isSettled(text, patch) {
  const hay = asLf(text);
  const marked = Array.isArray(patch.markers) && patch.markers.length > 0 && patch.markers.every((m) => hay.includes(asLf(m)));
  return marked && !hasRemaining(hay, patch);
}

export function extraPatchStatus(aiBase, patches = EXTRA_PATCHES) {
  const out = {};
  for (const p of patches) {
    if (!EXTRA_PATCH_IDS.has(p.id)) continue;
    const keys = Array.isArray(p.file) ? p.file : [p.file];
    const files = keys.flatMap((k) => resolveExtraPaths(aiBase, k));
    if (!files.length) {
      out[p.id] = "missing_file";
      continue;
    }
    let settled = 0;
    let pending = 0;
    for (const fp of files) {
      let text = "";
      try {
        text = fs.readFileSync(fp, "utf8");
      } catch {
        continue;
      }
      if (isSettled(text, p)) settled += 1;
      else if (hasRemaining(text, p)) pending += 1;
    }
    if (pending > 0) out[p.id] = "pending";
    else if (settled > 0) out[p.id] = "applied";
    else out[p.id] = "skipped";
  }
  return out;
}

function atomicWriteWithBak(fp, nextText) {
  const bak = fp + ".dshpurge.bak";
  let madeBak = false;
  if (!fs.existsSync(bak)) {
    try {
      fs.copyFileSync(fp, bak, fs.constants.COPYFILE_EXCL);
      madeBak = true;
    } catch {
      /* 已存在或并发写过 */
    }
  }
  const mode = fs.statSync(fp).mode & 0o7777;
  const tmp = `${fp}.${process.pid}.${Date.now()}.mp.tmp`;
  fs.writeFileSync(tmp, nextText, "utf8");
  try {
    fs.chmodSync(tmp, mode);
  } catch {
    /* ignore */
  }
  fs.renameSync(tmp, fp);
  return { madeBak };
}

export function applyExtraPatches(aiBase, patches = EXTRA_PATCHES) {
  const report = [];
  let backupsMade = 0;
  for (const p of patches) {
    if (!EXTRA_PATCH_IDS.has(p.id)) continue;
    const keys = Array.isArray(p.file) ? p.file : [p.file];
    const files = keys.flatMap((k) => resolveExtraPaths(aiBase, k));
    if (!files.length) {
      report.push({ patch_id: p.id, name: p.name, status: "missing_file", path: "", applied: 0, already: 0, missing: keys.length });
      continue;
    }
    let applied = 0;
    let already = 0;
    for (const fp of files) {
      const raw = fs.readFileSync(fp, "utf8");
      const crlf = raw.includes("\r\n");
      let next = asLf(raw);
      let changed = false;
      for (const r of p.replacements || []) {
        const needle = asLf(r.pattern);
        if (next.includes(needle)) {
          next = next.split(needle).join(asLf(r.replace));
          changed = true;
        }
      }
      if (changed) {
        const written = crlf ? next.replace(/\n/g, "\r\n") : next;
        const { madeBak } = atomicWriteWithBak(fp, written);
        if (madeBak) backupsMade += 1;
        applied += 1;
      } else if (isSettled(raw, p)) {
        already += 1;
      }
    }
    const status = applied > 0 ? "applied" : already > 0 ? "already" : "skipped";
    report.push({ patch_id: p.id, name: p.name, status, path: files[0], applied, already, missing: 0 });
  }
  return { report, backupsMade };
}

export function revertExtraPatches(aiBase) {
  const reverted = [];
  const errors = [];
  for (const key of ["sandbox-policy", "skill-badge"]) {
    for (const fp of resolveExtraPaths(aiBase, key)) {
      const bak = fp + ".dshpurge.bak";
      if (!fs.existsSync(bak)) continue;
      try {
        const cur = fs.readFileSync(fp);
        const orig = fs.readFileSync(bak);
        if (!cur.equals(orig)) {
          const mode = fs.statSync(fp).mode & 0o7777;
          const tmp = `${fp}.${process.pid}.${Date.now()}.mp-rev.tmp`;
          fs.writeFileSync(tmp, orig);
          try {
            fs.chmodSync(tmp, mode);
          } catch {
            /* ignore */
          }
          fs.renameSync(tmp, fp);
          reverted.push(fp);
        }
      } catch (e) {
        errors.push({ path: fp, error: String(e?.message || e) });
      }
    }
  }
  return { reverted, errors };
}
