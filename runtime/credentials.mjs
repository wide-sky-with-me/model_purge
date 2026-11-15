/**
 * credentials — 从本机已有凭据里解析 provider 与 key，不把密钥写进仓库。
 *
 * 来源顺序：环境变量 → $DSH_HOME/.credentials.yaml 的 refs 段。
 * 配置里只存 provider id + baseUrl + keyRef（变量名），运行时再解析。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const PROVIDERS = [
  { id: "deepseek", baseUrl: "https://api.deepseek.com/v1", keyRef: "DEEPSEEK_API_KEY" },
  { id: "dmx", baseUrl: "https://www.dmxapi.cn/v1", keyRef: "DMXAPI_API_KEY" },
  { id: "openai", baseUrl: "https://api.openai.com/v1", keyRef: "OPENAI_API_KEY" }
];

function credsPath() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
  return path.join(home, ".credentials.yaml");
}

/** 从 .credentials.yaml 的 refs 段取出 KEY: value（该文件是平铺的 key: value）。 */
export function readCredRefs() {
  try {
    const text = fs.readFileSync(credsPath(), "utf8");
    const seg = text.split(/^refs:/m)[1]?.split(/^records:/m)[0] || "";
    const out = {};
    for (const line of seg.split("\n")) {
      const m = line.match(/^\s+([A-Z0-9_]+):\s*(\S+)\s*$/);
      if (m) out[m[1]] = m[2];
    }
    return out;
  } catch {
    return {};
  }
}

/** 解析某个 provider 的 key：环境变量优先，其次凭据文件。 */
export function resolveKey(keyRef) {
  const env = process.env[keyRef];
  if (env) return env;
  const refs = readCredRefs();
  return refs[keyRef] || null;
}

/** 探测一个 provider 是否可用（GET /models）。 */
export async function probeProvider(p, timeoutMs = 15000) {
  const key = resolveKey(p.keyRef);
  if (!key) return { ...p, ok: false, reason: "no-key" };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(p.baseUrl.replace(/\/$/, "") + "/models", {
      headers: { authorization: "Bearer " + key },
      signal: ctrl.signal
    });
    if (!res.ok) return { ...p, ok: false, reason: "http " + res.status };
    const j = await res.json();
    const models = (j.data || []).map((m) => m.id);
    return { ...p, ok: true, models: models.slice(0, 8), count: models.length };
  } catch (e) {
    return { ...p, ok: false, reason: String(e.message || e) };
  } finally {
    clearTimeout(timer);
  }
}

export async function detectProviders() {
  const out = [];
  for (const p of PROVIDERS) out.push(await probeProvider(p));
  return out;
}
