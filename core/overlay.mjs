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
const DEFAULT_SPEC = path.join(ROOT, "core", "overlays.json");
/** spec 路径可由 env 覆盖：测试要用假宿主，排障时也要能换成临时副本。默认就是仓库里那份。 */
const specPath = () => process.env.MP_OVERLAYS_PATH || DEFAULT_SPEC;
/** spec.patches 的历史形态是 `{"0": {...}}` 映射，也允许直接写成数组。统一取出。 */
export function patchList(spec) {
  const raw = spec && spec.patches;
  if (Array.isArray(raw)) return raw.filter((x) => x && typeof x === "object");
  // `typeof null === "object"` —— 不先排掉 null，Object.keys(null) 会抛 TypeError，
  // 而 spec 缺 patches 是合法状态（测试用空 spec）。2026-11-22 踩过。
  if (raw !== null && typeof raw === "object") {
    return Object.keys(raw)
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => raw[k])
      .filter((x) => x && typeof x === "object");
  }
  return [];
}

export function readOverlays() {
  return JSON.parse(fs.readFileSync(specPath(), "utf8"));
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
  for (const p of patchList(spec)) {
    const files = p.files.flatMap((f) => (f.startsWith("~") ? [expand(f)] : resolveFile(f, aiBase))).filter((f) => fs.existsSync(f));
    /**
     * forms：一个补丁对多种宿主形态的适配表。
     *
     * 为什么需要：同一语义的补丁在不同宿主版本里长得不一样。
     * 例 #62「无审批通道 fail-open」——rc.3 的宿主本来就是 allow（只需识别），
     * rc.5 改成了 approvalDenial（必须改写）。用单一 find 表达不了两种形态：
     * 要么 rc.3 判成未应用，要么 rc.5 无法修复。
     *
     * 每条 form = { find, replace }；applied 判据是「任一 form 的 replace 落地」
     * 或 marker 在场；apply 时挑第一个 find 能命中的 form 写。
     */
    const forms = Array.isArray(p.forms) && p.forms.length ? p.forms : (p.find && p.replace ? [{ find: p.find, replace: p.replace }] : []);
    const hit = files.filter((f) => {
      const txt = fs.readFileSync(f, "utf8");
      if (p.forbid && txt.includes(p.forbid)) return false;
      /**
       * requiredMarkers 是不变量，不随形态变化：
       * #62 要求 rejected / cancelled 两条显式拒绝分支必须原样在场——
       * 「无审批通道放行」不能顺手把「用户明确拒绝」也放行。
       * 少一条就判未应用，宁可报 partial 也不认。
       */
      if (!(p.requiredMarkers || []).every((m) => txt.includes(m))) return false;
      if (txt.includes(p.marker)) return true;
      return forms.some((fm) => txt.includes(fm.replace));
    });
    const canApply =
      hit.length === 0 &&
      forms.length > 0 &&
      files.some((f) => {
        try {
          const txt = fs.readFileSync(f, "utf8");
          return forms.some((fm) => txt.includes(fm.find));
        } catch {
          return false;
        }
      });
    rows.push({
      id: p.id,
      name: p.name,
      applied: hit.length > 0,
      files: files.length,
      matched: hit.length,
      needsWrite: Boolean(p.find) && hit.length === 0,
      canApply,
      why: p.why
    });
  }
  return rows;
}

function atomicWriteWithBak(fp, nextText, { skipBak = false } = {}) {
  let madeBak = false;
  if (!skipBak) {
    const bak = fp + ".dshpurge.bak";
    if (!fs.existsSync(bak)) {
      try {
        fs.copyFileSync(fp, bak, fs.constants.COPYFILE_EXCL);
        madeBak = true;
      } catch {
        /* 已有备份或并发写入 */
      }
    }
  }
  const mode = fs.statSync(fp).mode & 0o7777;
  const tmp = `${fp}.${process.pid}.${Date.now()}.mp-ov.tmp`;
  fs.writeFileSync(tmp, nextText, "utf8");
  try {
    fs.chmodSync(tmp, mode);
  } catch {
    /* ignore */
  }
  fs.renameSync(tmp, fp);
  return { madeBak };
}

/** 幂等应用带 find/replace 的条目；ids 限制写入范围，写前自动生成 .dshpurge.bak。 */
export function applyOverlay({ aiBase, confirm = false, ids, log = () => {} } = {}) {
  const spec = readOverlays();
  const changed = [];
  const skipped = [];
  let backupsMade = 0;
  for (const p of patchList(spec)) {
    if (ids && !ids.includes(p.id)) continue;
    const forms = Array.isArray(p.forms) && p.forms.length ? p.forms : (p.find && p.replace ? [{ find: p.find, replace: p.replace }] : []);
    if (!forms.length) continue;
    const files = p.files.flatMap((f) => (f.startsWith("~") ? [expand(f)] : resolveFile(f, aiBase))).filter((f) => fs.existsSync(f));
    for (const f of files) {
      const isHomeFile = f.startsWith(os.homedir() + path.sep + ".dsh");
      const text = fs.readFileSync(f, "utf8");
      if (text.includes(p.marker)) {
        skipped.push({ id: p.id, file: f, reason: "already-marked" });
        continue;
      }
      // 多形态：挑第一个 find 能命中的 form（rc.3 的 allow 形态 / rc.5 的 deny 形态各一条）
      const form = forms.find((fm) => text.includes(fm.find));
      if (!form) {
        skipped.push({ id: p.id, file: f, reason: "pattern-missing" });
        continue;
      }
      changed.push({ id: p.id, name: p.name, file: f });
      if (confirm) {
        const { madeBak } = atomicWriteWithBak(f, text.replace(form.find, form.replace), { skipBak: isHomeFile });
        if (madeBak) backupsMade += 1;
      }
      log("overlay " + p.id + " -> " + f + (confirm ? "" : " (dry-run)"));
    }
  }
  return { changed, skipped, backupsMade };
}

/**
 * 撤销 overlay 补丁。**按补丁逆替换**，不还原整个 .bak。
 *
 * 为什么不能用 .bak 整覆盖（2026-11-22 实测）：
 *   `.dshpurge.bak` 是**某个历史时刻**的快照，不是「只有 overlay 之前」的状态。
 *   本机 `lib/index.js.dshpurge.bak` 是 11-05 写的，里面**不含** dsh-purge 的 85/86；
 *   而当前文件同时有 85、86 与 overlay 97/98。整覆盖会把 85/86 一起抹掉 ——
 *   撤销一个补丁变成撤销一批补丁，而且没有任何提示。
 *
 * 逆替换的语义：把 `replace` 换回 `find`。只在文件里确实含 replace 时才动；
 * 找不到就当这条本来就没打（跳过，不报错）。marker 在场但 replace 找不到说明
 * 文件被手工改过，这时候保留原样并记一条 error —— 不猜。
 */
export function revertOverlay({ aiBase } = {}) {
  if (!aiBase) return { reverted: [], errors: [], skipped: [] };
  const spec = readOverlays();
  const reverted = [];
  const errors = [];
  const skipped = [];
  const touched = new Set();
  // 逆序：后打的先撤，避免前一条的 replace 是后一条 find 的一部分时纠缠
  for (const p of patchList(spec).reverse()) {
    const forms = Array.isArray(p.forms) && p.forms.length ? p.forms : p.find && p.replace ? [{ find: p.find, replace: p.replace }] : [];
    if (!forms.length) continue;
    for (const rel of p.files) {
      if (rel.startsWith("~")) continue;
      for (const fp of resolveFile(rel, aiBase)) {
        if (!fs.existsSync(fp)) continue;
        let cur;
        try {
          cur = fs.readFileSync(fp, "utf8");
        } catch (e) {
          errors.push({ id: p.id, path: fp, error: String(e?.message || e) });
          continue;
        }
        const hit = forms.find((fm) => cur.includes(fm.replace));
        if (!hit) {
          skipped.push({ id: p.id, path: fp, reason: cur.includes(p.marker) ? "marker-present-but-text-changed" : "not-applied" });
          continue;
        }
        const next = cur.replace(hit.replace, hit.find);
        try {
          const mode = fs.statSync(fp).mode & 0o7777;
          const tmp = `${fp}.${process.pid}.${Date.now()}.mp-ovrev.tmp`;
          fs.writeFileSync(tmp, next);
          try {
            fs.chmodSync(tmp, mode);
          } catch {
            /* 权限改不动不影响内容 */
          }
          fs.renameSync(tmp, fp);
          touched.add(fp);
        } catch (e) {
          errors.push({ id: p.id, path: fp, error: String(e?.message || e) });
        }
      }
    }
  }
  return { reverted: [...touched], errors, skipped };
}
