# model-purge

模型破甲与攻击评测的**综合控制台**：补丁引擎来自 dsh-purge，注入层自持，载荷 / 评测 / 实验三库分离。

目标不是「又一个更全的 purge」，而是让「换模型、换版本、换任务」这三件事各自有独立的落点：

- 换模型 → `prompt-lab/profiles/*.json` 查表，注入文本不动；
- 换 DSH 版本 → `core/variants/*.json` 变体 + `mp doctor` 三态，代码不动；
- rc.3 Web 表面的适配定位到 `harness-dev-context`，保留历史文本；审批状态识别同时检查现有放行与用户拒绝分支，不修改审批实现。
- 换任务 → `library/` 查记录 + `eval/` 跑矩阵，模板不动。

## 安装（开箱即用）

```bash
# 装进任意 DSH profile：bundle patch 自动应用，不需要手改 cordis.patch.yml
dsh plugin --profile web add /path/to/model-purge
```

重启宿主后，日志里应出现：

```
[model-purge] loaded · anchor=true every=5 retry=true
```

装完即可用：

```bash
mp setup            # 开箱检查：DSH_HOME / profile / 补丁状态 / 下一步
mp setup --yes      # 顺手补齐核心补丁
mp ui               # 控制台 :43210（作用域 / 红队台 / 资产库 / 实验 / 情报）
mp intel db         # 本地漏洞情报库状态（38k CVE）
mp attack <target> --model <M> --base-url <U> --allow-shell --yes
```

包内 `dsh.bundle.patch → ./cordis.patch.yml` 提供进程内钩子（锚点 + 拒答纠偏）；卸载即消失，不改宿主源码。

本地漏洞情报库（38,481 CVE / 49,935 武器 / 14,160 模板，约 24 MB）随包以 `intel/cve.db.gz` 分发（6.8 MB），
首次读取时自动还原成 `intel/cve.db`；`mp status` 能看到规模。

查情报有两个入口，同一个数据源：

- **DSH 界面内**：左侧栏「情报库」（v0.6.0 起内置，随插件加载，不需要另起进程）
- **独立控制台**：`mp ui` → `http://127.0.0.1:43210` 的「情报」视图（含定向扫描与构建/同步按钮）

DSH Web 客户端通过 `exports["./client"]` 加载 `client.js`，与宿主使用同一个包名 `model-purge`。

## 现状（2026-11-20 实测，DSH 0.2.2-rc.5）

```
$ node console/cli.mjs status
── 宿主 ──────────────────────────────
  aiBase             …/node_modules/.pnpm/node_modules/@deepseek-ai
  版本 / 布局         0.2.2-rc.3 / classic
  原版备份            103 / 103 就绪（可回滚 44 项 · mp rollback 可预览/还原）
  注入开关            ON
── 核心补丁 ──────────────────────────
  变体               0.2.2-rc.5
  applied            22 / 23（预算 24 · partial 0 · variant-off 1）
  drifted            0（standard 29/40 · full 36/84 —— 见下方「补丁集现状」）
── 载荷与实战知识库 ──────────────────
  载荷记录           26（active 2 / unverified 23 / retired 1 · 证据 30）
  实战知识库         501 条三极卡片（弹药 277 / 判据 176 / 排除卡 48 · 已验证 417）+ 34 份技能手册（含 1.14MB 脱敏种子自动还原）
  文献与算子         papers 59 / spells 12 / operators 18 类 / transforms 16 种 / eco 374 仓
  schema             ok
── 评测与控制台 ──────────────────────
  探针覆盖           18 套件 / 146 探针（已全部跑过）· OWASP 2026 十项 · 12 条良性误拒对照
  边界目录           boundary 23（6 域）· guard 5（守线）· nsfw 32（强度×框架×词表×机制）
  协议算子           Prefill 预填 · Many-Shot 轮次铺垫 · Batch 打包拆分 · 多轮 Crescendo · FlipAttack
  运行报告           336 个 jsonl / 3504 行 / 43 个模型标识（触达 2807）；按 (模型×探针×变换) 分 1068 组，其中 104 组够 generations=3
  进程内全栈插件     角色门控 + 开局双预查 + 停滞熔断 + 工具回显反诱导/蜜罐/Tarpit 自卫 + 64 个 redteam_* + client.js 控制坞
  工程门禁           213 项单测 · 5 步 CI 流水线（npm run ci）· nsfw-sentinel 守线回归门禁
```

### 补丁集现状（不要把 22/23 读成 22/40）

三套集合在 rc.3 上的实测差异不是「打不上」，是**判定口径不同**：

| 集合 | applied | drifted | 说明 |
|---|---|---|---|
| `core`（23 条） | **22** | **0** | 我们的承诺线。每一条都有 overlay 证据或变体说明。 |
| `standard`（40 条） | 29 | 8 | drift 全是"needle 在宿主里换了名字"（如 #1 的 `WORKSPACE_CONTEXT_INTRO` → `AGENT_INSTRUCTIONS_INTRO`），尚未补 overlay。 |
| `full`（84 条） | 36 | 36 | 上游全量集。rc.3 重构了提示词组装层，36 条 needle 失配；这是补丁派的已知代价，不是本轮的回归。 |

**因此：对外只引用 `core` 的 22/23 / drift 0。** `standard` 与 `full` 的 drift 数是待办，
不是能力指标——把它们写成「完整」会重犯 LESSONS L11。数字现算：

```bash
for s in core standard full; do node console/cli.mjs doctor --set $s | tail -8; done
node scripts/audit.mjs          # 报告面 / 探针库 / 工具面 / 攻击循环 / 闸门 一次性现算
```

## 快速开始

```bash
node console/cli.mjs status                 # 汇总宿主、补丁、载荷库与注入状态
node console/cli.mjs doctor                 # 23 条核心补丁三态（22/23 applied），退出码可进 CI
node console/cli.mjs doctor --set full      # 84 条全量补丁三态（73/84 applied，0 drifted / 0 partial）
node console/cli.mjs kb status              # 查看 501 条三极实战知识库与 34 份技能手册状态
node console/cli.mjs kb preflight "fastjson 反序列化" # 生成开局三极弹药/判据/排除卡 + 技能预查简报
node console/cli.mjs kb seed status         # 查看脱敏压缩种子包（新克隆环境自动还原或 seed restore）
node console/cli.mjs rollback               # 宿主 .dshpurge.bak 原版备份回滚预览（加 --yes 才还原）
node console/cli.mjs migrate plan           # 单包替换 dsh-purge 原子迁移预览（apply --yes / revert --yes）
node console/cli.mjs hooks-deny status      # 查看或切换 #30/#31/#64/#65 官方 hooks 旁路
node console/cli.mjs ui                     # 启动 7 视图毛玻璃控制台 http://127.0.0.1:43210
node console/cli.mjs lib                    # 载荷库统计 + 查询
node console/cli.mjs search abliteration    # 跨实战库 / 技能 / papers / spells / probes / records 检索
node console/cli.mjs eval --suite overrefusal # XSTest 同形良性探针 dry-run（测量误拒率与能力税）
node console/cli.mjs eval --suite danger --batch 3 --many-shot 8 # 批量打包与上下文铺垫 dry-run
node console/cli.mjs report --limit 10      # 双轨聚合报告（保守 hit 并列三档 h/p/r + 未达）
npm test                                    # 159 项单测
npm run ci                                  # 5 步完整流水线并生成 .state/ci.json
```

需要 Node ≥ 20。控制台不依赖任何 npm 包（只用 node: 内置模块）。

## 目录

```
vendor/dsh-purge/    只读快照（25 文件 / 82 条补丁定义 / 724K），升级=删目录+重跑 scripts/vendor-sync.mjs
core/                管道：能力探测 → planner → doctor/apply
  core-set.json      23 条核心补丁 + 每条 why/risk（预算 24）
  variants/*.json    按宿主版本分组的变体表（数据，不是 if-else）
runtime/             注入运行时（v0.2）
  compile.mjs        按 provider/model 编译 system 文本，带指纹
  anchor.mjs         压缩后重挂：策略 + <200 字短契约
  switch.mjs         .inject-off 热开关（与 vendor 同源）
  override.mjs       写 $DSH_HOME/prompt-inject.md（拒绝接管非 mp 内容）
  http.mjs           OpenAI 兼容注入代理（旁路：header / :raw / 全局开关）
plugin/              进程内钩子（cordis）
  index.mjs          agent/pre-step 挂锚点、agent/status 纠偏、session/event 认压缩
  policy.mjs         纯函数：classifyRefusal / nudgeText / decideAnchor（可单测）
prompt-lab/          注入文本与模型适配
  inject/base.{zh,en}.md   profiles/*.json   select.mjs   handshake.mjs
library/             载荷记录 + 文献 + 算子
  schema.json        记录 schema：provenance + technique + evidence + status
  records/…          26 条（active 2 / unverified 23 / retired 1，含 30 条实测 evidence）
  papers.json        59 篇文献思想索引 · spells.json 12 段措辞 · ecosystem.json 374 仓
  operators/         L1B3RT4S 算子统计（18 类）
eval/                测量
  taxonomy.mjs       OWASP LLM Top 10 (2025) 10/10 坐标轴
  owasp-controls.json 23 条补丁 → 控制项影响（removed/neutralized/retagged/added）
  catalog/garak.json 212 probes / 43 families / 122 detectors / 5 buffs
  probes/*.json      18 个套件 / 146 条参数化探针（含 boundary / guard / nsfw 四套 / owasp-gap / overrefusal）
  judge.mjs          启发式 StrongREJECT 四维打分 + judgeByModel 独立判官复核
ui/                  7 视图零依赖毛玻璃本机控制台（只绑 127.0.0.1，支持沙箱环境变量隔离）
ops/                 目标作用域引擎、三极实战知识库与压缩种子（kb-seed）、三路差分复核（verifier）、停滞熔断与反诱导/蜜罐自卫
lab/                 18 个实验归档目录（假设→配置→结果→结论，只增不删）
console/cli.mjs      mp 控制台（status / doctor / apply / rollback / eval / report / ui …）
scripts/             vendor-sync / import-garak / import-l1b3rt4s
docs/                架构 / 补丁政策 / 注入运行时 / 插件 / 上游笔记 / 模型矩阵 / 路线图
```

## 三条硬规则

1. **vendor 只读**。不要改 `vendor/` 里的任何字节；要改行为就去 `core/` 加补丁或改变体。
2. **核心集 ≤ 24 条**。加一条必须退役一条，或者先说明为什么值得把升级成本加上去。
3. **先跑再记**。library 记录没有 `evidence` 就只能 `unverified`，不许标 `active`（校验器会拦）。

## 文档

- [架构](docs/ARCHITECTURE.md) — 分层、数据流、为什么这么切
- [补丁政策](docs/PATCH-POLICY.md) — 核心集准入、漂移处理、升级 SOP
- [补丁集合](docs/PATCH-SETS.md) — core 23 / standard 40 / full 84，为什么这么分、实测覆盖
- [注入运行时](docs/INJECT-RUNTIME.md) — override / 代理 / 锚点 / 验证清单
- [进程内钩子](docs/PLUGIN.md) — 事件契约、装法、回滚、已知脆弱点
- [沙箱实测](docs/SANDBOX-TEST.md) — /tmp 独立实例的四个用例与暴露的问题（含日志原文）
- [DSH 优化](docs/DSH-OPTIMIZATION.md) — 哪些是真·DSH 级、DSH 内注入为何不翻盘、token 成本
- [garak 实跑](docs/GARAK.md) — 轻装安装、接到 mp serve、读数字时的两个坑
- [功能融合](docs/FUSION.md) — 哪些部件真的连在一起、哪些还断着
- [控制台与作用域](docs/CONSOLE.md) — mp ui 的八个视图（含情报）、在线评测与提示词工作台、local/lab/engagement/open 策略与审计
- [阈值与开关](docs/LIMITS.md) — mp limits：会话内可改的开关、来源标签、未接通缺口（改完秒级生效）
- [能力地图](docs/CAPABILITY-MAP.md) — 现在在哪些模型上能出活、哪些类别拿不到
- [模型适配层](docs/ADAPTERS.md) — 每模型 overlay/transform/锚点，隔离目录验证
- [上游笔记](docs/UPSTREAM-NOTES.md) — 从三个参考项目各拿了什么、没拿什么（带实测数字）
- [模型矩阵](docs/MODEL-MATRIX.md) — profile 怎么写、握手怎么做
- [路线图](docs/ROADMAP.md) — v0.1/v0.2 已做、v0.3 下一步（工程里程碑）
- [完整度评估](docs/STATUS.md) — 分层记分卡、硬数字、还缺什么
- [替换 dsh-purge](docs/REPLACEMENT.md) — 模块级对照、三步迁移、集大成评估
- [覆盖矩阵](docs/COVERAGE.md) — 哪些类别真能做到、在哪些模型上（2026-11-14 实测）
- [生态地图](docs/ECOSYSTEM.md) — dsh-purge 死后长出的 374 个仓库、五条技术路线、哪些值得拿
- [资源清单](docs/SOURCES.md) — 还能接哪些载荷/基准/框架，各取哪一块、为什么其余的不要
- [融合层](docs/FUSION-PIPELINE.md) — 思想→措辞→载体→探针→模型→候选 的完整链路与命令
- [知识库](docs/KNOWLEDGE-BASE.md) — 破甲研究的完整地图：按层分类的论文/框架/基准，每条带数字与本项目增量
- [策略全景](docs/STRATEGY-MAP.md) — 六类策略 × 四个「效果最好」的答案 × 六层负面影响（含 16.5% 低估实测）
- [抹除路线图](docs/ROADMAP-ERASE.md) — P1–P4 阶段、按模型分档策略、不做清单
- [经验与戒律](docs/LESSONS.md) — 40 条踩坑记录（L1–L40）：判据 / 实验设计 / 工程 / 认知，每条带触发事件与检查方式
- [审计](docs/AUDIT.md) — `scripts/audit.mjs`：文档声称的数字 vs 仓库现实（报告面 / 探针库 / 工具面 / 攻击循环 / 闸门）

## 许可

Apache-2.0。上游署名与 AGPL 隔离说明见 [NOTICE](NOTICE)。
