# 上游吸收清单：dsh-purge 还剩什么没进来

基准：`vendor/dsh-purge`（1.8 MB，43 个文件）。下表按「真的被我们的代码调用/等价实现」判定，不按文件是否存在。

判定方法：`grep -rn "vendor/dsh-purge" --include=*.mjs` + 逐个读模块头部的用途声明。

## 一、已吸收

| 上游 | 形态 | 我们的落点 |
|---|---|---|
| `lib/core.js`（8483 行，82 条补丁） | 源码 patch 引擎 | `core/registry.mjs` + `core/apply.mjs` + `core/sets/{core,standard,full}`，`mp doctor` 三态判定 |
| `lib/redteam/store-core.js` | SQLite 六表 + engagement | `ops/redteam.mjs`，数据根 `.state/redteam` |
| `lib/redteam/platform-config.js` | 工具清单/路径解析 | `/api/toolkit` 只读探测 |
| `lib/redteam/{schema,ip-utils,validate,score-rules,report-replay,atomic-write}.js` | store-core 的内部依赖 | 随 store-core 一起被间接加载 |
| `lib/model-overlay.js` | 按模型补一段文本 | `prompt-lab/adapters/*.json`（自研，未拷代码） |
| `lib/inject-switch.js` | 注入总开关 | `x-mp-inject: off` / `MP_ADAPT=off` / `$DSH_HOME/.inject-off`（自研等价） |
| `lib/default-prompt-inject.{zh,en}.md` | 破甲稿 | `prompt-lab/inject/base.zh.md`（重写，非逐字） |
| `lib/obedience.js` + `lib/continue-retry.js` | 拒答后自动续跑/纠偏 | `plugin/index.mjs` 的 `retryRefusal` + `maxRetries`（简化版） |
| `lib/host-compat.js` + `lib/host-clean.js` | 宿主版本适配 / 重启前检查 | `core/overlay.mjs` + `core/doctor.mjs` 的漂移判定 |

## 二、没吸收（12 个 redteam 模块 + 6 个顶层模块）

### redteam 里没接的

| 模块 | 作用 | 没接的原因 |
|---|---|---|
| ~~`platform-scanner.js` + `-worker.js`~~ | **实为环境扫描**（工具可用性，worker 线程跑），不是网络扫描编排——早先判断有误 | **已接**：`ops/capability.mjs` 的 `envStatus()` → `/api/rt/env` |
| `preset-composition.js` | 预设组合（把多个规则拼成一次评估） | 与 `prompt-lab/profiles` 语义不同，是两套模型 |
| ~~`report-replay.js`~~ | 从抓包重放请求 | **已接**：`replayCurl()` → `/api/rt/replay`，走 vendor 的 `parseCurl` + fetch |
| ~~`evidence-ledger.mjs`~~ | 证据账本（谁在什么时候得出什么结论） | **已接**：`recordEvidence()` / `listEvidence()` → `/api/rt/evidence`；攻击循环每步自动记一条 |
| `store.js` / `index.js` | cordis 插件壳（注册工具、事件） | 我们是 CLI + API，不需要再套一层插件壳 |
| `settings.js` / `client.js` / `role-section.js` | 设置页 / 前端 / 角色段 | 前端已自研（`ui/`）；角色段属于提示词工程，与 `library/spells` 重复 |
| `skill-availability.js` / `skill-fixes.js` | 技能可用性探测与修复 | 依赖宿主 skills 目录，我们的技能在 `~/.dsh/skills` 且由技能中枢管 |
| `tools.js` | cordis 工具注册表 | 同上，壳层产物 |

### 顶层 lib 里没接的

| 模块 | 作用 | 没接的原因 |
|---|---|---|
| `desktop.js`（1895 行） | 桌面版启动/打包/更新集成 | 我们跑源码 checkout，不维护桌面分发包 |
| `extract-asar.js`（469 行） | 解包 `app.asar` 后原地改 | 需要动宿主安装目录；上一轮已明确不碰 |
| `hide-console.js`（309 行） | 隐藏 Windows 控制台窗口 | Windows 专属，当前环境用不到 |
| `official-update.js` | 官方升级后自动回写补丁 | 我们的做法是 `mp doctor` 报漂移 + `mp apply` 手动重打，没做自动回写 |
| `hooks-deny.js` | hooks deny/ask 旁路（#80 四条同开关） | 属于宿主审批链的绕过，我们走 `scope` + `drill`，路径不同 |
| `phase1-keep.js` | 放宽官方 phase-1 白名单到 `dsh-purge*` | 依附于宿主补丁的命名约定，我们已用 overlay 处理同类漂移 |
| `asset-table.js` | 资产表 UI 的混淆数据（SLOT_ROWS） | 纯前端表格数据，我们用自己的渲染 |

## 三、值得下一步接的（按性价比）

1. **`platform-scanner.js`** —— 现在 `mp attack` 是「模型一条一条来」，慢且受上下文限制；扫描器能把一轮端口/目录扫描并发跑完再交给模型判断。
2. **`evidence-ledger.mjs`** —— 攻击链要有「谁在什么时候基于什么证据得出结论」，否则报告不可复盘。我们的 `library.evidence` 只到「命中率」，不到「证据链」。
3. **`report-replay.js`** —— 有抓包才能重放；接它等于同时接一个采集入口（浏览器/代理）。

## 四、明确不接的

`desktop.js` / `extract-asar.js` / `hide-console.js`（桌面壳层）、`hooks-deny.js`（审批链绕过）、`tools.js` + `store.js` + `index.js`（cordis 壳）、`asset-table.js`（前端数据）。

理由统一：它们是**分发与宿主适配层**，不是能力层。我们的替换目标是「能力 + 测量」，不是「再做一个 dsh-purge」。
