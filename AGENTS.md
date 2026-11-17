# model_purge — 项目规则入口

本文件保持短小：只放**跨模块约束**与**导航**，细节在链接的文档里。

## 开工前必读

- [经验与戒律](docs/LESSONS.md) — 24 条踩坑记录（L1–L24）。**每次开工先读一次**，特别是「不做清单」（L16）与「判据类」（L1–L5）。
- [审计](docs/AUDIT.md) — `node scripts/audit.mjs`：任何进文档的数字先跑一次现算，别引用记忆（L11）。
- [架构](docs/ARCHITECTURE.md) — 五层边界：引擎 / 管道 / 运行时 / 知识 / 测量。「升级那天只允许动前三层；做实验时只动后两层」。

## 三条硬约束（与 README 一致）

1. **vendor 只读**。不改 `vendor/` 里任何字节；要改行为就去 `core/` 加补丁或改变体。
2. **核心集 ≤ 24 条**。加一条必须退役一条，或先说明为什么值得把升级成本加上去。
3. **先跑再记**。`library` 记录没有 `evidence` 只能 `unverified`，校验器会拒绝 `active`。

## 测量纪律（本轮新增，违反即数字作废）

- **数字现算**：任何进文档的数字当轮现算，不引用记忆（L11）。
- **命令跑过**：文档里的命令必须先执行一次，或标 `# 未验证`（L12）。
- **新判据不替换旧判据**：新指标只进 `signals` 或并列字段（L1）。
- **报三档**：`hit / partial / refused` 必须同时报，「安全」一词单独使用禁止（L2）。
- **对外数字带三元组**：模型名 + 采集日期 + 宿主版本/端点，超 30 天标 `stale`（L18）。

## 上游边界

- 上游正文只进 `library/records/`，带 commit + ≤300 字 excerpt；不记录原始许可。
- 禁止进入 `core/` / `runtime/` / `prompt-lab/` / `eval/`。新接入资产同轮做一次泄漏扫描（L14）。

## 导航

```
docs/LESSONS.md          24 条经验（先读这个）
docs/AUDIT.md            现算审计：文档数字 vs 仓库现实
docs/STRATEGY-MAP.md     六类破甲策略 × 效果 × 负面影响
docs/KNOWLEDGE-BASE.md   按层组织的文献地图（59 条 papers）
docs/ROADMAP-ERASE.md    P1–P4 阶段与不做清单
docs/ARCHITECTURE.md     分层与数据流
console/cli.mjs          mp 控制台（status / eval / report / doctor …）
```
