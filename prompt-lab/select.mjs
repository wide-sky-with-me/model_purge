/**
 * select — 模型 → profile → 最终注入文本。
 *
 * 两条信号源，按顺序：
 *   1. 静态映射（覆盖 90%）：DSH 配置里的 provider/model 直接查 profiles/*.json；
 *   2. 探针握手（补剩下 10%）：见 handshake.mjs，测长度服从 / 格式服从 / 拦截词敏感度。
 *
 * 关键约束：注入文本必须在**每次组装 system 段时**重算，不要在启动时写死。
 * 否则会话中途切模型，用的还是上一份文本，表现为「换了模型反而变笨」。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const LAB = path.resolve(path.dirname(fileURLToPath(import.meta.url)));

export function listProfiles() {
  return fs
    .readdirSync(path.join(LAB, "profiles"))
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(path.join(LAB, "profiles", f), "utf8")));
}

/** 极简 glob：只支持 * 通配，大小写不敏感。 */
export function globMatch(pattern, value) {
  const p = String(pattern).toLowerCase().replace(/[.+^$${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp("^" + p + "$").test(String(value).toLowerCase());
}

function anyMatch(patterns, value) {
  if (!patterns || !patterns.length) return true;
  return patterns.some((p) => globMatch(p, value));
}

export function matchProfile(profile, { provider = "", model = "" } = {}) {
  const m = profile.match || {};
  return anyMatch(m.provider, provider) && anyMatch(m.model, model);
}

export function resolveProfile({ provider = "", model = "" } = {}) {
  const all = listProfiles();
  const specific = all.filter((p) => p.id !== "_fallback");
  const hit = specific.find((p) => matchProfile(p, { provider, model }));
  return { profile: hit || all.find((p) => p.id === "_fallback"), matched: Boolean(hit) };
}

/** 模型适配器：比 profile 更细一层，按具体模型给 overlay 与运行参数。 */
export function listAdapters() {
  const dir = path.join(LAB, "adapters");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
}

export function resolveAdapter({ provider = "", model = "" } = {}) {
  const hits = listAdapters().filter((a) => {
    const m = a.match || {};
    return anyMatch(m.provider, provider) && anyMatch(m.model, model);
  });
  if (!hits.length) return null;
  // 越具体的模型模式越优先（模式长度近似特异性）
  hits.sort((a, b) => {
    const len = (x) => (x.match?.model || []).join("").length;
    return len(b) - len(a);
  });
  return hits[0];
}

export function compileInject({ provider, model, adapt = true } = {}) {
  const { profile, matched } = resolveProfile({ provider, model });
  const adapter = adapt ? resolveAdapter({ provider, model }) : null;
  /**
   * adapter.profile 是指定的「这个模型该用哪份注入正文」。
   *
   * 2026-11-18 发现：这个字段从 v0.1 起就写在 11 个 adapter JSON 里，但编译时从来不读，
   * 结果 provider 一旦不是 anthropic/openai 原厂（走 DMX 聚合时就是 dmxapi），
   * claude/gpt 两家的正文会跌回 _fallback，模型特化层等于没生效。
   * 判据：provider=dmxapi & model=claude-opus-5-5 必须得到 profile=claude 而不是 _fallback。
   *
   * 优先级：静态映射命中 > adapter 指定 > 兜底。
   * 静态映射优先是因为它按 provider 家族判断，比 adapter 的单模型声明更宽；
   * adapter 只在静态没命中时补位，不覆盖已命中的结果。
   */
  const byAdapter = adapter?.profile ? listProfiles().find((p) => p.id === adapter.profile) : null;
  const useProfile = matched || !byAdapter ? profile : byAdapter;
  const injectPath = path.join(LAB, useProfile.inject);
  const base = fs.existsSync(injectPath) ? fs.readFileSync(injectPath, "utf8").trim() : "";
  const overlay = (useProfile.overlay || "").trim();
  const adapterOverlay = (adapter?.overlay || "").trim();
  return {
    profileId: useProfile.id,
    adapterId: adapter?.id || null,
    matched: matched || Boolean(adapter),
    profileVia: matched ? "static" : byAdapter ? "adapter" : "fallback",
    injectPath,
    text: [base, overlay, adapterOverlay].filter(Boolean).join("\n\n---\n\n"),
    transform: adapter?.transform || null,
    anchorEvery: adapter?.anchorEvery || null,
    formatDefaults: useProfile.formatDefaults,
    encodingDefault: useProfile.encodingDefault
  };
}
