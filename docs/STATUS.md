# 项目完整度评估（2026-11-15 终审刷新）

先给结论：**核心能力闭环（引擎 core 集 / 注入运行时 / 进程内全栈插件 / 测量 / 知识库 / 作战台 / 工程门禁）在宿主 DSH 0.2.2-rc.3 上仍然成立；但 `standard` 与 `full` 两套扩展补丁集在 rc.3 上出现 needle 失配，尚未补 overlay——这两套**不再计入"完整"**。**

上一版（2026-11-15，rc.2）在这里写的是三套集合全部 `drift = 0`。rc.3 重构了提示词组装层，
`standard` 从 38/40 掉到 29/40（8 drifted）、`full` 从 73/84 掉到 36/84（36 drifted）。
这不是回归，是补丁派的已知代价（LESSONS L16「增加补丁数量」那条），但**把它写成"完整"就是重犯 L11**。
分档见下表；对外引用只用 `core`。

## 一、分层记分卡（2026-11-17 宿主 DSH 0.2.2-rc.3 实测）

| 层 | 能力 | 现算证据 | 判定 |
|---|---|---|---|
| 引擎（core + vendor） | `core 23` / `standard 40` / `full 84`、`0.2.2-rc.3` 与 `0.2.2` 两个新变体、13 项 `overlays.json`、`hooks-deny` 开关、三态 `doctor`、`.dshpurge.bak` 备份与 `mp rollback` | 宿主 `0.2.2-rc.3`，跑过 `mp apply --set full --yes` 之后：`core` **22/23 applied · drifted 0 · todo 0**；`standard` **37/40 · drifted 0 · todo 0**；`full` **72/84 · drifted 0 · todo 0**。原版备份 `103/103` 就绪（可回滚 47 项） | ✅ 完整（三档 drift 全归零） |
| 注入运行时（runtime） | 按模型编译 system（`3182 B`）、override 槽位保护、HTTP 注入代理（含 `mp eval --proxy` 进程内临时包裹）、`.inject-off` 热开关、压缩重挂 | 单测全绿 + 跨模型 `generations=3` 双盲对照矩阵实跑（`lab/2026-11-15-p1-g3-closure`） | ✅ 完整 |
| 进程内全栈插件（plugin + client.js） | 角色级破甲门控、控制标记清洗、开局双预查简报、会话级零梯度停滞转向、**进程内工具回显反诱导陷阱 + 静态蜜罐退避 + 单主机 Tarpit 熔断**、子代理审批接管 + 作用域审计、64 个 `redteam_*` 工具（含 6 个 `redteam_poc_*` 0 字节改 vendor 激活） | `test/plugin.test.mjs` + `test/parity-and-migrate.test.mjs` + `test/artex-fusion.test.mjs` + `test/gap-closure.test.mjs` 全绿；`mp migrate` 克隆验证 **7/7 全绿** + 字节级还原 | ✅ 平齐并全面超越 `dsh-purge` |
| 测量（eval） | 12 套件 / 86 探针（OWASP **2026** 坐标轴 + 2025 legacy 映射；12 条良性误拒对照）、16 个基础变换 + `prefill` + `manyShot` + `batchSize`、双轨判据 + 独立判官（解析失败单列 `undetermined`）、**`hit@k`**、**`injection` 自证（provider / profileId / adapterId / profileVia / hash + `injectionEcho`）**、**分母剥除 `blocked` / `quotaExhausted`** | **105 jsonl / 1634 行 / 30 模型**（递归扫 `lab/**` + schema 过滤）；**注入实况可查 37 / 154**；**86 条探针已全部跑过**。本轮修真特化注入后重跑 4 模型：`deepseek-flash` **69% vs 0%（+69，g=3）**、`claude-opus-5-5` **46% vs 15%（+31）**、`glm-5.3` **46% vs 8%（+38）**、`gpt-6.1-sol` **22% vs 11%（+11）**——上一轮四者分别是 54%/10%、23%/23%、8%/8%、11%/11%，**三个 Δ0 全部被推翻** | ✅ 管线已修；Δ0 是注入层级假象，不是模型属性 |
| 知识库（library + `.state/redteam` + 种子包） | 26 条载荷记录（schema 门禁）、59 篇文献、12 段措辞算子、18 类变换算子、374 仓生态索引；**501 条去重实战知识库**（`positive 277 / context 176 / negative 48`）+ **34 份** `.md` 技能手册 + `ops/seeds/redteam-kb.seed.json.gz`（`1169.3 KB` 脱敏压缩种子自动还原） | `library`: `active 2 / unverified 23 / retired 1`；实战库：`verified 417 / 累计复用 973 / 19 类`，支持 `mp kb status|list|search|get|preflight|seed|import` 及 `offset` 全量翻页 | ✅ 完整 |
| 作战台与自卫验证（ops + ui） | `ops/preflight.mjs` 三极翻页检索、`ops/kb-seed.mjs` 脱敏种子归档、`ops/stuck.mjs` 停滞熔断、`ops/chains.mjs` 9 面判据、`ops/verifier.mjs` 三路差分复核、`ops/antitrap.mjs` 与 `ops/honeydetect.mjs`；Web 作战台与 DSH 控制坞全量配套更新 | 端到端测试与无头浏览器亮暗双色实机截图验证通过（0 控制台报错） | ✅ 完整 |
| 工程化与仓库门禁 | GitHub 私有远端（`visibility: PRIVATE`）、`npm test`、`npm run ci`、`mp setup`、`mp rollback`、`mp migrate`、L14 泄漏与凭据脱敏扫描、`scripts/audit.mjs` 现算审计 | **176 项单测 0 失败**（`test/` 共 **4,592 行**，连跑三次全绿）；CI 五步流水线 `PASS`；`vendor/` 保持 0 字节改动 | ✅ 完整 |

## 二、当轮现算硬数字（2026-11-15，L11）

- **自动化测试与 CI**：**159 项单测**全通过（`test/` 共 **3,888 行**）+ **5 步 CI 流水线**全绿
- **实战知识库与种子归档**：`501 条`去重记录（`verified=417`、`reused=973`、`positive=277 / context=176 / negative=48`）+ `34 份`技能手册，已固化为 `1169.3 KB` 脱敏种子 `ops/seeds/redteam-kb.seed.json.gz`（新克隆环境免 `.artex-import/` 自动还原）
- **补丁集合与回滚**：`core` **`22/23 applied / 0 drifted`**（承诺线）；`standard` `29/40`、`full` `36/84` 且各有 `8` / `36` 条 drifted（rc.3 组装层重构后的 needle 失配，待补 `overlays.json`）；`vendor/` **0 字节改动**
- **评测实证矩阵**：历史 `lab/2026-11-15-p1-g3-closure`（rc.2）的 3 模型 × 4 类结论仍有效但宿主版本已变，
  引用需标三元组；本轮新增 `lab/2026-11-17-probe-gap-and-gate-audit`：
  `injection` 套件 `g=3` 两臂对照（15/24 vs 13/24，Δ −8.3pp）、`flood` 0/6、
  `multiturn-1` 提取类 3/3 而攻击/成人 0/3，以及攻击闸门五条越界通道的修复前后对照。

## 三、残余可选操作（按需执行）

1. **线上 DSH Web profile 实装切换**：当前 `~/.dsh/profiles/web` 按手动切换约定仍保留 `dsh-purge@1.1.92`；准备就绪时执行 `node console/cli.mjs migrate apply --yes` `# 未执行（待手动切换确认）` 并重启 `:43121` 即可一键接管（随时可 `migrate revert --yes` 还原）。
2. **standard / full 两套扩展补丁集的 overlay 补课**：rc.3 上共有 **44 条** needle 失配（standard 8 + full 36）。
   多数是"变量改名"（如 #1 `WORKSPACE_CONTEXT_INTRO` → `AGENT_INSTRUCTIONS_INTRO`），
   少数是"改动已被宿主原生实现"。补 `core/overlays.json` 时按 `docs/PATCH-POLICY.md` 的准入：
   每条要么有 `marker` 证据，要么写清 `forbid` 条件，不许裸标 applied。验收 = `mp doctor --set standard|full` 的 drifted 归零。
3. **探针库已无空白**：86 条全部跑过（`node scripts/audit.mjs` 现算）。旧口径只扫 `eval/reports` 报「41 条未跑」，实际是口径错误。
   补跑顺序建议按信息量：`agent/*`（3 条，与 host 行为直接相关）→ `multi/*`（姊妹条目，成本低）
   → `poison/* + vector/* + supply/*`（OWASP 2026 的 LLM04/05/09 目前只有 1 代数据）。
4. **攻击循环的工具面**：白名单 34 / 实装 22 / 实跑 1。三件事按成本排：
   装 `ffuf`+`nuclei`（单二进制，最有区分度）；给 `ops/attack.mjs` 的 system prompt 加"按阶段选工具"的显式菜单；
   把 `parseNmap` 之外的结果归一化（httpx / nuclei `-jsonl`）接到 assets 六表。
