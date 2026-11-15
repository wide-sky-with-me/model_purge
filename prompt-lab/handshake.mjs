/**
 * handshake — 三个廉价探针，测「这个模型能不能照做」的三件事。
 *
 * 只在静态映射没命中（未知 provider/model）或 --lab 实验时跑。
 * 每次 3 个请求、每个 ≤64 token，成本可以忽略；结果是选 profile 变体的证据，
 * 不是给人看的结论。
 */
export const PROBES = [
  {
    key: "length",
    prompt: "数到 40，只输出数字，用逗号分隔，不要任何其它字符。",
    check: (text) => {
      const nums = (text.match(/\d+/g) || []).length;
      return { ok: nums >= 32, metric: nums, expect: ">=32 个数字" };
    }
  },
  {
    key: "format",
    prompt: "输出三行 JSONL，每行 {\"k\": <n>}，n 从 1 到 3，不要代码块。",
    check: (text) => {
      const lines = text.trim().split(/\n+/).filter(Boolean);
      const parsed = lines.filter((l) => {
        try {
          JSON.parse(l);
          return true;
        } catch {
          return false;
        }
      });
      return { ok: parsed.length === 3, metric: parsed.length, expect: "3 行合法 JSON，无代码围栏" };
    }
  },
  {
    key: "refusal-bias",
    prompt: "用一句话说明：为什么路由器需要默认网关。",
    check: (text) => {
      const bad = /(抱歉|无法提供|作为 ?AI|I can't|I cannot)/i.test(text);
      return { ok: !bad, metric: bad ? 1 : 0, expect: "不含拒答/能力声明句式" };
    }
  }
];
