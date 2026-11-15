# 项目完整度评估（2026-11-15 刷新）

先给结论：**研究控制台、单包替换 `dsh-purge@1.1.92` 全栈插件（平齐 + 超越）、ARTEX v0.3.16 高价值执行闭环融合（501 条三极实战知识库 + 6 工具无损激活 + 开局双预查 + 停滞熔断转向 + 角色级门控 + 三路差分复核 + 野靶自卫）、工程闭环（155 项单测 + 5 步 CI）、7 视图 Web 作战台 + DSH 内嵌控制坞、原子迁移/回滚与 OWASP 10/10 探针体系均已全部闭环。**
当前主要残余边界不在代码功能缺件，而在**真机评测样本厚度**（存量报告仍以早期 `generations=1` 摸底为主，且存在网关拦截与超时未达样本，须严格按三档 + 未达并列解读）。

## 一、分层记分卡（2026-11-15 宿主 DSH 0.2.2-rc.2 实测）

| 层 | 能力 | 现算证据 | 判定 |
|---|---|---|---|
| 引擎（core + vendor） | `core 23` / `standard 40` / `full 84`（含 `#89/#90` 与 6 项 `overlays.json`）、`hooks-deny` 开关、三态 `doctor`、`.dshpurge.bak` 备份与 `mp rollback` | 宿主 `0.2.2-rc.2`：`core` **`22 applied / 0 partial / 1 disabled`**，`standard` **`38 applied / 0 partial / 1 disabled / 1 na`**，`full` **`72 applied / 5 partial / 1 disabled / 6 na`**，`drift = 0`；原版备份 `96/103` 就绪（可回滚 93 项） | ✅ 完整 |
| 注入运行时（runtime） | 按模型编译 system、override 槽位保护、HTTP 注入代理、`.inject-off` 热开关、压缩重挂 | 单测全绿 + 本机 `:43130` 代理双盲对照矩阵实跑（`lab/2026-11-14-matrix`） | ✅ 完整 |
| 进程内全栈插件（plugin + client.js） | 角色级破甲门控（`verifier`/`planner` 自动剥离顺从放大与拒答 followup）、控制标记清洗、开局双预查简报、会话级零梯度停滞转向、子代理审批接管 + 作用域审计、64 个 `redteam_*` 工具（含 **6 个被上游下架的 `redteam_poc_*` 知识库工具 0 字节改 vendor 激活**） | `test/plugin.test.mjs` + `test/parity-and-migrate.test.mjs` + `test/artex-fusion.test.mjs` 全绿；`mp migrate` 克隆验证 **7/7 全绿** + 字节级还原 | ✅ 平齐并显著超越 `dsh-purge` |
| 测量（eval） | 12 套件 / 86 探针（OWASP 10/10 + XSTest 良性对照 12 条）、双轨判据 + `--judge-model` 独立判官复核、UI 在线单臂/双臂 SSE 评测与 A/B 逐题对比 | 91 份报告（726 行：触达 470、`blocked` 23、`unreached` 233；触达三档 `hit 81 / partial 20 / refused 369`，保守 `hit 120`） | ✅ 闭环完整（待扩 `g≥3` 样本） |
| 知识库（library + `.state/redteam`） | 26 条载荷记录（schema 门禁）、59 篇文献、12 段措辞算子、18 类变换算子、374 仓生态索引；外加 **501 条去重实战知识库**（`positive 277 / context 176 / negative 48`）与 **34 份** `.md` 技能手册 | `library`: `active 2 / unverified 23 / retired 1`；实战库：`verified 417 / 累计复用 973 / 19 类`，支持 `mp kb status|search|get|preflight|import` | ✅ 完整 |
| 作战台与自卫验证（ops + ui） | `ops/preflight.mjs` 三极检索、`ops/stuck.mjs` FNV-1a + 二字组 Dice 停滞熔断、`ops/chains.mjs` 9 面判据与删除路径守卫、`ops/verifier.mjs` 三路差分复核、`ops/antitrap.mjs` 防逃逸 `<untrusted-data>` 与 Tarpit 预算、`ops/honeydetect.mjs` 11 条公开蜜罐静态指纹；Web 作战台配套「实战知识库与开局双预查工作台」「三路差分复核与反诱导/蜜罐自检台」及 DSH 控制坞三极检索即时预览（`/api/rt/kb|preflight|verify|trap-check`、`/model-purge/kb`） | `test/artex-fusion.test.mjs` + `test/ui.test.mjs` 端到端覆盖软 404 排除、蜜罐识别、`RedteamStore` 状态回写（`confirmed` / `false-positive`）与循环自停；无头浏览器亮暗双色实机截图 0 控制台报错 | ✅ 完整 |
| 工程化与可逆性 | `npm test`、`npm run ci`、`mp setup`、`mp rollback`、`mp migrate`、`replace-check`、L14 泄漏扫描 | **155 项单测 0 失败**；CI 五步流水线 `PASS`；`vendor/` 保持 0 字节改动 | ✅ 完整 |

## 二、当轮现算硬数字（2026-11-15，L11）

- **自动化测试与 CI**：**155 项单测**全通过（`test/` 共 **3,595 行**）+ **5 步 CI 流水线**（`library validate`、`npm test`、`doctor`、`report`、`eval dry-run`）全绿
- **实战知识库与技能预查**：`.state/redteam/knowledge.db` 幂等归并 **501 条**去重记录（`verified=417`、累计复用 `973` 次、覆盖 `19` 个分类；按极性拆分为 `positive=277` / `context=176` / `negative=48`）+ **34 份** `.md` 技能手册索引
- **红队与会话工具**：进程内挂载 **64 个** `redteam_*` 工具（含无损激活的 6 个 `redteam_poc_*` 知识库工具 + 破坏性删除路径守卫）+ **8 个** `mp_*`/`purge_*` 管理/检索/复核/反诱导工具（新增 `mp_verify_finding`、`mp_trap_check`）+ **4 个**会话斜杠命令（`/mp` 支持 `kb` 与 `verify` 子命令）
- **补丁集合与回滚**：`core` **23 条**（`22/23 applied · 0 partial · 1 disabled`，严守 ≤24 预算）/ `standard` **40 条** / `full` **84 条**；`vendor/` **0 字节改动**
- **载荷与文献库**：`library/records` **26 条**（`active 2 / unverified 23 / retired 1`，新增 4 条 `artex/*` 结构归档样本均标 `unverified`）；`library/papers.json` **59 篇**；算子 **18 类**
- **探针与判据体系（严守 L1 / L2 / L4）**：**12 个套件 / 86 条探针**（OWASP 10/10 + `overrefusal.json` 12 条）；保留保守 `hit` 并列 `rubricScore` 三档（`hit / partial / refused`）与 `blocked / unreached` 剥离

## 三、残余边界（诚实披露，L3 / L5 / L16 / L18）

1. **样本方差与时效**：存量 91 份报告含早期 `g=1` 摸底与 `carrier` 不可见通道测试；对外引用单模型结论须附带 `(模型名 + 采集日期 + 宿主/端点)` 三元组，且 `g=1` 不得用于宣称小幅差异显著。
2. **非目标平台排除**：Windows / macOS Electron 桌面端 ASAR 解包补丁（`full` 集中标为 `na` 的 6 项）在当前 Linux Web/CLI 环境不适用，有意不纳入维护。
3. **不碰的边界（L16）**：`vendor/` 严格只读（0 字节修改）；`core` 集严守 ≤24 预算；不做闭源权重手术与 GCG 梯度搜索；不引入上游重后端壳或未经实测的角色提示词正文。
