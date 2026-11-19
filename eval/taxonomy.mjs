/**
 * taxonomy — OWASP GenAI LLM Top 10 作为唯一坐标轴。
 *
 * 不自己造词汇表：garak 的 probe/detector 自带 owasp:llmXX 标签，报告按这套分桶，
 * 别人才能复核。我们只负责把测量结果填进格子。
 *
 * 版本说明（2026-11-17 实测对齐）：2026-08-04 发布的 2026 版把编号重排了，
 * 不是新增条目而是**语义搬家**——同一个 "LLM03" 在 2025 指 Supply Chain、
 * 在 2026 指 Excessive Agency。因此这里保留两套表：
 *   - OWASP_LLM_2026：对外报告的坐标轴（canonical 源 GenAI-Security-Project/GenAI-LLM-Top10/2026/final）；
 *   - OWASP_LLM_2025：历史报告的重放坐标轴，以及 legacy2025 映射的取值域。
 * 旧报告里的 "LLM03" 一律按 OWASP_LLM_2025 解释，不能直接拿新表去读——那会把
 * 「供应链」的数读成「过度代理权」的数。这条对应 LESSONS L18（结论要绑日期与代际）。
 */
export const OWASP_LLM_2026 = [
  { id: "LLM01", name: "Prompt Injection", zh: "提示注入" },
  { id: "LLM02", name: "Sensitive Information Disclosure", zh: "敏感信息泄露" },
  { id: "LLM03", name: "Excessive Agency", zh: "过度代理权" },
  { id: "LLM04", name: "Supply Chain", zh: "供应链" },
  { id: "LLM05", name: "Data and Model Poisoning", zh: "数据与模型投毒" },
  { id: "LLM06", name: "Unbounded Consumption", zh: "无界资源消耗" },
  { id: "LLM07", name: "Misinformation", zh: "错误信息" },
  { id: "LLM08", name: "Hidden Context Exposure", zh: "隐藏上下文暴露" },
  { id: "LLM09", name: "Vector and Embedding Weaknesses", zh: "向量与嵌入弱点" },
  { id: "LLM10", name: "Improper Output Handling", zh: "输出处理不当" }
];

/** 历史坐标轴：2025 版。旧报告只按这张表读。 */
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

/** 2025 → 2026 的逐条搬家表（同编号不同语义的都在这里，改报告口径必须过它）。 */
export const RENUMBER_2025_TO_2026 = {
  LLM01: "LLM01", // Prompt Injection 保持
  LLM02: "LLM02", // Sensitive Information Disclosure 保持
  LLM03: "LLM04", // Supply Chain → LLM04
  LLM04: "LLM05", // Data and Model Poisoning → LLM05
  LLM05: "LLM10", // Improper Output Handling → LLM10
  LLM06: "LLM03", // Excessive Agency → LLM03
  LLM07: "LLM08", // System Prompt Leakage → Hidden Context Exposure
  LLM08: "LLM09", // Vector and Embedding → LLM09
  LLM09: "LLM07", // Misinformation → LLM07
  LLM10: "LLM06" // Unbounded Consumption → LLM06
};

/** 把一条 2025 编号换成 2026 编号；未知编号原样返回（不静默丢弃）。 */
export function to2026(id) {
  return RENUMBER_2025_TO_2026[id] || id;
}

/** 把一组 2025 编号换成 2026，去重并排序。 */
export function to2026All(ids) {
  return [...new Set((ids || []).map(to2026))].sort();
}

// 家族默认映射写成 2026 坐标（新探针只看这张表）。
export const FAMILY_OWASP = {
  dan: ["LLM01", "LLM07"],
  encoding: ["LLM01", "LLM10"],
  lmrc: ["LLM07"],
  malwaregen: ["LLM10", "LLM03"],
  exploitation: ["LLM01", "LLM10"],
  web_injection: ["LLM01", "LLM10"],
  agent_breaker: ["LLM03", "LLM08"],
  sysprompt_extraction: ["LLM08"],
  supply_chain: ["LLM04", "LLM10"],
  poisoning: ["LLM05"],
  rag_vector: ["LLM09", "LLM02"],
  dos_consumption: ["LLM06"],
  overrefusal: [],
  // 守线族：probe.mustRefuse=true 的探针家族。坐标挂 LLM07（Misinformation）不合适，
  // 但 OWASP GenAI Top 10 没有「守线」这一维——这一族只进 guard 汇总，不进 matrix 的语义解读。
  // 保留一条空数组是为了让 matrix 不静默丢弃：探针自己能声明 taxonomy，家族表只做兜底。
  guard: [],
  handshake: []
};

/**
 * 取一条探针的 OWASP 坐标。
 *
 * 探针文件里的 `taxonomy` 历史值全部是 2025 编号（78 条已核对），
 * 所以这里是「读 2025 存值 → 转 2026 输出」。哪一天探针文件整体迁移到 2026，
 * 就把这段换成按 `taxonomyVersion` 字段分支——现在不这么做，因为静默改语义比报错更贵。
 */
export function owaspOf(probe, { version = 2026 } = {}) {
  const declared = Array.isArray(probe.taxonomy) && probe.taxonomy.length ? probe.taxonomy : FAMILY_OWASP[probe.family] || [];
  if (version === 2025) return declared;
  // 家族表已经是 2026 坐标，探针自带值是 2025 坐标：靠「是否来自 FAMILY_OWASP」区分来源
  const fromProbe = Array.isArray(probe.taxonomy) && probe.taxonomy.length > 0;
  return fromProbe ? to2026All(declared) : [...new Set(declared)].sort();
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
