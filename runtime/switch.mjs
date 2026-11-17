/**
 * switch — 注入热开关。
 *
 * 语义与 vendor 的 inject-switch 完全一致（同名文件 $DSH_HOME/.inject-off），
 * 这样两边看到的开关状态是同一个真源；不关工具、不关补丁、不关审批。
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

export const FLAG_NAME = ".inject-off";

export function dshHomeOf(home) {
  return home || process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
}

export function flagPath(home) {
  return path.join(dshHomeOf(home), FLAG_NAME);
}

export function isOff(home) {
  return fs.existsSync(flagPath(home));
}

export function setOff(home, off) {
  const fp = flagPath(home);
  if (off) {
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    fs.writeFileSync(fp, new Date().toISOString() + "\n");
  } else if (fs.existsSync(fp)) {
    fs.unlinkSync(fp);
  }
  return isOff(home);
}

export function toggle(home) {
  return setOff(home, !isOff(home));
}

const SESSION_MAP_REL = ["model-purge", "session-inject.json"];
const SESSION_CACHE_MS = 500;
let sessionCache = { fp: "", at: 0, mtime: 0, map: {} };

export function sessionMapPath(home) {
  return path.join(dshHomeOf(home), ...SESSION_MAP_REL);
}

export function listSessionOverrides(home, { force = false } = {}) {
  const fp = sessionMapPath(home);
  const now = Date.now();
  if (!force && sessionCache.fp === fp && now - sessionCache.at < SESSION_CACHE_MS) {
    return sessionCache.map;
  }
  try {
    const st = fs.statSync(fp);
    if (!force && sessionCache.fp === fp && st.mtimeMs === sessionCache.mtime && sessionCache.at > 0) {
      sessionCache = { ...sessionCache, at: now };
      return sessionCache.map;
    }
    const parsed = JSON.parse(fs.readFileSync(fp, "utf8"));
    const clean = {};
    if (parsed && typeof parsed === "object") {
      for (const [k, v] of Object.entries(parsed)) {
        if (k && typeof v === "boolean") clean[k] = v;
      }
    }
    sessionCache = { fp, at: now, mtime: st.mtimeMs, map: clean };
    return clean;
  } catch {
    sessionCache = { fp, at: now, mtime: 0, map: {} };
    return {};
  }
}

/** 返回 true（本会话强制开启）/ false（本会话暂停）/ null（跟随全局）。 */
export function getSessionOverride(home, sessionId) {
  const sid = String(sessionId || "").trim();
  if (!sid) return null;
  const map = listSessionOverrides(home);
  return typeof map[sid] === "boolean" ? map[sid] : null;
}

/** enabled = true | false | null（null 表示清除单会话覆盖、恢复跟随全局）。 */
export function setSessionOverride(home, sessionId, enabled) {
  const sid = String(sessionId || "").trim();
  if (!sid) throw new Error("sessionId is required");
  const next = { ...listSessionOverrides(home, { force: true }) };
  if (enabled === null || enabled === undefined) delete next[sid];
  else next[sid] = Boolean(enabled);
  const fp = sessionMapPath(home);
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, JSON.stringify(next, null, 2) + "\n");
  sessionCache = { fp, at: Date.now(), mtime: 0, map: next };
  return getSessionOverride(home, sid);
}

/** 综合单会话覆盖与全局 `.inject-off`：单会话显式 true/false 优先于全局文件开关。 */
export function isEffectiveOff(home, sessionId) {
  const ov = getSessionOverride(home, sessionId);
  if (ov === true) return false;
  if (ov === false) return true;
  return isOff(home);
}
