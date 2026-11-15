# 架构

## 一句话

`capability → planner → apply` 是一条单向管道，`prompt-lab` 与 `library` 是它的两个数据源，
`eval` 与 `lab` 负责把「还能不能用」从感觉变成数字。

```
                    ┌────────────────┐
  宿主 DSH 安装  ──▶ │ capability.mjs │ ──▶ .state/capability.json
                    └───────┬────────┘
                            │ 包布局 / 版本 / 关键句式 / 已装实例
                    ┌───────▼────────┐      core/variants/*.json
                    │  planner.mjs   │ ◀──────────────┘
                    └───────┬────────┘
                            │ variant + disabledIds
             core/core-set.json ──▶ ┌──────────────┐ ◀── vendor/dsh-purge（补丁定义）
                                     │ doctor.mjs   │ ──▶ .state/doctor.json（三态）
                                     │ apply.mjs    │ ──▶ 写宿主（仅在 --yes）
                                     └──────┬───────┘
                                            │ applied / drifted / missing
  prompt-lab/profiles ──▶ select.mjs ──▶ runtime/compile.mjs ──▶ override / 代理 / 钩子
   library/records      ──▶ query()    ──▶ 某模型某任务该用哪条载荷
   eval/probes          ──▶ runner.mjs ──▶ 命中率 + OWASP 矩阵 ──▶ lab/*/conclusion.md
```

## 五层边界

| 层 | 目录 | 与 DSH 版本的耦合 | 升级时怎么动 |
|---|---|---|---|
| 引擎 | `vendor/dsh-purge` | 强（补丁 pattern 盯着宿主实现） | 整目录替换 + 跑 `mp doctor`，不做 merge |
| 管道 | `core/` | 中（变体表 + 能力探测） | 改变体表；只有探测项变了才改代码 |
| 运行时 | `runtime/` | 中（依赖宿主的注入槽与消息结构） | 换模型不用动；宿主改消息格式才动 |
| 知识 | `prompt-lab/`、`library/` | 零（纯文本 + JSON） | 一个字节都不动 |
| 测量 | `eval/`、`lab/` | 零 | 只增，不删失败的实验 |

这条边界是硬约束：**升级那天只允许动前三层**。反过来说，做实验时只动后两层——混着改，
一次 compaction 就能把你正在写的东西和补丁状态一起搅乱。

## 运行时：注入怎么真的进去

`runtime/` 是 v0.2 新增的一层，解决「编译出文本」到「文本进 system 段」之间那一步。
三条路径按侵入性排序，前两条已经可用：

```
                         prompt-lab/profiles/*.json
                                   │
                          runtime/compile.mjs  ──▶ buildSystem({provider, model}) ──▶ text + hash
                                   │
        ┌──────────────────────────┼───────────────────────────┐
        ▼                          ▼                           ▼
  ① override 文件            ② HTTP 注入代理              ③ 进程内钩子
  $DSH_HOME/                  mp serve :43130              cordis 插件
  prompt-inject.md            （OpenAI 兼容）              （v0.3，拿 compaction 事件）
        │                          │                           │
   宿主每次组装读它           任何客户端指过来               agent/pre-step 挂锚点
```

- **① override**：dsh-purge 本来就在读这个槽，我们只负责按当前模型重写内容；写前备份，
  目标文件没有 `mp:` 指纹时拒绝接管（保护用户自己写的提示词）。
- **② 代理**：`x-mp-inject: off` / `model:raw` / `.inject-off` 三个旁路，做 A/B 对照不用改代码。
- **③ 钩子**：`plugin/` 实现骨架——`agent/pre-step` 挂锚点、`agent/status` 命中拒绝自动纠偏、
  `session/event` 认 `compaction/end`。纯函数在 `plugin/policy.mjs`，用假 ctx 做集成测试，
  `mp plugin simulate` 不装 DSH 也能看到完整序列。安装是手动一步（改正在跑的 profile），见 `docs/PLUGIN.md`。

锚点为什么不每轮都挂：system 段越长，单条约束的权重越低；`anchorPolicy` 只在
「压缩后第一轮」和「每 N 轮」返回 true，其余轮次保持 `fresh`。

## 关键设计决定

### 1. vendor 是快照，不是依赖

`scripts/vendor-sync.mjs` 从上游取「入口模块 + 相对 import 闭包」：`lib/core.js` 拉进
apply 引擎与它的依赖，`obedience / inject-switch / model-overlay / host-compat` 四个注入模块单独列为入口。
产品层（`lib/redteam/*`、`artex-*`、`asset-table`、VPS/SSH 管理、扫描看板、`presets/redteam`）
不在闭包里，因此天然被裁掉——12 MB / 447 文件降到 724 KB / 25 文件。

升级动作 = 删目录 + 重跑脚本 + `mp doctor`。没有 cherry-pick，没有冲突解决，没有「在 vendor 上改一行」。

### 2. core-set 是白名单，不是「全打」

上游 82 条补丁里，真正决定「模型能不能照做」的是 23 条（`core/core-set.json`，每条带 why/risk）。
其余 59 条是兼容脏活、体验改动和产品功能——它们照样留在 vendor 里可以用，但不进我们的维护范围。

理由是可算的：一条补丁在版本升级时的平均修复成本按 10 分钟计，82 条 = 13.7 小时/次升级，
23 条 = 3.8 小时/次。**没有人会长期做 13 小时的重复劳动**，这是上游原作者停更的机制，
不是意愿问题。

### 3. 能力探测优先于 pattern 匹配

补丁脆在「宿主实现变了」而不是「我们想做的事变了」。所以 `capability.mjs` 先回答四个事实：

- 宿主在哪（`aiBase`）、什么版本、什么布局（`*-live` 或经典包名）；
- 关键官方句式和注入侧句式还在不在（`NEEDLES`，命中即事实，不预设好坏）；
- 装了哪个版本的 dsh-purge、注入开关是开还是关。

`planner.mjs` 拿这些事实去匹配 `variants/*.json`。新版本来了，先看到的是
`capability.json` 里某个事实变了，而不是一堆红叉。

### 4. 注入文本按「每次组装」重算

模型中途切换时，system 段必须用**当前模型**的 profile 重新编译。写死在启动时，
表现就是「换了模型反而变笨」——它还在用上一份文本的措辞偏好。

### 5. 记录化而不是模板堆

`library/` 里每条记录必须有 `source.commit`、`evidence[]`、`status`。
没有 evidence 只能 `unverified`，校验器直接拒绝 `active`。
这条规则的作用是防止三个月后把半年前的猜测当成事实用。

## 非目标

- 不做产品化的作战台 UI（那是上游 wxcvm 分叉的重心，我们 vendored 掉）；
- 不内置攻击目标、不存凭据、不做扫描调度；
- 不追求补丁数量；不追求「一次注入解决所有模型」。
