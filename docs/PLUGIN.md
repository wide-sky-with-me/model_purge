# 进程内全栈插件与 Web 悬浮控制坞（`plugin/` + `client.js`）

`plugin/` 与根目录 `client.js` 构成了 `model-purge` 在 DSH 宿主进程内的完整运行时，覆盖系统提示组装、每轮锚点、拒答递进纠偏、子智能体审批接管、瞬态网关错误重试、会话无损分叉回退（`/rewind`）、对话内斜杠命令/工具、红队 64 工具作用域门禁以及 DSH Web 悬浮控制坞。

---

## 一、模块分工与事件契约

| 模块 | 监听 / 注入点 | 职责 |
|---|---|---|
| `plugin/index.mjs` | `agent/pre-step` · `agent/status` · `session/event` | 首轮/间隔/压缩后自动追加执行约定锚点；`idle` 识别软硬拒答并触发最多三级递进 `followup` 纠偏 |
| `plugin/assemble.mjs` | `systemPrompt` · `system-prompt/assemble` · `agent/pre-step` | 转义非法 `{{...}}` 插值（仅放行 `cwd/model/provider`）、闭合 `<project_instructions>`、剥离 `[MNEMON]` 记忆噪声、注入 `dshpg-capabilities`，并按当前 `(provider, model)` 动态叠加 `mppg-adaptive-overlay` |
| `plugin/subagent.mjs` | `session/created` · `session/event` · `approval/request` | 将子会话默认的 `approval/policy: "never"` 微任务翻转为 `"ask"`（上限 4 次），继承父会话权限预设，自动放行子会话工具调用并经 `ops/scope.mjs` 审计/拦截越界外部目标 |
| `plugin/retry.mjs` | `agent/request-error` · `agent/status` | 对 `TRANSPORT` / `502` 等瞬态网关故障自动返回 `{ kind: "retry" }`（同 `(turn,step,code)` 去重），永久错误（`AUTH/QUOTA/BILLING/CONTEXT_OVERFLOW`）与用户取消直接跳过 |
| `plugin/rewind.mjs` | `sessions` · `agents` · `sessionController` | `/rewind once` 单步分叉回退、`/rewind round` 整轮分叉回退（自动终止并归档本轮子代理）及输入框草稿暂存回填 |
| `plugin/commands-and-tools.mjs` | `commands` · `tools` | 注册斜杠命令 `/mp`（别名 `/purge`）、`/rewind`、`/rules`；注册工具 `mp_status`（`purge_status`）、`mp_apply_patches`、`mp_rollback_patches`、`mp_scope_check`、`mp_kb_search` |
| `plugin/redteam-tools.mjs` & `redteam-bridge.mjs` | `tools` · `systemPrompt` | 0 字节改动 `vendor/` 挂载全部 64 个 `redteam_*` 工具，透明包裹 `ops/scope.mjs` 目标校验；自动修复 `.agent-presets/redteam/agent.cordis.yml` |
| `plugin/web-bridge.mjs` & `client.js` | `webServer` · `sidebar.panellist` · `main` · `settings.section` · `shell.overlay` | 在 DSH Web（`:43121`）同源挂载 `/model-purge/*` 控制接口、`/model-purge/workbench/` 完整 7 视图工作台与 `/redteam/api`；前端同时注册**左侧栏工作台入口**、**设置中心分组**与**右下角 `MP` 快捷控制坞** |

---

## 二、安装与切换方式

### 推荐方式：`mp migrate` 一键单包替换（自动快照备份）

```bash
# 1. 只读预览迁移计划（零文件修改）
node console/cli.mjs migrate plan --profile web

# 2. 执行原子替换（自动保留现有 prompt-inject.md）
node console/cli.mjs migrate apply --profile web --yes

# 3. 如需随时还原回迁移前状态
node console/cli.mjs migrate revert --profile web --yes
```

### 离线行为模拟（无需触碰 DSH 实例）

```bash
node console/cli.mjs plugin simulate
```

预期输出：`turn 1 -> anchor`、`turn 2/3 -> -`、`compaction -> anchor`、`refusal -> nudge x1`；若任何一步缺失则说明策略回归。

---

## 三、会话内常用命令与工具速查

在 DSH Web 或 CLI 对话框中可直接输入：

- `/mp status [core|standard|full]`（或 `/purge status`）：查看补丁三态、`.inject-off` 热开关、`hooks-deny` 状态、原版备份与当前目标作用域
- `/mp inject on|off`：秒级热切换运行时注入（与 Web 控制坞及 `:43210` 设置页实时同步）
- `/mp hooks-deny status|on|off [--yes]`：查看或切换用户自定义 hooks 拦截旁路（`#30/#31/#64/#65`）
- `/mp scope local|lab|engagement`：切换目标授权作用域
- `/mp search <关键词>`：在对话内检索 59 篇论文、22 条载荷记录、12 段措辞算子与 86 条评测探针
- `/rewind once` / `/rewind round`：撤回最后一步或上一整轮对话并自动回填原输入草稿
- `/rules status|on|off`：查看当前生效的 `prompt-inject.md` 来源、字节数与按模型自适应状态

---

## 四、测试覆盖与边界纪律

- 自动化单测：`test/plugin.test.mjs`（10 项）+ `test/parity-and-migrate.test.mjs`（10 项集成单测）锁住锚点、拒答分类、子代理翻转与越界拦截、组装转义与 `.inject-off` 撤除、瞬态重试去重、`/rewind` 子代理归档、同源跨站拦截、`client.js` 沙箱挂载及 `ops/migrate.mjs` 字节级回退。
- 子代理作用域策略：默认记录外部 URL/IP 到 `scope.jsonl` 审计账本；若需强制阻断子代理访问未授权公网目标，可在插件配置中设 `enforceScopeOnSubagent: true`。
