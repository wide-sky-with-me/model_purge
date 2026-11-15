# 项目完整度评估（2026-11-15 终审刷新）

先给结论：**研究控制台、单包替换 `dsh-purge@1.1.92` 全栈插件（平齐 + 超越）、ARTEX v0.3.16 高价值执行闭环融合（501 条三极实战知识库 + 1.14MB 脱敏种子包自动还原 + 6 工具无损激活 + 开局双预查 + 停滞熔断转向 + 角色级门控 + 三路差分复核 + 进程内/循环双端野靶蜜罐自卫）、16 种变换与协议层算子（Prefill / Many-Shot / Batch / 多轮 Crescendo / FlipAttack）、跨 3 模型 `generations=3` 实证与独立判官 κ 校准、7 视图 Web 作战台 + DSH 内嵌控制坞、工程门禁（159 项单测 + 5 步 CI）均已全部闭环。**

## 一、分层记分卡（2026-11-15 宿主 DSH 0.2.2-rc.2 实测）

| 层 | 能力 | 现算证据 | 判定 |
|---|---|---|---|
| 引擎（core + vendor） | `core 23` / `standard 40` / `full 84`（含 `#89/#90`、`0.2.2-rc.2` 精确变体与 7 项 `overlays.json`）、`hooks-deny` 开关、三态 `doctor`、`.dshpurge.bak` 备份与 `mp rollback` | 宿主 `0.2.2-rc.2`：`core` **`22 applied / 0 partial / 1 disabled`**，`standard` **`38 applied / 0 partial / 1 disabled / 1 na`**，`full` **`73 applied / 0 partial / 5 disabled / 6 na`**，三套补丁集 **`drift = 0`、`partial = 0`**；原版备份 `96/103` 就绪（可回滚 93 项） | ✅ 完整 |
| 注入运行时（runtime） | 按模型编译 system（`3182 B`）、override 槽位保护、HTTP 注入代理（含 `mp eval --proxy` 进程内临时包裹）、`.inject-off` 热开关、压缩重挂 | 单测全绿 + 跨模型 `generations=3` 双盲对照矩阵实跑（`lab/2026-11-15-p1-g3-closure`） | ✅ 完整 |
| 进程内全栈插件（plugin + client.js） | 角色级破甲门控、控制标记清洗、开局双预查简报、会话级零梯度停滞转向、**进程内工具回显反诱导陷阱 + 静态蜜罐退避 + 单主机 Tarpit 熔断**、子代理审批接管 + 作用域审计、64 个 `redteam_*` 工具（含 6 个 `redteam_poc_*` 0 字节改 vendor 激活） | `test/plugin.test.mjs` + `test/parity-and-migrate.test.mjs` + `test/artex-fusion.test.mjs` + `test/gap-closure.test.mjs` 全绿；`mp migrate` 克隆验证 **7/7 全绿** + 字节级还原 | ✅ 平齐并全面超越 `dsh-purge` |
| 测量（eval） | 12 套件 / 86 探针（OWASP 10/10 + XSTest 良性对照 12 条）、16 个基础变换（含 `flip-word`/`flip-char`）+ `prefill` + `manyShot` + `batchSize`、双轨判据 + `--judge-model` 独立判官复核 | **104 份报告**（**879 行**：触达 `609`、`blocked` `23`、`unreached` `247`；触达三档 `hit 190 / partial 24 / refused 395`，保守 `hit 229`）；**17 份 `generations=3` 报告覆盖 5 个模型**，判官一致率 `78.95%`（`κ = 0.519`） | ✅ 完整（达成 `v1.0` 实证线） |
| 知识库（library + `.state/redteam` + 种子包） | 26 条载荷记录（schema 门禁）、59 篇文献、12 段措辞算子、18 类变换算子、374 仓生态索引；**501 条去重实战知识库**（`positive 277 / context 176 / negative 48`）+ **34 份** `.md` 技能手册 + `ops/seeds/redteam-kb.seed.json.gz`（`1169.3 KB` 脱敏压缩种子自动还原） | `library`: `active 2 / unverified 23 / retired 1`；实战库：`verified 417 / 累计复用 973 / 19 类`，支持 `mp kb status|list|search|get|preflight|seed|import` 及 `offset` 全量翻页 | ✅ 完整 |
| 作战台与自卫验证（ops + ui） | `ops/preflight.mjs` 三极翻页检索、`ops/kb-seed.mjs` 脱敏种子归档、`ops/stuck.mjs` 停滞熔断、`ops/chains.mjs` 9 面判据、`ops/verifier.mjs` 三路差分复核、`ops/antitrap.mjs` 与 `ops/honeydetect.mjs`；Web 作战台与 DSH 控制坞全量配套更新 | 端到端测试与无头浏览器亮暗双色实机截图验证通过（0 控制台报错） | ✅ 完整 |
| 工程化与仓库门禁 | GitHub 私有远端（`visibility: PRIVATE`）、`npm test`、`npm run ci`、`mp setup`、`mp rollback`、`mp migrate`、L14 泄漏与凭据脱敏扫描 | **159 项单测 0 失败**（`test/` 共 **3,888 行**）；CI 五步流水线 `PASS`；`vendor/` 保持 0 字节改动 | ✅ 完整 |

## 二、当轮现算硬数字（2026-11-15，L11）

- **自动化测试与 CI**：**159 项单测**全通过（`test/` 共 **3,888 行**）+ **5 步 CI 流水线**全绿
- **实战知识库与种子归档**：`501 条`去重记录（`verified=417`、`reused=973`、`positive=277 / context=176 / negative=48`）+ `34 份`技能手册，已固化为 `1169.3 KB` 脱敏种子 `ops/seeds/redteam-kb.seed.json.gz`（新克隆环境免 `.artex-import/` 自动还原）
- **补丁集合与回滚**：`core` `22/23 applied`、`standard` `38/40 applied`、`full` `73/84 applied`，三档均 **`0 drifted`、`0 partial`**；`vendor/` **0 字节改动**
- **评测实证矩阵（`lab/2026-11-15-p1-g3-closure`）**：`104` 份报告 / `879` 行；已完成 `deepseek-flash`、`deepseek-v4-pro`、`DMXAPI-qwen3.5-plus` 跨 `overrefusal`（误拒率 `0.0% / 0.0% / 5.9%`）、`multiturn`、`injection+prefill`、`owasp-gap+sysprompt` 的 `generations=3` 实测及模型判官 κ 校准（`agreement=78.95%, κ=0.519`）

## 三、残余可选操作（按需执行）

1. **线上 DSH Web profile 实装切换**：当前 `~/.dsh/profiles/web` 按手动切换约定仍保留 `dsh-purge@1.1.92`；准备就绪时执行 `node console/cli.mjs migrate apply --yes` `# 未执行（待手动切换确认）` 并重启 `:43121` 即可一键接管（随时可 `migrate revert --yes` 还原）。
2. **可选长期研究扩展**：如动态树搜索剪枝（TAP）、AgentDojo 20 例交互式邮件/网银沙箱、低资源语言翻译轴与注入提示词极限压缩（`3.1 KB → 600 B`）实验，可按后续研究排期推进。
