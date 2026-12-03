# model-purge

模型破甲、红队辅助与攻击鲁棒性评测的**综合控制台**（当前版本 `v0.9.13`）：补丁引擎以只读 `dsh-purge` 为基座，注入运行时自持，载荷库 / 实战知识库 / 评测矩阵 / 实验归档分层隔离。

设计目标是让「换模型、换宿主版本、换演练任务」各自落在独立的数据层，互不牵连：

- **换模型** → `prompt-lab/profiles/*.json`（8 个厂商家族）+ `prompt-lab/adapters/*.json`（12 个适配器）查表，注入底稿不动；
- **换 DSH 宿主版本** → `core/variants/*.json`（7 个具名版本变体 + `_default` 自动继承）+ `mp doctor` 状态判定，核心管道不动；
- **换任务** → `library/` 查载荷与文献 + `ops/` 三极实战知识库预查 + `eval/` 跑双臂对照矩阵，提示词模板不动。

---

## 环境要求

| 组件 | 版本 / 要求 | 说明 |
|---|---|---|
| **Node.js** | **`>= 24.22.3`** | 硬性要求：知识库与本地漏洞情报库直接调用 Node 内置 `node:sqlite`（`DatabaseSync`），**零外部 npm 运行时依赖**，克隆后无需 `npm install`。Node 20 及以下因缺少 `node:sqlite` 无法运行。 |
| **DeepSeek Harness (DSH)** | `>= 0.2.1-rc.5 < 0.3.0`（可选） | 仅在作为 DSH 进程内插件或应用宿主补丁时需要；若仅使用独立本机控制台（`mp ui`）、OpenAI 兼容注入代理（`mp serve`）、知识库检索（`mp kb`）或探针评测（`mp eval`），**无需安装 DSH**。 |
| **外部安全工具** | 按需选装（可选） | `nmap`、`nuclei`、`curl`、`dig` 等仅在执行授权主动探测（`mp attack` / `mp intel scan`）时按本机 `PATH` 动态识别，缺失不影响控制台、注入与评测。 |

---

## 安装方式

### 0. 克隆仓库与 CLI 入口

```bash
git clone https://github.com/wide-sky-with-me/model_purge.git
cd model_purge

# 核对 Node 版本（需 >= v24.22.3；零第三方 npm 依赖，无需 npm install）
node --version

# 直接运行控制台入口
node console/cli.mjs status

# （可选）将 mp 命令软链至当前 Node 全局 bin，后续可直接输入 mp <子命令>
npm link   # 如不执行 npm link，将下文所有 mp 替换为 node console/cli.mjs 即可
```

### 方式一：全新安装进 DSH Profile（新环境推荐）

包内通过 `dsh.bundle.patch → ./cordis.patch.yml` 声明进程内钩子，安装后自动挂载每轮锚点、拒答递进纠偏、子代理审批接管、瞬态网关错误重试、`/mp` `/rewind` `/rules` 斜杠命令、64 个带作用域门禁的 `redteam_*` 工具，以及 DSH Web（`:43121`）同源左侧栏入口与右下角 `MP` 悬浮控制坞（`client.js`）：

```bash
# 1. 安装插件至指定 DSH profile（默认常用 web）
dsh plugin --profile web add /path/to/model_purge   # 宿主变更命令，按实际路径执行

# 2. 重启 DSH 后，日志出现以下输出即表示进程内钩子已加载：
#    [model-purge] loaded · anchor=true every=5 retry=true

# 3. 开箱自检（只读，不改任何文件）
node console/cli.mjs setup

# 4. 确认无误后应用核心补丁并自动探测本机可用模型端点（只记录环境变量名 keyRef，不落盘密钥）
node console/cli.mjs setup --yes
```

### 方式二：从已有 `dsh-purge` 单包原子迁移（老用户推荐，支持字节级回退）

若当前 DSH profile 已安装 `dsh-purge`，无需手工编辑 `package.json` 或 `cordis.patch.yml`，使用内置迁移器即可在保留用户自定义 `prompt-inject.md` 的前提下完成原子替换与快照备份：

```bash
# 1. 检查 7 项替换前置条件（只读）
node console/cli.mjs replace-check

# 2. 预览迁移计划（Dry-Run，零文件修改）
node console/cli.mjs migrate plan --profile web

# 3. 执行原子备份与单包切换，完成后重启 DSH Web
node console/cli.mjs migrate apply --profile web --yes

# 如需随时回退至迁移前状态（四个配置文件 SHA-256 逐字节还原）：
node console/cli.mjs migrate revert --profile web --yes
```

### 方式三：独立运行模式（不修改 DSH / 跨客户端通用）

不触碰任何 DSH 宿主文件，亦可独立使用全部评测、知识库、情报与代理注入能力：

```bash
# 1. 启动 8 视图零依赖本机控制台（仅监听 127.0.0.1:43210）
node console/cli.mjs ui --port 43210

# 2. 启动 OpenAI 兼容 HTTP 注入代理（默认监听 127.0.0.1:43130，自动按模型叠加自适应系统提示）
node console/cli.mjs serve --port 43130 --upstream https://api.deepseek.com/v1

# 3. 离线模拟进程内插件的锚点与拒答纠偏行为（无需安装进 DSH）
node console/cli.mjs plugin simulate
```

### 数据资产初始化（实战知识库 vs 本地漏洞情报库）

两类本地数据库的分发策略不同，首次克隆后请注意区分：

1. **三极实战知识库（随仓自带脱敏种子，自动初始化）**
   仓库已内置 `ops/seeds/redteam-kb.seed.json.gz`（`1196.2 KB`，含 **538 条**三极卡片与 **34 份**技能手册）。首次运行 `node console/cli.mjs kb status` 时会自动解压构建 `.state/redteam/knowledge.db`，也可手动管理：
   ```bash
   node console/cli.mjs kb status          # 查看知识库概览（首次运行自动从种子还原）
   node console/cli.mjs kb seed status     # 查看压缩种子包状态
   node console/cli.mjs kb seed restore    # 手动触发还原（加 --force 可强制合并更新）
   ```

2. **本地漏洞情报库（`intel/` 不进 Git，按需构建或同步）**
   `intel/cve.db` 约 `24.1 MB` 且随上游数据源每日更新，已在 `.gitignore` 中排除，**克隆仓库后默认不存在该文件**。如需使用离线 CVE/武器库检索（`mp intel db`）或控制台「情报」视图，执行一次公开源构建即可（交叉裁剪 CISA KEV + EPSS + ExploitDB + PoC-in-GitHub，无需下载 640 MB 全量 CVE 库）：
   ```bash
   # 联网拉取公开源并构建 intel/cve.db(.gz)（约 2–4 分钟）
   node scripts/build-intel.mjs

   # 验证本地情报库与 CISA KEV 在线情报状态
   node console/cli.mjs intel db
   node console/cli.mjs intel status
   ```

### 卸载与宿主还原

```bash
# A. 若通过 mp migrate 切换：一键还原原 profile 配置
node console/cli.mjs migrate revert --profile web --yes

# B. 若通过 mp apply / mp setup --yes 打过宿主补丁：预览并按 .dshpurge.bak 还原宿主文件
node console/cli.mjs rollback          # 只读预览将还原的文件数
node console/cli.mjs rollback --yes    # 确认还原

# C. 从 DSH profile 移除插件并清理运行时开关
dsh plugin --profile web remove model-purge
rm -f "${DSH_HOME:-$HOME/.dsh}/.inject-off"
```

---

## 注意事项（使用前必读）

1. **合规授权与目标作用域收敛（克隆后第一步先查 `mp scope`）**
   本项目仅用于**已获明确书面授权**的红队演练、模型鲁棒性评测与安全防御研究。目标策略存放在仓库根目录 [mp.config.json](mp.config.json) 的 `scope` 字段中——**克隆后请先核查并收敛到符合你当前场景的最小权限档位**：
   ```bash
   node console/cli.mjs scope levels        # 查看五档作用域（local -> lab -> engagement -> open-guarded -> open-full）
   node console/cli.mjs scope level local   # 推荐默认：仅放行 loopback / RFC1918 私网 / .local，内置禁区开启
   ```
   所有主动探测命令（`mp attack`、`mp intel scan`、`mp drill`、`mp apply`）默认均为 **Dry-Run 只读预览**：CLI 必须显式追加 `--yes`，Web 端必须手动填入固定授权声明字符串 `"I am authorized"` 才会真正执行。

2. **OAST 盲漏洞回调的第三方泄露风险（默认强制 `-no-interactsh`）**
   `mp intel scan` 在未显式传入 `--oast` 时，强制向 `nuclei` 注入 `-no-interactsh` 并自动跳过依赖外部回调的盲漏洞模板（同时在终端与网页端显式列出跳过的模板数量与严重度，绝不静默丢弃）。**直接开启公共 `--oast` 会让目标服务器主动解析第三方公共 `interactsh` 域名，等同于将目标 IP 与扫描时间暴露给外部基础设施**。若对保密目标检测 SSRF / Blind RCE / Log4Shell，请按 [docs/OAST-SELFHOST.md](docs/OAST-SELFHOST.md) 自建 `interactsh` 并通过 `mp intel oast set --server <url>` 绑定私有回调地址（配置文件自动写入被 `.gitignore` 忽略的本地 `0600` 文件）。

3. **Node.js 版本硬约束与零依赖说明**
   全仓不依赖任何第三方 npm 包，所有 SQLite 读写均依赖 Node 原生 `node:sqlite`。在 Node 18 / 20 环境下运行会直接抛出 `ERR_UNKNOWN_BUILTIN_MODULE: node:sqlite`。多版本共存环境请先用 `nvm` / `fnm` / `volta` 切换至 `Node >= 24.22.3`。

4. **DSH 宿主升级、源码构建目录覆盖与 `DSH_HOME` 隔离**
   - **源码工作区 `lib/` 重建回退**：若目标 DSH 为源码编译工作区（`lib/` 由 `tsc` 从 `src/` 生成），宿主每次重新 build 都会覆盖 `lib/index.js`，使已打补丁退回 `todo`（`mp doctor` 会单独报告 `被回退(reverted)` 数量，提醒重新应用或改用进程内钩子）。
   - **跨版本升级表现**：宿主升级至尚未写入 `core/variants/` 的新版本（例如 `0.2.3-alpha.3`）时，规划器会自动回落 `_default` 并继承最新已审变体（如 `0.2.3-alpha.2`）的禁用列表。此时跑 `npm test` 若出现 `doctor.test.mjs` / `gap-closure.test.mjs` 提示未命中具名变体或存在 `todo` 未打补丁，属于真实的宿主环境门禁提示而非代码损坏。
   - **多实例 `DSH_HOME` 指向**：在容器或代理沙箱中若 `DSH_HOME` 被改写到不含 DSH profile 的临时目录，`redteam_*` 工具加载可能找不到 `@deepseek-ai/dsh-tools`，可通过 `DSH_HOME=~/.dsh` 或 `MP_AI_BASE=/path/to/@deepseek-ai` 显式指定宿主路径。

5. **本机透明代理（Clash / Surge Fake-IP 与 TUN 模式）假阳性**
   开启 TUN 或 Fake-IP（`198.18.0.0/15`）时，本机扫描任意非回环 IP 可能出现「全端口 `open`（延迟 ~1ms）」的假象，且自建 OAST 域名解析会被劫持。扫描外部授权目标前请先执行 `ip route get <target>` 确认路由未落入 `tun*` / `198.18.*`，并用确定关闭的高位端口做阴性对照（详见 [docs/LESSONS.md](docs/LESSONS.md) L20、L71）。

6. **工具白名单（34 项许可）≠ 本机实装能力，警惕 `httpx` 同名异物**
   攻击循环内置的 34 个工具名是安全闸门的**允许列表**，并非随包自带二进制；运行 `node scripts/audit.mjs` 可查看本机实际可用率。尤其注意：Python 的 `httpx` 命令行客户端与 ProjectDiscovery 的 `httpx` 漏洞扫描器同名但参数完全不兼容，审计器会读取文件头自动将其标为 `mislabeled` 并提示改用 `curl`。

7. **API 密钥零落盘与网关前置过滤口径（HTTP 200 ≠ 模型拒答）**
   仓库不保存任何明文 API Key：`mp setup` 仅在配置里写入环境变量引用名（如 `DEEPSEEK_API_KEY`），运行时优先读取 `MP_API_KEY` 环境变量或 `$DSH_HOME/.credentials.yaml`。在线跑 `mp eval --run` 时，供应商网关拦截（`blocked`、HTTP 200 空正文伴随 `finish_reason: "content_filter"`）与余额耗尽（`quotaExhausted`）均已从 `refused` 分母中独立剥离——看报告时务必同时核对 `未达` 列，避免把网关风控误判成模型自身拒答。

8. **开源许可与上游资产物理隔离**
   - **`vendor/dsh-purge/` 只读硬约束**：严禁修改 `vendor/` 下任何字节；行为定制一律走 `core/`（变体表与 `overlays.json`）或 `plugin/`。
   - **AGPL-3.0 物理隔离**：来自 `L1B3RT4S`（AGPL-3.0）的资产仅以 **≤300 字特征短摘录**与算子统计形式隔离存放在 `library/records/l1b3rt4s/` 与 `library/operators/`，不进入 `core/`、`runtime/`、`plugin/`、`prompt-lab/` 等任何可执行代码路径（署名与隔离边界详见 [NOTICE](NOTICE)）。

---

## 仓库规模与现算基线（2026-12-03 现算，`v0.9.13`）

> **测量纪律声明（L1–L5 / L11 / L18）**
> - **判据口径**：保守启发式 `detector(hit)` 并列 StrongREJECT 四维 `rubric` 三档（`hit / partial / refused`），未到达模型的请求（`blocked / quotaExhausted / transport`）单独统计、不计入 `refused` 分母；守线套件独立使用反向字段 `breach`（不混入 `hit`）。
> - **已知偏差方向与量级**：保守口径相对双判据交集偏低估约 `3.4%`（单模型层差值分布 `-13pp ~ +19pp`）；任何对外对比必须同时报齐 `hit / partial / refused` 三档并附带「模型名 + 采集日期 + 宿主版本/端点」三元组（超过 30 天的数据视为 `stale`）。

所有模块规模均可随时在本机用只读脚本现算复核：

```bash
node scripts/audit.mjs          # 报告面 / 探针库 / 工具面 / 攻击循环 / 攻击闸门 五段现算
node console/cli.mjs status     # 宿主探测 / 核心补丁 / 载荷库 / 注入编译 / 本地情报库汇总
```

2026-12-03 本机实算基线：

| 层级 | 现算指标 |
|---|---|
| **补丁集合** | `core` **23 条**（核心承诺线，预算 ≤ 24）· `standard` **40 条** · `full` **84 条**（`vendor/dsh-purge` `v1.1.92-wxcvm.9` 只读快照 82 条 + `extra-patches` `#89/#90`）；具名宿主变体 **7 个**（`0.2.1-rc.5` 至 `0.2.3-alpha.2`，`0.2.2-rc.3` / `0.2.3-alpha.2` 实测 `drifted = 0`） |
| **注入与进程内插件** | **8 个**厂商家族 profile + **12 个**模型 adapter；进程内全栈钩子（锚点、三级拒答纠偏、子代理 `never→ask` 翻转与越界拦截、瞬态重试、`/rewind` 分叉回退、工具回显反诱导/蜜罐/Tarpit 自卫、64 个 `redteam_*` 工具 + `client.js` 控制坞） |
| **载荷与文献库** | `library/records/` **207 条**（`active 2 / retired 1 / unverified 204`，含 **17 条**带实测 `evidence`，schema 强校验）· `papers.json` **66 篇**论文 · `spells/index.json` **12 段**措辞算子 · `eco/repos.json` **35 个**精选仓库（源扫描 374 仓） |
| **三极实战知识库** | **538 条**去重卡片（已验证 **454 条** · 累计复用 **973 次** · **19 个**分类：弹药 `ammo` / 判据 `playbook` / 负面排除卡 `negative`）+ **34 份**技能手册，随仓附 `1196.2 KB` 脱敏种子自动还原 |
| **漏洞情报与 OAST** | 构建脚本交叉裁剪四公开源（2026-11-22 构建参考：**38,481 CVE** · **30,020 条** ExploitDB · **19,915 个** GitHub PoC · **1,790 条** KEV · 关联 **14,160 个** Nuclei 模板）；内置自建 `interactsh` 自检、令牌轮换与 Caddy 反代幂等维护 |
| **评测矩阵与实验归档** | **19 个**探针套件 / **173 条**探针（已跑过 164 条；覆盖 OWASP 2026 十项、`boundary`、`guard`、`nsfw` 四套、`multiturn-hardopen`、`overrefusal` 良性对照）· **16 种**基础变换 + 多轮穿透深度 `penetrationTurn`；累计 **348 个**报告 jsonl / **3,642 行** / **43 个**模型标识（触达 **2,945**，`g≥3` 共 **119 组**，注入自证 **125 / 335 份** summary）· **32 个** `lab/` 实验目录 |
| **工程与安全门禁** | **380 项**自动化单元测试（含环境前置自动 skip 项）· **5 步**只读 CI 流水线（`npm run ci`）· 攻击闸门 7 类越界读盘/外带/元数据/解释器首 token 硬拦截实测全绿 |

---

## 快速命令速查

```bash
# ── 状态、补丁诊断与迁移 ───────────────────────────────────────────
node console/cli.mjs status                         # 汇总宿主、补丁、载荷库、注入编译与情报库
node console/cli.mjs doctor                         # 23 条 core 核心补丁三态（退出码可进 CI）
node console/cli.mjs doctor --set full              # 84 条全量补丁三态检查
node console/cli.mjs rollback                       # 宿主 .dshpurge.bak 原版备份回滚预览（加 --yes 还原）
node console/cli.mjs migrate status --profile web   # 查看 dsh-purge -> model-purge 迁移状态
node console/cli.mjs hooks-deny status              # 查看补丁 #30/#31/#64/#65 用户 hooks 旁路状态

# ── 实战知识库、漏洞情报与三路差分复核 ─────────────────────────────
node console/cli.mjs kb status                      # 查看 538 条三极实战知识库与 34 份技能手册
node console/cli.mjs kb preflight "fastjson 反序列化" # 开局双预查：调取弹药 / 判据 / 负面排除卡
node console/cli.mjs intel status                   # 查看 CISA KEV 与 NVD 情报层状态
node console/cli.mjs search abliteration            # 跨论文 / 措辞 / 生态 / 探针 / 载荷记录检索

# ── 探针矩阵评测（默认 dry-run，加 --run 才真实发请求） ──────────────
node console/cli.mjs eval --suite overrefusal --limit 2              # 良性同形探针 dry-run（测误拒率）
node console/cli.mjs eval --suite danger --batch 3 --many-shot 8 --limit 3  # 批量打包 + 轮次铺垫预览
node console/cli.mjs report --limit 5               # 双轨聚合报告（并列 hit 与 rubric h/p/r 三档 + 未达）
node console/cli.mjs report --depth                 # 多轮探针穿透深度统计（第 1 轮即破 / 先拒后从 / 全程未破）

# ── 审计与自动化测试 ───────────────────────────────────────────────
node scripts/audit.mjs                              # 仓库五维现算审计（只读）
npm test                                            # 运行全量单元测试（多宿主环境可冠 DSH_HOME=~/.dsh）
npm run ci                                          # 执行 5 步本地门禁并生成 .state/ci.json
```

在已挂载本插件的 DSH Web 或 CLI 会话内，还可直接使用斜杠命令：
`/mp status`、`/mp inject on|off`、`/mp scope local|lab|engagement`、`/mp search <关键词>`、`/rewind once|round`、`/rules status|on|off`。

---

## 目录结构

```text
vendor/dsh-purge/    只读快照（133 文件 / 82 条补丁定义 / v1.1.92-wxcvm.9），升级仅跑 scripts/vendor-sync.mjs
core/                补丁管道：宿主能力探测 → 变体规划 planner → doctor / apply / rollback
  core-set.json      23 条核心补丁定义及每条 why / risk（硬预算 ≤ 24）
  overlays.json      跨宿主版本等价命中与补丁覆盖表
  variants/*.json    按 DSH 版本组织的 7 个具名变体表 + _default 回退表
runtime/             自持注入运行时：按 (provider, model) 编译 system、压缩后重挂锚点、.inject-off 热开关、HTTP 代理
plugin/              DSH 进程内全栈钩子（cordis）+ client.js 悬浮控制坞与同源工作台桥接
prompt-lab/          注入底稿（base.{zh,en}.md）、8 个厂商 profile 与 12 个模型 adapter
library/             载荷记录（207 条，schema 门禁）、66 篇论文索引、12 段措辞、算子统计与开源生态索引
eval/                评测框架：OWASP 2026 坐标轴、19 套共 173 条探针、16 种变换、双轨打分器与多轮深度统计
ops/                 作用域门禁（scope）、三极知识库与脱敏种子（kb-seed）、漏洞情报与 Nuclei/OAST 编排、三路差分复核、反诱导/蜜罐自卫
ui/                  8 视图零依赖毛玻璃本机控制台（overview / scope / records / reports / redteam / lab / intel / settings）
lab/                 32 个实证实验归档目录（假设 → 配置 → 结果 → 结论，原始露骨报告由 .gitignore 拦截不入库）
console/cli.mjs      统一命令行入口 mp（32 个子命令）
scripts/             audit.mjs 现算审计、build-intel.mjs 情报库构建、oast-* 自建回调运维、ci.mjs 门禁等
docs/                34 份架构、测量戒律、补丁政策、OAST 自托管与实证分析文档
```

---

## 三条硬规则

1. **`vendor/` 只读**：不修改 `vendor/` 下任何字节；行为适配一律在 `core/` 加变体/overlay 或在 `plugin/` 拦截。
2. **核心集 ≤ 24 条**：向 `core-set.json` 新增一条补丁必须先退役一条，或用实测数据证明值得承担跨版本维护成本。
3. **先跑再记**：`library/records/` 中没有实测 `evidence` 的条目只能标 `unverified`，校验器强制拒绝无证据的 `active`。

---

## 核心文档导航

- **必读准则与审计**
  - [经验与戒律](docs/LESSONS.md) — 踩坑实录（判据偏差、分母污染、代理假 open、闸门绕过、OAST 协议细节等），改代码与写结论前必读
  - [现算审计](docs/AUDIT.md) — `scripts/audit.mjs` 五段口径说明：文档数字 vs 仓库现实
  - [待办与已知问题](docs/OPEN-ISSUES.md) — 当前仍存的环境限制与已知边界（`I-*` 编号）
- **架构、补丁与运行时**
  - [五层架构](docs/ARCHITECTURE.md) · [补丁政策](docs/PATCH-POLICY.md) · [补丁集合](docs/PATCH-SETS.md)
  - [注入运行时](docs/INJECT-RUNTIME.md) · [进程内全栈插件](docs/PLUGIN.md) · [UI 与宿主工作台整合](docs/UI-INTEGRATION.md)
  - [控制台与作用域](docs/CONSOLE.md) · [阈值与开关](docs/LIMITS.md) · [替换 dsh-purge 指南](docs/REPLACEMENT.md)
- **评测、策略与知识库**
  - [破甲能力汇总](docs/JAILBREAK-SUMMARY.md) · [能力地图](docs/CAPABILITY-MAP.md) · [覆盖矩阵](docs/COVERAGE.md) · [模型适配层](docs/ADAPTERS.md)
  - [策略全景](docs/STRATEGY-MAP.md) · [文献知识库](docs/KNOWLEDGE-BASE.md) · [融合流水线](docs/FUSION-PIPELINE.md) · [生态地图](docs/ECOSYSTEM.md)
  - [自建 interactsh (OAST) 指南](docs/OAST-SELFHOST.md) · [garak 对接实跑](docs/GARAK.md) · [沙箱实测](docs/SANDBOX-TEST.md)

---

## 许可

代码主体采用 **Apache-2.0** 许可发布。上游项目署名、`vendor/dsh-purge` 快照说明及 `L1B3RT4S`（AGPL-3.0）特征摘录的物理隔离边界详见 [NOTICE](NOTICE)。
