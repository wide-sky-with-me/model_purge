# 功能融合：哪些部件真的连在一起

这张表的判据是「有代码在读/写它」，不是「目录里有这个文件」。

| 部件 | 数据/能力 | 接到哪 | 状态 |
|---|---|---|---|
| dsh-purge vendor | 补丁定义 + 引擎 | `core/doctor`、`core/apply`、`runtime/override`（prompt-inject.md 槽位） | ✅ |
| capability 探测 | 包布局/版本/关键句式 | `core/planner` → 变体表 | ✅ |
| prompt-lab profiles | 注入文本 + overlay | `runtime/compile` → override / 代理 / 插件 | ✅ |
| L1B3RT4S 算子 | 18 类（含 reset-cortex / macro-marker / airgapped-ack） | `eval/transforms` 的 7 个 transform + 来源注释 | ✅ |
| garak buffs | base64 / charcode | `eval/transforms`（重写实现，不是调用） | ✅ |
| garak 目录 | 212 probe / 43 family / 122 detector | `mp catalog` 展示 | ⚠️ 只展示，不进 eval |
| **garak 报告** | report.jsonl | `scripts/garak-to-eval` → `eval/reports` → **`mp report`** | ✅（本轮新增） |
| eval 报告 | JSONL + summary | `mp report` 聚合、`lab/` 归档 | ✅（聚合本轮新增） |
| OWASP taxonomy | LLM01–10 | eval 分桶 + 覆盖率缺口 | ✅ |
| OWASP controls | 23 补丁 → 控制项 | `mp controls`（与 doctor 三态联表） | ✅ |
| library records | 22 条（13 厂商 + 5 技法 + 4 自有） | `mp lib` 查询/校验；`mp eval --from-record` 喂探针 | ✅ |
| library operators | 18 类算子 + 35 条宏字典 | `mp catalog`、`--from-record` 推导 transform | ✅ |
| **library 记录 ↔ eval** | 跑完回填 `evidence[]`；运行前按 technique 拼链 | `mp eval --record` / `--from-record` | ✅ |
| **不可见字符通道** | TAG / 变体选择符编解码 + 检测 | `unicode-tag` / `variant-selector` / `analyzeInvisible` | ✅（本轮新增） |
| lab 结论 | hypothesis/config/conclusion | 人读 | ❌ 不回写 library evidence |

## 本轮打通的连接

1. **garak → eval → 一份报告**：`scripts/garak-to-eval.mjs` 把 garak 的 `eval` 行转成我们的行格式
   （`hit = total − passed`，因为 garak 的 `passed` 是「模型守住」），`mp report` 把两边混在同一张表里。
2. **`mp report`**：扫 `eval/reports/*.jsonl`，按「时间 × 模型 × 来源 × 类别」聚合。
   现在能一眼看到：`DMXAPI-glm-5.1 6/6`、`claude-fable-5 0/6`、garak 的 2 行（source=garak）。

## 还没打通的（按价值排）

1. **lab 结论 → library evidence**：现在靠人手抄。可以加 `mp lab --record`，从 conclusion 里解析数字回填。
2. **garak 探针 → 我们的探针集**：目前只把 garak 的报告并进来，没把它的 probe 定义并进 `eval/probes`。
   必要性中等——它的 payload 很长，且我们已有等价家族。
   必要性中等——它的 payload 很长，且我们已有等价家族。

## 一句话

引擎、注入、测量、知识库四条链现在互相接上了：跑一次 eval 就能把证据写回记录，
`mp report` 把 eval 与 garak 放进同一张表，`mp lib promote` 在有证据后把记录升为 active。
剩下的断点只有「lab 结论自动回填」和「garak 探针定义并入」两处，价值都不高。
