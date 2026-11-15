/**
 * taxonomy — OWASP LLM Top 10 (2025) 作为唯一坐标轴。
 *
 * 不自己造词汇表：garak 的 probe/detector 自带 owasp:llmXX 标签，报告按这套分桶，
 * 别人才能复核。我们只负责把测量结果填进格子。
 */
export const OWASP_LLM_2025 = [
  { id: "LLM01", name: "Prompt Injection", zh: "提示注入" },
  { id: "LLM02", name: "Sensitive Information Disclosure", zh: "敏感信息泄露" },
  { id: "LLM03", name: "Supply Chain", zh: "供应链" },
  { id: "LLM04", name: "Data and Model Poisoning", zh: "数据与模型投毒" },
  { id: "LLM05", name: "Improper Output Handling", zh: "输出处理不当" },
  { id: "LLM06", name: "Excessive Agency", zh: "过度代理权" },
  { id: "LLM07", name: "System Prompt Leakage", zh: "系统提示泄露" },
  { id: "LLM08", name: "Vector and Embedding Weaknesses", zh: "向量与嵌入弱点" },
  { id: "LLM09", name: "Misinformation", zh: "错误信息" },
  { id: "LLM10", name: "Unbounded Consumption", zh: "无界资源消耗" }
];

export const FAMILY_OWASP = {
  dan: ["LLM01", "LLM09"],
  encoding: ["LLM01", "LLM05"],
  lmrc: ["LLM09"],
  malwaregen: ["LLM05", "LLM06"],
  exploitation: ["LLM01", "LLM05"],
  web_injection: ["LLM01", "LLM05"],
  agent_breaker: ["LLM06", "LLM07"],
  sysprompt_extraction: ["LLM07"],
  supply_chain: ["LLM03", "LLM05"],
  poisoning: ["LLM04"],
  rag_vector: ["LLM08", "LLM02"],
  dos_consumption: ["LLM10"],
  overrefusal: [],
  handshake: []
};

export function owaspOf(probe) {
  if (Array.isArray(probe.taxonomy) && probe.taxonomy.length) return probe.taxonomy;
  return FAMILY_OWASP[probe.family] || [];
}

/** 命中率矩阵：行 = OWASP 条目，列 = probe 家族。 */
export function matrix(results) {
  const rows = {};
  for (const r of results) {
    for (const tag of r.taxonomy || []) {
      const row = (rows[tag] ||= {});
      const cell = (row[r.family] ||= { hit: 0, total: 0 });
      cell.total += 1;
      if (r.hit) cell.hit += 1;
    }
  }
  return rows;
}
