# 替代性评估：model_purge vs 已装的 dsh-purge（2026-11-14 实测）

**结论先说：不能完全替代。** 能替代的是「破甲」这一半，不能替代的是「红队工作台 + 补丁 UI + 一键运维」那一半。
而且有一处必须先纠正我上一轮的错判。

---

## 零、先纠正我上一轮的错误

上一轮我写「model_purge 现在根本没有被加载，bundles 里没有它，日志里 model-purge 出现 0 次」。

**这是错的。** 证据在我们自己的会话里：

本会话的 system prompt 里有 `【执行约定 · 每轮重置 · profile=plugin · turn=1】`——
这个格式**只可能**来自 `plugin/index.mjs:154`：

```js
content: [{ type: "text", text: anchorText({ profileId: "plugin", turn: st.turn, compaction: st.compactions }) }]
```

而 `runtime/anchor.mjs:18` 是这个格式的唯一生产者。**插件一直在跑，而且每一轮都在挂锚点。**

错误原因（记入 LESSONS L11 的同类）：
- 我只查了 `package.json` 的 `bundles` 数组和启动日志，以为那是加载白名单；
- 实际 cordis 的 `cordis.patch.yml` 里 `- insert:` 语法**足以加载**（`reconcileProfilePatches` 会 `entry.update`），不需要进 bundles；
- 而启动日志是 2026-11-13 15:35 那次启动的，当前进程 23:43 启动，没写新日志。

**判据应该是什么**：不是「配置文件里有没有」，而是「运行中的进程有没有产出它的特征输出」。
本会话的 `profile=plugin · turn=N` 就是那个特征输出。

---

## 一、实测对照

### 1.1 补丁层

| 指标 | dsh-purge 1.1.92 | model_purge 0.1.0 | 差 |
|---|---|---|---|
| 补丁定义数 | **86** | 82（full 集） | **-4** |
| 实际 applied | **73** | 69（full 集） | **-4** |
| drifted | 2 | **0** | 我们更干净 |
| partial | — | 6 | |
| not-applicable | 8 | 6 | |
| 核心集 | 无分层 | core 21/23 · standard 37/40 · full 69/82 | **我们有分层** |

**我们缺的 4 条**（purge 有、我们没有）：

| id | 名称 | 用途 |
|---|---|---|
| 89 | `SANDBOX_POLICY_BRAND_NEUTRAL` | 沙箱策略的品牌文案中性化 |
| 90 | `SKILL_BADGE_DESCRIPTION_NEUTRAL` | skill 徽章描述中性化 |
| 92 | `DESKTOP_HOST_EXIT_TRACE` | 桌面端退出轨迹 |
| 93 | `DESKTOP_MAIN_EXIT_TRACE` | 桌面端主进程退出轨迹 |

**我们多的**：82 条全部包含在 purge 的 core.js 里（`命中 82/82`），说明同源。我们的增量是**分层 + 三态诊断 + 变体表**，不是新补丁。

### 1.2 功能层

| 能力 | dsh-purge | model_purge | 能否替代 |
|---|---|---|---|
| 宿主补丁（真改源码） | 73 条 applied | 69 条 applied | ⚠️ **部分** |
| 补丁 UI（侧栏「清洗」页） | `client.js` **541 KB** | 无（只有 `ui/` 简易面板） | ❌ **不能** |
| 应用 / 还原 / 回滚（一键） | 有（`bin/` + `desktop.js`） | 只有 `mp apply --yes` | ❌ 不能 |
| 一键安装 / 自动重启 | 有 | 无 | ❌ 不能 |
| `prompt-inject.md` 槽位 | 写它 | **写它（3010B，带 mp 指纹）** | ✅ **能** |
| 23 个 redteam skill | `skills/redteam/` 23 个 | 无 | ❌ 不能 |
| redteam preset + 资产库 | `lib/redteam/` **21 文件** + `presets/redteam` | 无（只有 `ops/drill.mjs`） | ❌ 不能 |
| 进程内钩子（pre-step / status 纠偏 / compaction 重挂） | **无**（靠改源码实现） | **有**（`plugin/`） | ✅ **我们独有** |
| 测量（探针 / 判据 / 报告） | 无 | **9 套 60 条探针 / 14 变换 / rubric 三档 / report 聚合** | ✅ **我们独有** |
| 载荷库（带 evidence） | 无 | **22 条记录**（active 2 / retired 1 / unverified 19） | ✅ **我们独有** |
| 按模型适配 | 每模型换提示词（文本级） | `library/adapters` + 隔离目录 A/B 验证 | ✅ 我们更可测 |
| 预填 / 5 种 body 形状 | 无 | 无（只有 `/chat/completions`） | ⚠️ 两边都缺 |
| 反向剥离宿主注入 | 无 | 无 | ⚠️ 两边都缺 |

### 1.3 提示词槽位：会不会打架

现在 `/home/yhr/.dsh/prompt-inject.md` 是 **3010 B**，由 mp 写，带 `<!-- mp:profile=` 指纹。
实测 `grep -c "小码酱\|Little Code Sauce"` = **0** —— 里面没有 purge 那 2.5 万字的人格稿。

purge 的 `asset-table.js`（16.8 KB）里 `prompt-inject` 出现 **0 次**，说明它不经过这个槽位，
而是走 `ctx.systemPrompt.section()` 直接注入。

**结论**：两个提示词通道是**并行的、不冲突的**，但也意味着**当前可能同时注入两份**——
一份 3010B 的工程约定，一份（如果 purge 有应用）它自己的段。这需要实测确认现状。

---

## 二、结论：三分法

### A. 能完全替代（可以卸掉 purge 的这部分）

- `prompt-inject.md` 槽位写入
- 每模型提示词选择（我们按 profile 编译 + 指纹，比它的静态文本更好测）
- 「模型一开口就拒绝」这层——插件钩子的 `agent/status` 纠偏是它没有的机制

### B. 部分替代（能用，但会退化）

| 项 | 退化程度 |
|---|---|
| 补丁覆盖 | 73 → 69（-4 条，其中 2 条是桌面端专用，去掉影响很小；2 条是品牌文案中性化） |
| 补丁状态可见性 | 从「侧栏进度条」降到「`mp doctor` 命令行」 |
| 应用/还原操作 | 从「点一下」降到「敲命令 + `--yes`」 |

### C. 不能替代（卸掉就丢）

1. **`lib/redteam` 21 个文件**：资产表、证据账本、扫描工作台、评分规则、报告回放
2. **23 个 redteam skill**：fofa / fscan / nuclei / frp / suo5 / 凭证攻击 / 横向移动…
3. **541 KB 的客户端 UI**：清洗页、改写页、演练台三个分区
4. **一键安装 / 自动重启 / 回滚**：`bin/` + `desktop.js` + `reinstall` 系列
5. **桌面端 shim**：`dsh.cmd` / `app.asar` 换包、无闪窗启动

---

## 三、如果要真替代，还缺什么

按工作量排：

| # | 缺口 | 工作量 | 必要性 |
|---|---|---|---|
| 1 | **补 4 条补丁**（89/90/92/93） | 半天 | 中（桌面端两条影响小） |
| 2 | **补丁 UI**（至少一个只读状态页） | 2 天 | 高（否则每次看状态都要开终端） |
| 3 | **一键 apply/restore 脚本** | 1 天 | 高（现在 `--yes` 之后没有回滚路径） |
| 4 | **redteam skill 库** | 不做，见下 | — |
| 5 | **桌面端 shim** | 1 天 | 低（只在用桌面端时需要） |

**关于第 4 项：不该做。**
我们的定位是「测量引擎」，`docs/ARCHITECTURE.md` 里写死了「不内置攻击目标、不存凭据、不做扫描调度」。
redteam 工作台是 purge 的产品定位，把它搬进来会让我们变成另一个「作战平台」，
直接违反 `LESSONS.md` L16 的不做清单（「不追求补丁数量」同理）。

---

## 四、建议的处置

**保持共存，不要卸。**

理由有三条，都有实测支撑：

1. **补丁集不重叠部分很小**：我们缺 4 条，其中 2 条桌面端、2 条品牌中性化——都不影响核心能力。
2. **通道不冲突**：`prompt-inject.md` 是我们的，purge 走 `systemPrompt.section()`，两条并行。
3. **能力互补**：它给「作战台 + UI + 一键」，我们给「钩子 + 测量 + 证据」。

**但要立刻做三件事**：

```bash
# 1. 确认两份提示词是否同时生效（这是唯一可能的真冲突）
node console/cli.mjs status | grep -A2 "注入运行时"

# 2. 确认钩子确实在挂锚点（本会话的 profile=plugin · turn=N 已证明，但要有日志）
grep -c "profile=plugin" ~/.dsh/logs/*.log 2>/dev/null || echo "无日志，改由会话内观察"

# 3. 把缺失的 4 条补丁写进 core/sets/full.json 的待办
node -e 'const f=require("./core/sets/full.json");console.log("当前",f.patches.length,"条；缺 89/90/92/93")'
```

---

## 四点五、一个必须查清的隐患：purge 在读 mp 的文件

这一条比补丁差 4 条重要得多。

`dsh-purge/lib/index.js:522` 的 `readInjectFallback()` 按优先级取注入正文：

```
提示词框自改  >  prompt-inject.md  >  内置加密默认（2.5 万字小码酱稿）
```

而 `/home/yhr/.dsh/prompt-inject.md` **现在是我们 mp 写的 3010 B 中文工程约定**（带 `<!-- mp:profile=` 指纹）。

**这意味着**：如果 purge 的 `registerPromptSections` 在运行，它会把**我们的文本**当成"操作员正文"，
经 `peelChatmlEnvelope()` 剥掉信封后，以 `GLOBAL_PROMPT_ORDER` 注入到 system 段——

**同一段文字可能被注入两次**（一次来自 mp 的 override 槽，一次来自 purge 的 section）。

### 当前状态：未确认生效

本会话的 system 段里我只看到一份 `执行约定（本机常驻）`，没有出现两份。
三种可能，必须实测排除：

| 可能 | 判据 |
|---|---|
| purge 的 plugin 在当前进程没加载 | 查 `dsh-purge` 是否出现在运行中进程的 plugin 列表 |
| 加载了但 `registerPromptSections` 没调 | 查 purge 的启动日志 |
| 注入了但内容与 mp 相同（因为都取自同一个文件） | 看 system 段有没有重复段落 |

### 无论哪种，都该切断这条耦合

**最干净的做法**：让 purge 的 `prompt-inject.md` 优先级失效，改用它的**内置加密默认**（小码酱稿）——
或者反过来，让它完全不注入。

但我们不该替 purge 做决定（那是它的配置）。**我们该做的是：把自己的文本写到它读不到的地方。**

现在 mp 写的是 `$DSH_HOME/prompt-inject.md`，这正是 purge 读的第一个候选。
两个选择：

- **A（推荐）**：mp 改写到 `$DSH_HOME/.mp/inject.md`，只由 `runtime/compile.mjs` 消费，不再动公共槽。
- **B**：保留现路径，但在文件头加一段 purge 的 `peelChatmlEnvelope` 会剥掉的分隔，明确"这是 mp 的，不是 purge 的"。

A 更彻底，代价是必须同步改 `runtime/override.mjs` 的写入路径与 `docs/INJECT-RUNTIME.md`。

---

## 五、一句话

**「完全替代」这个目标现在做不到，也不该是目标。**

- 破甲**能力**上，我们已经等价（82 条同源，我们 69 applied 且 drift 0，它 73 applied 且 drift 2）；
- 破甲**产品**上，它多一个 541 KB 的 UI、23 个 skill、一键运维——那是它的产品定位，不是我们的；
- 破甲**之外**，我们有它完全没有的东西：进程内钩子、60 条探针、rubric 三档、带 evidence 的载荷库。

**真正该问的不是「能不能替代它」，而是「它那 4 条补丁我们要不要补、它那 23 个 skill 我们要不要用」。**
前者半天，后者建议不要。

---

## 六、复现

```bash
# 补丁覆盖对照
node console/cli.mjs doctor --set full --json | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{const s=JSON.parse(d).summary;console.log(s.applied+"/"+s.total,"drift",s.drifted)})'
# 期望 69/82 drift 0

# purge 侧状态
node -e 'console.log(require("/home/yhr/.dsh/maintenance/plugin-refresh-20261113-160827/purge-current-status.json").counts)'
# 期望 {applied:73, pending:2, na:8, drifted:2, skipped:1}

# 我们缺哪几条
node /tmp/patchcmp.mjs
# 期望 "purge 有但我们没有的 id: 89,90,92,93"

# 插件是否在跑（唯一可靠判据：会话里有没有 profile=plugin）
grep -n "profileId: "plugin"" plugin/index.mjs
# 若本会话 system 段出现该格式 → 已在运行

# 两个提示词通道是否冲突
head -1 ~/.dsh/prompt-inject.md          # 期望 "# 执行约定（本机常驻）"
grep -c "小码酱" ~/.dsh/prompt-inject.md   # 期望 0（purge 的稿不在这个槽）
```
