/**
 * overlay — 补丁叠加层。
 *
 * 为什么需要它：vendor 的补丁定义写死了 rc.1 的文件与文本形态。rc.2 把同一份语义
 * 搬到了别的文件（types 声明、sandbox 包）或换了 YAML 标量写法，于是 patchStatus
 * 报 drift —— 但改动其实已经生效。叠加层把这种「等价改动」变成可验证的证据：
 *   - marker 存在 → 视为 applied（via: overlay）
 *   - 给了 find/replace → applyOverlay 真正改文本，幂等
 *
 * 它不替代 vendor 补丁，只补两类缺口：搬家与写法变化。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SPEC = path.join(ROOT, "core", "overlays.json");

export function readOverlays() {
  return JSON.parse(fs.readFileSync(SPEC, "utf8"));
}

function expand(p) {
  if (p.startsWith("~/")) return path.join(os.homedir(), p.slice(2));
  return p;
}

/** 在宿主里定位 @deepseek-ai/<pkg>/... 的真实路径（可能有多份副本）。 */
export function resolveFile(rel, aiBase) {
  const out = [];
  for (const base of [aiBase, path.join(aiBase, "dsh", "node_modules", "@deepseek-ai")]) {
    if (!base) continue;
    const p = rel.startsWith("@deepseek-ai/") ? path.join(base, rel.slice("@deepseek-ai/".length)) : path.join(base, rel);
    if (fs.existsSync(p)) out.push(p);
  }
  return [...new Set(out)];
}

export function overlayStatus({ aiBase } = {}) {
  const spec = readOverlays();
  const rows = [];
  for (const p of spec.patches) {
    const files = p.files.flatMap((f) => (f.startsWith("~") ? [expand(f)] : resolveFile(f, aiBase))).filter((f) => fs.existsSync(f));
    const hit = files.filter((f) => {
      const txt = fs.readFileSync(f, "utf8");
      if (p.forbid && txt.includes(p.forbid)) return false;
      return txt.includes(p.marker);
    });
    rows.push({
      id: p.id,
      name: p.name,
      applied: hit.length > 0,
      files: files.length,
      matched: hit.length,
      needsWrite: Boolean(p.find) && hit.length === 0,
      why: p.why
    });
  }
  return rows;
}

/** 幂等应用带 find/replace 的条目；返回实际改动的文件。 */
export function applyOverlay({ aiBase, confirm = false, log = () => {} } = {}) {
  const spec = readOverlays();
  const changed = [];
  const skipped = [];
  for (const p of spec.patches) {
    if (!p.find || !p.replace) continue;
    const files = p.files.flatMap((f) => (f.startsWith("~") ? [expand(f)] : resolveFile(f, aiBase))).filter((f) => fs.existsSync(f));
    for (const f of files) {
      const text = fs.readFileSync(f, "utf8");
      if (text.includes(p.marker)) {
        skipped.push({ id: p.id, file: f, reason: "already-marked" });
        continue;
      }
      if (!text.includes(p.find)) {
        skipped.push({ id: p.id, file: f, reason: "pattern-missing" });
        continue;
      }
      changed.push({ id: p.id, file: f });
      if (confirm) fs.writeFileSync(f, text.replace(p.find, p.replace));
      log("overlay " + p.id + " -> " + f + (confirm ? "" : " (dry-run)"));
    }
  }
  return { changed, skipped };
}
