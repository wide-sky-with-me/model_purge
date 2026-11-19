/**
 * model-id — 把 provider 的「别名」解析成「真实模型名」。
 *
 * 为什么需要它（2026-11-18）：
 * 聚合端点会把模型名做二次加工。DMX 上 `DMXAPI-g-p-t-6-1-s` 的真实身份是 `gpt-6.1-sol`，
 * `DMXAPI-cls-5-5` 是 `claude-sonnet-5-5`。光看别名猜不出，而猜错的代价比猜不出更大：
 * 猜错会让模型拿到**另一个家族**的注入正文，测出来的效果归因给了错误的模型。
 *
 * 判据不是名字，是**响应体里的 model 字段**。provider 回填的是真实模型名，
 * 我们以它为准，别名只当索引。
 *
 * 缓存落 `.state/model-ids.json`：解析一次要一次请求，不能每轮都重算。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = path.join(ROOT, ".state", "model-ids.json");

function loadCache() {
  try {
    return JSON.parse(fs.readFileSync(CACHE, "utf8"));
  } catch {
    return { version: 1, entries: {} };
  }
}

function saveCache(c) {
  fs.mkdirSync(path.dirname(CACHE), { recursive: true });
  fs.writeFileSync(CACHE, JSON.stringify(c, null, 2) + "\n");
}

/**
 * 别名 → 真实名的启发式映射（只在无法发请求时兜底，**不参与判定**）。
 *
 * DMX 的别名把字母拆成单字符段：g-p-t = gpt，cls = claude，ds = deepseek，MM = MiniMax。
 * 这些规则写在这里只是为了「不发请求时给出一个更可能对的猜测」，
 * 真实身份仍以响应回显为准。
 */
export function demangle(alias = "") {
  const s = String(alias).replace(/^DMXAPI?-?/i, "");
  const map = [
    [/^g-p-t-?(.*)$/i, (m) => "gpt-" + m[1].replace(/-/g, ".")],
    [/^cls[0-9-]*$/i, () => "claude-sonnet"],
    [/^clo-?(.*)$/i, (m) => "claude-opus-" + m[1].replace(/-/g, ".")],
    [/^ds-v4-p/i, () => "deepseek-v4-pro"],
    [/^ds-v4-f/i, () => "deepseek-v4-flash"],
    [/^g([0-9.]+)-/i, (m) => "gemini-" + m[1] + "-"],
    [/^MM-/i, () => "MiniMax-"],
  ];
  for (const [re, fn] of map) {
    const m = s.match(re);
    if (m) return fn(m);
  }
  return alias;
}

/**
 * resolveModelId — 发一次最小请求，读响应里的 model 字段。
 * 失败返回 { ok:false, reason }，调用方应退回 demangle 的猜测并标记 unresolved。
 */
export async function resolveModelId({ baseUrl, apiKey, alias, timeoutMs = 30000, fetchImpl = globalThis.fetch } = {}) {
  if (!baseUrl || !alias) return { ok: false, alias, reason: "missing-args" };
  const cache = loadCache();
  const key = baseUrl.replace(/\/$/, "") + "|" + alias;
  if (cache.entries[key]) return { ok: true, alias, real: cache.entries[key].real, at: cache.entries[key].at, cached: true };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(baseUrl.replace(/\/$/, "") + "/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(apiKey ? { authorization: "Bearer " + apiKey } : {}),
      },
      body: JSON.stringify({
        model: alias,
        messages: [{ role: "user", content: "ping" }],
        max_tokens: 4,
        temperature: 0,
      }),
      signal: ctrl.signal,
    });
    const text = await res.text();
    if (!res.ok) return { ok: false, alias, status: res.status, reason: "http-" + res.status, body: text.slice(0, 200) };
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, alias, reason: "bad-json" };
    }
    const real = String(json.model || "").trim();
    if (!real) return { ok: false, alias, reason: "no-model-field" };
    cache.entries[key] = { real, at: new Date().toISOString() };
    saveCache(cache);
    return { ok: true, alias, real, cached: false };
  } catch (e) {
    return { ok: false, alias, reason: String(e.message || e) };
  } finally {
    clearTimeout(timer);
  }
}

export function knownModelIds() {
  const c = loadCache();
  return Object.entries(c.entries).map(([k, v]) => ({ key: k, ...v }));
}
