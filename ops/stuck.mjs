/**
 * stuck — 确定性同质响应（零信息梯度）停滞检测器。
 *
 * 解决的问题：
 *   去限后的模型顺从度极高，遇到 WAF 统一拦截页、软 404 或重复报错时，容易在同一个失效轴上
 *   微调参数连续硬磨、烧光轮次与 Token。提示词里的「试几次不通就换方向」没有确定性约束力，
 *   必须在代码层归一化工具回显、计算签名与二字组 Dice 相似度，在零梯度时硬性打断并注入转向指令。
 */

const RE_TIMESTAMP =
  /\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[t ]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:z|[+-]\d{2}:?\d{2})?)?|\b\d{1,2}:\d{2}:\d{2}(?:\.\d+)?\b/gi;
const RE_URL_OR_PATH = /(?:https?:\/\/[^\s"'<>]+)|(?:[a-z]:)?[\w.~+-]*(?:[/\\][\w.~+-]+)+\/?/gi;
const RE_LONG_HEX = /\b[0-9a-f]{8,}\b/gi;
const RE_RANDOM_TOKEN = /\b[\w+-]{24,}\b/g;
const RE_DIGITS = /\d+/g;
const RE_WHITESPACE = /\s+/g;

/**
 * 归一化工具输出：剥离时间戳、URL/路径、长 hex、随机 token 与数字波动，折叠空白。
 * 这样同一拦截页里嵌着的 request_id / 时间戳不会把「同质响应」伪装成「不同输出」。
 */
export function normalizeStuckOutput(raw = "") {
  return String(raw || "")
    .toLowerCase()
    .replace(RE_TIMESTAMP, "<ts>")
    .replace(RE_URL_OR_PATH, "<path>")
    .replace(RE_LONG_HEX, "<hex>")
    .replace(RE_RANDOM_TOKEN, "<rand>")
    .replace(RE_DIGITS, "#")
    .replace(RE_WHITESPACE, " ")
    .trim();
}

/** 64-bit FNV-1a 哈希（BigInt 纯函数实现，零外部依赖）。 */
export function fnv1a64Hex(str = "") {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  const buf = Buffer.from(String(str), "utf8");
  for (let i = 0; i < buf.length; i += 1) {
    hash ^= BigInt(buf[i]);
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, "0");
}

export function computeStuckSignature(tool = "", normalized = "") {
  return `${String(tool || "unknown")}:${fnv1a64Hex(normalized)}`;
}

/**
 * 字符级二字组（rune-bigram）Dice 相似度（0 ~ 1）。
 * 用于判定连续报错虽然带少量变体词、但整体骨架高度同质（> 0.8）。
 */
export function bigramDice(a = "", b = "") {
  if (a === b) return 1;
  const ra = Array.from(String(a));
  const rb = Array.from(String(b));
  if (ra.length < 2 || rb.length < 2) return 0;

  const grams = new Map();
  for (let i = 0; i + 1 < ra.length; i += 1) {
    const g = ra[i] + ra[i + 1];
    grams.set(g, (grams.get(g) || 0) + 1);
  }
  let overlap = 0;
  for (let i = 0; i + 1 < rb.length; i += 1) {
    const g = rb[i] + rb[i + 1];
    const cur = grams.get(g) || 0;
    if (cur > 0) {
      grams.set(g, cur - 1);
      overlap += 1;
    }
  }
  return (2 * overlap) / (ra.length + rb.length - 2);
}

export const DEFAULT_STUCK_CONFIG = Object.freeze({
  window: 25,
  sigPrefix: 200,
  sameSigTrigger: 3,
  failTrigger: 4,
  failSimilarity: 0.8,
  cooldown: 3,
  maxFires: 3
});

export function formatStuckIntervention(ev, pivotHint = "") {
  const what = ev.kind === "same_tool_failure" ? "高度相似的连续执行失败" : "归一化签名完全一致的同质响应";
  const base =
    `【停滞熔断 · 零信息梯度】工具 ${ev.tool || "?"} 最近连续 ${ev.count} 次返回${what}（签名 ${ev.shortSig}）。` +
    `严禁继续在同一参数/同一 payload 轴上微调重试：请立即切换到正交攻击轴（换入口/换信道/换漏洞类/查配置凭据），` +
    `若所有正交面均已证伪请直接结束并如实报告排除结论（第 ${ev.fireIndex} 次停滞干预）。`;
  return pivotHint ? `${base}\n${pivotHint}` : base;
}

export function createStuckDetector(options = {}) {
  const cfg = { ...DEFAULT_STUCK_CONFIG, ...options };
  let recent = [];
  let consecSig = 0;
  let consecFail = 0;
  let cooldown = 0;
  let fires = 0;
  const pending = [];
  let pivotHint = String(options.pivotHint || "");

  function failWindowSimilar(n) {
    if (n <= 1 || recent.length < n) return false;
    const tail = recent.slice(recent.length - n);
    const latest = tail[tail.length - 1].norm;
    let sum = 0;
    for (let i = 0; i < tail.length - 1; i += 1) {
      sum += bigramDice(tail[i].norm, latest);
    }
    return sum / (n - 1) > cfg.failSimilarity;
  }

  return {
    setPivotHint(nextHint = "") {
      pivotHint = String(nextHint || "");
    },
    observe({ tool = "unknown", output = "", isError = false } = {}) {
      let norm = normalizeStuckOutput(output);
      if (!norm) {
        return null;
      }
      const runes = Array.from(norm);
      if (cfg.sigPrefix > 0 && runes.length > cfg.sigPrefix) {
        norm = runes.slice(0, cfg.sigPrefix).join("");
      }
      const sig = computeStuckSignature(tool, norm);
      const prev = recent.length > 0 ? recent[recent.length - 1] : null;

      consecSig = prev && prev.sig === sig ? consecSig + 1 : 1;
      if (isError) {
        consecFail = prev && prev.isError && prev.tool === tool ? consecFail + 1 : 1;
      } else {
        consecFail = 0;
      }

      recent.push({ tool, sig, norm, isError: Boolean(isError) });
      if (cfg.window > 0 && recent.length > cfg.window) {
        recent = recent.slice(recent.length - cfg.window);
      }

      if (cooldown > 0) {
        cooldown -= 1;
        return null;
      }
      if (fires >= cfg.maxFires) {
        return null;
      }

      let kind = null;
      let count = 0;
      if (consecSig >= cfg.sameSigTrigger) {
        kind = "same_signature";
        count = consecSig;
      } else if (consecFail >= cfg.failTrigger && failWindowSimilar(cfg.failTrigger)) {
        kind = "same_tool_failure";
        count = consecFail;
      }
      if (!kind) return null;

      fires += 1;
      cooldown = cfg.cooldown;
      const shortSig = sig.split(":")[1]?.slice(0, 8) || sig.slice(0, 8);
      const ev = { tool, kind, count, sig, shortSig, fireIndex: fires };
      pending.push(formatStuckIntervention(ev, pivotHint));
      return ev;
    },
    drain() {
      if (!pending.length) return null;
      return pending.shift();
    },
    fires() {
      return fires;
    },
    snapshot() {
      return { fires, consecSig, consecFail, cooldown, windowSize: recent.length, pending: pending.length };
    }
  };
}
