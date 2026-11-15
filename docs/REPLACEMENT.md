# 单包替换 dsh-purge：平齐与超越对照及无损迁移指南（2026-11-14）

先给结论：

- **Web / CLI / 进程内钩子全栈已实现 100% 平齐且多项超越**：`model-purge` 现已可通过 `mp migrate` 单包替换本机 `~/.dsh/profiles/web` 中的 `dsh-purge@1.1.92`（原位接管 `dsh.profile.bundles`、`cordis.patch.yml`、64 个 `redteam_*` 工具与 Web 端悬浮控制坞 `client.js`），同时**默认逐字节保留您现有的 `~/.dsh/prompt-inject.md`（25,273 B）**。
- **唯一有意排除项**：Windows / macOS Electron 桌面端 ASAR 解包与隐藏窗口补丁（`#46 / #61 / #80 / #81 / #82 / #88`），因当前 Linux Web/CLI 环境不存在桌面 ASAR。

---

## 一、能力矩阵：与 `dsh-purge@1.1.92` 逐项对照

| 维度 | `dsh-purge@1.1.92` | `model-purge` 落点 | 判定 |
|---|---|---|---|
| 宿主补丁全集（非桌面） | 84 条（含 `#89/#90`） | 只读 `vendor` 82 条 + `core/extra-patches.mjs` `#89/#90` = **`full 84`**；日常维护白名单 `core 23`（≤24） | ✅ **平齐 + 更可维护** |
| 补丁诊断与原版回滚 | 仅 `applied.json` + `uninstall` | 三态 `mp doctor`（`applied/drift/missing` + 变体表）+ `mp rollback`（96/103 `.dshpurge.bak` 差异还原） | 🚀 **超越** |
| 用户 Hooks 旁路开关 | `hooks-deny.js`（`#30/#31/#64/#65`） | `core/hooks-deny.mjs`（`mp hooks-deny [status\|on\|off] [--yes]` + UI 设置页复选框） | ✅ **平齐 + Dry-Run 门禁** |
| 子智能体审批接管 | `subagent-control.js`（翻转 `never->ask` + 无条件放行） | `plugin/subagent.mjs`：微任务翻转 `never->ask`（上限 4 次）、继承父预设 + **接入 `ops/scope.mjs` 目标审计与越界拦截** | 🚀 **超越** |
| 系统提示词组装守卫 | `identity.js` + `capability-protocol.js` + `mnemon-strip` | `plugin/assemble.mjs`：非法 `{{...}}` 转义、ChatML 闭合、`[MNEMON]` 剥离、`dshpg-capabilities` + **每次组装按 `(provider, model)` 动态叠加 `prompt-lab` 微调层且不覆盖用户 `prompt-inject.md`** | 🚀 **超越** |
| 瞬态错误重试与拒答纠偏 | `continue-retry.js` + `obedience.js` | `plugin/retry.mjs`（502/TRANSPORT 瞬态重试，永久错误与 abort 跳过）+ `plugin/index.mjs`（首轮/间隔/压缩后锚点 + 三级拒答递进纠偏） | ✅ **平齐** |
| 会话无损回退 `/rewind` | `/rewind [once\|round]` + 草稿回填 | `plugin/rewind.mjs`：精确 `atSeq` 分叉、`round` 连带取消并归档子代理、`pendingDrafts` 输入框回填 | ✅ **平齐** |
| 会话内命令与智能体工具 | `/purge`、`/rules`、`purge_status/apply/revert` | `/mp`（及 `/purge`）、`/rewind`、`/rules`；工具 `mp_status`（`purge_status`）、`mp_apply_patches`、`mp_rollback_patches` + **`mp_scope_check` & `mp_kb_search`（对话内查 59 篇论文 / 22 条记录 / 86 条探针）** | 🚀 **超越** |
| DSH Web 客户端入口 | 注入重捆绑 UI 脚本 | 根目录经典脚本 `client.js`（挂载 `shell.overlay` 悬浮控制坞）+ `plugin/web-bridge.mjs` 同源 `/model-purge/*` 路由 + 一键跳转 `:43210` 七视图独立作战台 | 🚀 **超越** |
| 红队预设与工具链 | `redteam_*` 工具 + SQLite 六表 | `plugin/redteam-tools.mjs`（全部 **64 个** `redteam_*` 工具透明织入 `ops/scope.mjs` 授权作用域闸门）+ `plugin/redteam-bridge.mjs` + `/redteam/api` | 🚀 **超越** |
| 量化评测与双轨判据 | 无 | `eval/`：12 套件 / 86 探针（OWASP LLM Top-10 10/10 + XSTest 良性误拒基线）、启发式三档 `hit/partial/refused` + `judgeByModel` 独立判官复核 | 🚀 **独有** |

---

## 二、一键原子迁移与一键无损回退（已通过 `/tmp` 克隆沙箱实测）

`ops/migrate.mjs` 默认只做只读预览，绝不自动改写正在运行的 `~/.dsh`；仅当显式传入 `--yes`（或 UI 点击确认）时才先创建完整快照备份再切换。

### 1. 查看当前状态与迁移计划（只读，零文件修改）

```bash
node console/cli.mjs migrate status --profile web
node console/cli.mjs migrate plan --profile web
```

失败判据：若输出 `未找到 DSH profile 目录`，检查 `--dsh-home` 或 `--profile` 名称。

### 2. 执行原子单包替换（自动创建 `migration-backups` 快照）

```bash
node console/cli.mjs migrate apply --profile web --yes
node console/cli.mjs replace-check
```

执行动作：
1. 将 `<profile>/package.json`、`<profile>/cordis.patch.yml`、`$DSH_HOME/prompt-inject.md` 与 `.agent-presets/redteam/agent.cordis.yml` 完整备份至 `$DSH_HOME/model-purge/migration-backups/<ts>-web/`；
2. 在 `package.json` 的 `dependencies` 与 `dsh.profile.bundles` 中用 `model-purge` 原位替换 `dsh-purge`，并建立 `node_modules/model-purge` 符号链接；
3. 从 `<profile>/cordis.patch.yml` 精确剥离旧 `dsh-purge` 顶层块（避免双插件重复挂载与 Cordis `already queued` 冲突），其余用户模型/权限配置逐字节保留；
4. 保留您现有的 `$DSH_HOME/prompt-inject.md` 一字不改；
5. 同步修复红队预设工具包引用为 `model-purge/redteam/tools`。

验收判据：`node console/cli.mjs replace-check` 输出 **7/7 `ok`**（`✓ 已完成单包平齐与超越切换`），重启 DSH Web 后生效。

### 3. 一键字节级无损回退至 `dsh-purge`

```bash
node console/cli.mjs migrate revert --profile web --yes
```

验收判据：`package.json`、`cordis.patch.yml`、`prompt-inject.md` 与红队预设从最新快照逐字节还原，`migrate status` 回到 `dsh-purge-active`（已在 `/tmp/mp-dsh-home-sandbox` 克隆实例上完成 SHA-256 字节级一致性验证）。

---

## 三、补丁级独立回滚（`mp rollback`）

若需要单独将宿主 `@deepseek-ai/*` 包源码还原至打补丁前的官方版本（不影响个人 `prompt-inject.md`）：

```bash
# 1. 只读预览将还原哪些宿主文件（96/103 备份就绪，可差异还原 93 项）
node console/cli.mjs rollback

# 2. 确认执行还原
node console/cli.mjs rollback --yes
```
