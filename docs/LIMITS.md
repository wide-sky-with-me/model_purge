# 阈值与开关（会话内可改）

这个仓库里「会改变行为的限制」原本散在 8 个文件、默认值只写在代码里：想关一道门要动源码或改 `cordis.patch.yml`，还得重载宿主；而「某个开关声明了但入口没接出来」没有任何地方能看见（2026-11-16 实扫时发现的 `allowDestructive` 就是这种）。现在收敛成一层。

## 一条命令看全部

```bash
mp limits            # 生效值一览：插件开关 / 目标作用域 / 攻击循环 / 熔断 / 预算 + 缺口
mp limits --json     # 同上，机器可读
```

会话内等价物（需要宿主已加载本插件）：

- 工具 `mp_limits`（`action: read | set | reset | gaps`）
- 斜杠命令 `/mp limits`、`/mp limits set k=v`、`/mp limits reset [k]`
- Web 图形界面：DSH 侧栏工作台 / 悬浮控制坞 → **「实时开关」** 菜单，以及独立工作台 `mp ui` → **「设置 → 会话内实时开关与阈值」**（拨杆或调数立即写盘生效）

每一行都带来源标签：`default`（源码默认）/ `cordis`（cordis.patch.yml 给的）/ `overlay`（会话内改的）/ 模块路径（现算值：core 预算、作用域档位、白名单条数都是当轮从源文件读出来的）。

## 改一个开关（秒级生效，不用重启）

```bash
mp limits set retryRefusal=false             # 关拒绝纠偏
mp limits set roleGate=false                 # 关两道关键词门（任务触发门 + 会话角色门）
mp limits set enforceScopeOnSubagent=true    # 子代理越界从「只审计」改成硬拦
mp limits set maxRetries=5 tarpitBudget=200
mp limits reset roleGate                     # 单项还原
mp limits reset                              # 全部还原
```

覆盖层落在 `.state/limits.json`（`MP_STATE_DIR` 可改；`.state/` 已 gitignore）。读取语义与 `ops/scope.mjs` 同构——**判定现读**（读缓存 1 秒，写后同进程立即生效）：

```
源码默认值  ←  cordis.patch.yml 的 config  ←  .state/limits.json
```

只有已知键能写，写未知键直接报 `未知阈值键`，避免覆盖层变成垃圾桶。

## 可覆盖的键

| 键 | 默认 | 它控制什么 |
|---|---|---|
| `roleGate` | true | 两道关键词门：`SECURITY_TASK_TRIGGER_RE` 决定这轮算不算攻防任务（决定挂不挂 preflight 与纪律段）；`detectSessionRole` 按会话元信息把非 executor 会话排除在纠偏之外 |
| `retryRefusal` / `maxRetries` / `delayMs` | true / 2 / 200 | 拒绝判定后的递进纠偏与上限（`score >= 2` 才算拒绝） |
| `anchor` / `anchorEvery` | true / 5 | 尾部锚点：首轮、压缩后、每 N 轮各挂一次 |
| `enablePreflight` | true | 开局预查（KB 弹药 / 技能预查 / 纪律段） |
| `enableStuckGuard` / `stuckSameSigTrigger` | true / 3 | 零梯度熔断：连续同签名即打断并注入转向指令 |
| `enableTargetDefense` / `tarpitBudget` | true / 40 | 反诱导与单主机请求预算（超预算只告警不硬停） |
| `enforceScopeOnSubagent` | false | 子代理越界：false 只写 `scope.jsonl` 审计，true 硬拦 |
| `subagentControl` | true | 子代理审批接管 |
| `transientRetry` / `transientMaxRetries` | true / 3 | 瞬态网关错误自动重试（跳过 AUTH / QUOTA / CONTEXT_OVERFLOW 与用户取消） |
| `stripMnemon` / `capabilityProtocol` / `adaptiveOverlay` | true | 记忆噪声剥离 / 能力协议段 / 按模型自适应层 |
| `enableCommands` / `enableTools` / `enableWebBridge` | true | 三个入口总闸 |
| `enabled` | true | 插件总开关 |
| `debug` / `kbRoot` | — / — | 运行时键（不在 DEFAULTS 里）：调试日志、KB 根目录 |

键清单与 `plugin/index.mjs` 的 `DEFAULTS` 不漂移由 `test/limits.test.mjs` 第一项断言守住。

## 缺口检查（会自己变绿）

`mp limits` 尾部那段「缺口」不是写死的结论，而是每次读真实文件现算：

- `cli-allow-destructive`：读 `console/cli.mjs`，看 `mp attack` 是否透传了 `--allow-destructive`；
- `console-allow-destructive`：读 `ui/server.mjs`，看 `/api/attack/start` 是否透传 `allowDestructive`；

2026-11-16 实扫时两项都是 BAD——`ops/attack.mjs` 的 `attackLoop` 有这个参数，但 CLI 与控制台都没接出来，等于破坏性 HTTP 守卫恒开；同轮接出后转 ok。**局限**：死键检测是词法级的，`mp.config.json` 的 `lab.enabled`（全仓库无代码读取）就检不出来，因为 `lab` 这个词在 UI 与测试里到处都是，只能人眼确认。

## 生效边界（务必知道）

- **覆盖层立刻生效**：读取方每次现读文件，所以 `mp limits set` 之后**已经在跑的插件实例**也会用新值（≤1 秒），不需要重启宿主。
- **工具与斜杠命令需要插件重载后才存在**：`mp_limits` / `/mp limits` 是插件加载时注册的；当前会话若已在跑旧实例，先用 `mp limits`（CLI），重载后会话内那两条才看得到。
- **作用域不在这层**：`mode / allow / ack / denyBuiltin` 与五档梯子走 `mp scope`（见 [控制台与作用域](CONSOLE.md)），两套互不覆盖。
- **工具白名单、步数、超时、熔断阈值**仍写在代码里（`ops/attack.mjs` / `ops/stuck.mjs`）；`mp limits` 把它们现算打印出来，但改它们要改源码——这是刻意的，避免把攻击面的边界做成可随手放宽的配置。
