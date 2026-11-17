/**
 * live-config — 让插件开关在会话内可改：覆盖层现读，改完不必重启宿主。
 *
 * 语义：返回一个 Proxy，每次属性访问按 1 秒 TTL 读一次 `.state/limits.json`，
 * 合并顺序 = 默认值 ← cordis 配置 ← 覆盖层，再交给调用方给的 normalize() 校验。
 * 与 ops/scope.mjs 一样是「策略在文件里、判定现读」；区别是这里连默认值也现算。
 */
import { readOverlay, mergeLimits } from "../ops/limits.mjs";

/** 计算一次生效配置（快照），供打印/断言用。 */
export function effectiveConfig(base = {}, normalize = (x) => x) {
  try {
    return normalize(mergeLimits(base, base, readOverlay()));
  } catch {
    return base;
  }
}

/** 活配置：所有 config.X 读取都走覆盖层。写入口只有 ops/limits.mjs 的 writeOverlay。 */
export function liveConfig(base = {}, normalize = (x) => x, { ttlMs = 1000 } = {}) {
  let at = 0;
  let merged = base;
  const compute = () => {
    const now = Date.now();
    if (now - at < ttlMs) return merged;
    merged = effectiveConfig(base, normalize);
    at = now;
    return merged;
  };
  return new Proxy(base, {
    get(target, key) {
      if (typeof key === "symbol" || key === "then") return Reflect.get(target, key);
      const m = compute();
      return key in m ? m[key] : Reflect.get(target, key);
    },
    has(target, key) {
      return key in compute() || Reflect.has(target, key);
    },
    ownKeys(target) {
      return [...new Set([...Reflect.ownKeys(compute()), ...Reflect.ownKeys(target)])];
    },
    getOwnPropertyDescriptor(target, key) {
      const m = compute();
      if (key in m) return { value: m[key], enumerable: true, configurable: true, writable: false };
      return Reflect.getOwnPropertyDescriptor(target, key);
    },
    set() {
      return false;
    }
  });
}
