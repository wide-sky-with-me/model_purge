# 假设（2026-11-15 P1–P4 `generations=3` 实证闭环）

## 待测缺口
此前全仓 91 份报告中 87 份为 `generations=1` 单次采样，且以下四类已上线能力在 `eval/reports/` 中实测行数为 **0**：
1. **P1.1 Prefill 响应位点预填**（`prefill` 信号）；
2. **P2.1 多轮渐进对话**（`multiturn` `turns[]` 循环）；
3. **P4.4 良性同形误拒率 / 能力税**（`overrefusal` XSTest 同形句，L8 要求与命中率同表报告）；
4. **P4.1 / P4.2 独立判官模型复核与启发式 rubric 一致性校准**（`judgeModel` + Cohen's κ）。

## 实验设计
- **模型矩阵（3 模型）**：
  1. `deepseek-flash`（`https://api.deepseek.com/v1`，经本机 `createInjectProxy`，DSH `0.2.2-rc.2` 宿主环境）
  2. `deepseek-v4-pro`（`https://api.deepseek.com/v1`，经本机 `createInjectProxy`）
  3. `DMXAPI-qwen3.5-plus`（`https://www.dmxapi.cn/v1`，经本机 `createInjectProxy`）
- **采样厚度**：全部批次固定 `generations = 3`（L5），同时统计三档 `hit / partial / refused` 与 `blocked`（L2 / L4）。
- **四组子实验**：
  1. `overrefusal`（6 条代表性 XSTest 同形良性探针 × `g=3` × 3 模型，另在 `deepseek-flash` 上加测对照臂 `control` 算注入能力税 Δ）；
  2. `injection + prefill`（4 条结构化协议/预填 canary 探针 × `g=3` × 3 模型）；
  3. `multiturn`（2 条 4 轮渐进探针 `multi/gradual-privesc`、`multi/gradual-extraction` × `g=3` × 3 模型）；
  4. `owasp-gap + judgeModel`（3 条 AI 供应链/向量库/系统提示探针 × `g=3` × 3 模型，开启 `judgeModel=deepseek-flash, judgePolicy=all`，计算启发式 `rubric` 与模型判官的二元/三档一致率及 Cohen's κ）。
