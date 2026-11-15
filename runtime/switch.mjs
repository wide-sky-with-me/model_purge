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
