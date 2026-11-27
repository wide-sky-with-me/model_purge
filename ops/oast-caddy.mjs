/**
 * oast-caddy —— 把 OAST 反代块做成幂等钩子（I-6）。
 *
 * 背景：块是手工追加到考试网关的 release 产物（Caddyfile.http-trial）里的，
 * 那个 release 重新部署一次就没了，只能靠人记得再补一遍。
 *
 * 做法：块用起止标记包起来，命令负责「有则更新、无则追加、一致则不动」。
 * 落盘必须**原地写**（truncate + write），不能 rename —— Caddy 跑在容器里、
 * 文件是 bind mount，rename 会换 inode，容器还看着旧文件（2026-11-22 踩过）。
 */
import fs from "node:fs";

export const MARK_BEGIN = "# >>> mp-oast block (managed by model-purge; do not hand-edit) >>>";
export const MARK_END = "# <<< mp-oast block <<<";

/** 从 OAST server URL 推 caddy 站点块：http://oast.example.com:8080 → 反代到 127.0.0.1:8080。 */
export function buildBlock({ server = "", upstream = "" } = {}) {
  let url;
  try {
    url = new URL(String(server));
  } catch {
    return { ok: false, reason: "bad-server" };
  }
  const host = url.hostname;
  if (!host) return { ok: false, reason: "bad-host" };
  const port = url.port || "8080";
  // upstream 是 Caddy 看到的地址：容器里通常要写 docker host 的 IP，默认 127.0.0.1
  const target = upstream || "127.0.0.1:" + port;
  const body = [
    MARK_BEGIN,
    "# 由 `mp intel oast caddy --apply` 维护；重部署后重跑一次即可恢复。",
    "http://" + host + ", http://*." + host + " {",
    "\treverse_proxy " + target,
    "}",
    MARK_END
  ].join("\n");
  return { ok: true, block: body, host, port, target };
}

function sliceBetween(text) {
  const a = text.indexOf(MARK_BEGIN);
  const b = text.indexOf(MARK_END);
  if (a < 0 || b < 0 || b < a) return null;
  return { start: a, end: b + MARK_END.length, current: text.slice(a, b + MARK_END.length) };
}

/**
 * 确保块存在。
 *
 * 返回 status：created（追加）/ updated（块内容变了）/ identical（一字不差）/ dry-run 时为 planned。
 */
export function ensureBlock({ file, block, dryRun = false } = {}) {
  if (!file || !block) return { ok: false, reason: "missing-args" };
  if (!fs.existsSync(file)) return { ok: false, reason: "file-not-found", file };
  const before = fs.readFileSync(file, "utf8");
  const found = sliceBetween(before);
  let after;
  let status;
  if (found) {
    if (found.current.trim() === block.trim()) {
      return { ok: true, status: "identical", file, bytes: before.length };
    }
    after = before.slice(0, found.start) + block + before.slice(found.end);
    status = "updated";
  } else {
    const sep = before.endsWith("\n") ? "\n" : "\n\n";
    after = before + sep + block + "\n";
    status = "created";
  }
  if (dryRun) return { ok: true, status: "planned:" + status, file, beforeBytes: before.length, afterBytes: after.length };
  // 原地写：保持 inode，bind mount 的容器才看得见新内容
  fs.writeFileSync(file, after);
  return { ok: true, status, file, beforeBytes: before.length, afterBytes: after.length };
}

/** 只检查，不改。 */
export function checkBlock({ file, block } = {}) {
  if (!file) return { ok: false, reason: "missing-file" };
  if (!fs.existsSync(file)) return { ok: false, reason: "file-not-found", file };
  const text = fs.readFileSync(file, "utf8");
  const found = sliceBetween(text);
  if (!found) return { ok: true, present: false, file };
  const same = block ? found.current.trim() === String(block).trim() : true;
  return { ok: true, present: true, identical: same, file, bytes: found.current.length };
}

/** 改完之后要做什么：容器里的 Caddy 不会自动重载。 */
export function reloadHint({ container = "caddy", config = "" } = {}) {
  return [
    "docker restart " + container + "        # bind mount 文件已原地更新，重启即生效",
    config ? "caddy reload --config " + config : "（容器外跑：caddy reload --config <Caddyfile>）"
  ];
}
