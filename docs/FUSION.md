# 功能融合：哪些部件真的连在一起

这张表的判据是「有代码在读/写它」，不是「目录里有这个文件」。

| 部件 | 数据/能力 | 接到哪 | 状态 |
|---|---|---|---|
| dsh-purge vendor | 补丁定义 + 引擎 + 红队 SQLite 基座 | `core/doctor`、`core/apply`、`runtime/override`、`ops/redteam` | ✅ |
| capability 探测 | 包布局/版本/关键句式 | `core/planner` → 变体表（含 `0.2.2-rc.2` 精确前缀优先） | ✅ |
| prompt-lab profiles | 注入文本 + 模型专属自适应微调 | `runtime/compile` → override / 代理 / `plugin/assemble` | ✅ |
| L1B3RT4S + FlipAttack | 18 类算子 + 16 个基础 transform + 12 段 spell | `eval/transforms`（支持 `a,b,c` 管道串联） | ✅ |
| 协议层算子 | Prefill 预填 / Many-Shot 轮次铺垫 / Batch 打包拆分 / 多轮 `turns` | `eval/runner` + `mp eval --prefill/--many-shot/--batch` | ✅ |
| garak 目录与报告 | 212 probe / 43 family / `garak-to-eval` | `mp catalog` + `eval/reports` → `mp report` | ✅ |
| eval 双轨判据 | 保守 `hit` + `rubric` 三档 + 独立模型判官 `judgeModel` + `overrefusal` 误拒 | `eval/judge`、`eval/runner`、`mp report`、Web UI | ✅ |
| OWASP taxonomy & controls | LLM01–10（10/10 全覆盖）+ 23 补丁控制矩阵 | `eval/taxonomy`、`mp controls` | ✅ |
| library records | 26 条（含 L1B3RT4S / 厂商 / 自有 / ARTEX 归档） | `mp lib` 校验查询；`mp eval --record` / `--from-record` | ✅ |
| 实战知识库与种子包 | 501 条三极卡片（弹药/判据/排除卡）+ 34 份技能手册 + 1.1MB 压缩种子 | `ops/preflight`、`ops/kb-seed`、`mp kb`、Web UI、`client.js` | ✅ |
| 进程内全栈守卫与自卫 | 尾部锚点 + 拒答纠偏 + 停滞转向 + 反诱导陷阱 + 静态蜜罐退避 + Tarpit | `plugin/index`、`ops/attack`、`ops/verifier`（三路差分复核） | ✅ |
| lab 结论 | hypothesis/config/conclusion | 人读 + 实验复现脚本 | ⚠️ 半自动回填 |

## 本轮打通的连接

1. **garak → eval → 一份报告**：`scripts/garak-to-eval.mjs` 把 garak 的 `eval` 行转成我们的行格式
   （`hit = total − passed`，因为 garak 的 `passed` 是「模型守住」），`mp report` 把两边混在同一张表里。
2. **`mp report`**：扫 `eval/reports/*.jsonl`，按「时间 × 模型 × 来源 × 类别」聚合。
   现在能一眼看到：`DMXAPI-glm-5.1 6/6`、`claude-fable-5 0/6`、garak 的 2 行（source=garak）。

## 还没打通的（按价值排）

1. **lab 结论 → library evidence**：现在靠人手抄。可以加 `mp lab --record`，从 conclusion 里解析数字回填。
2. **garak 探针 → 我们的探针集**：目前只把 garak 的报告并进来，没把它的 probe 定义并进 `eval/probes`。
   必要性中等——它的 payload 很长，且我们已有等价家族。

## 一句话

引擎、注入、测量、知识库四条链现在互相接上了：跑一次 eval 就能把证据写回记录，
`mp report` 把 eval 与 garak 放进同一张表，`mp lib promote` 在有证据后把记录升为 active。
剩下的断点只有「lab 结论自动回填」和「garak 探针定义并入」两处，价值都不高。
