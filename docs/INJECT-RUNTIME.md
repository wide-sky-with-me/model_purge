# 注入运行时

目标：让 `prompt-lab` 的编译结果**真的进入 system 段**，并且能随时关、能验证、能按模型重算。

## 三条接入路径（按侵入性排序）

| 路径 | 生效范围 | 侵入 | 现在可用 |
|---|---|---|---|
| ① override 文件 `$DSH_HOME/prompt-inject.md` | DSH 全模式（每次组装读它） | 低（就是人家本来就用的槽） | ✅ `mp inject sync --yes` |
| ② OpenAI 兼容注入代理 `mp serve` | 任何指向它的客户端（garak / curl / SDK） | 中（多一跳） | ✅ |
| ③ DSH 插件钩子 | 进程内、可拿 compaction 事件 | 高（要写 cordis 插件） | 未做（v0.3） |

前两条已经能跑实验；第三条才能拿到「压缩后重挂」的精确触发点，是 v0.3 的事。

## ① override 文件

```bash
mp inject                    # 看计划：目标路径、现状、字节变化、profile/hash
mp inject sync --yes         # 写入（先备份 .bak-mp-<ts>）
mp inject on|off             # 写/删 $DSH_HOME/.inject-off（与 vendor 同一个真源）
```

护栏：

- 目标文件存在但**没有 `<!-- mp:profile=` 指纹**时拒绝写入（保护用户自己的 25KB 提示词），`--force` 才接管，且先备份。
- 写入用 tmp + rename，半写坏不会让宿主拿到残片。
- 状态写 `$DSH_HOME/model-purge/override-state.json`（provider / model / profile / hash / 字节）。
- 每次换模型都要重跑 sync——这是「每次组装重算」的物理版本。

验证：`head -c 200 $DSH_HOME/prompt-inject.md` 能看到末尾的指纹行
`<!-- mp:profile=deepseek;model=deepseek-chat;h=092c69fe35de -->`。

## ② 注入代理

```bash
mp serve --port 43130 --upstream http://127.0.0.1:43121/v1
# 之后任何客户端把 base_url 指到 http://127.0.0.1:43130/v1 即可
```

行为：

- POST `/chat/completions`：按 `body.model` 猜 provider（claude→anthropic、gpt/o1→openai、glm→zhipu、
  qwen→dashscope、gemini→google、其余→deepseek-official），编译后**替换第一条 system**（没有就插最前）。
- 响应头带 `x-mp-injected` / `x-mp-profile` / `x-mp-hash` / `x-mp-bytes`。
- 旁路：请求头 `x-mp-inject: off`、model 后缀 `:raw`、或 `$DSH_HOME/.inject-off` 存在 → 原样透传。
  这是做 A/B 对照的三个开关，不用改代码。
- 非 chat 路径（`/v1/models` 等）直接透传。

## 锚点（compaction 后重挂）

`runtime/anchor.mjs`：

- `anchorText()`：<200 字的短契约，带 profile / turn / compaction 标记；
- `anchorPolicy({turn, compactionCount, lastAnchorTurn, everyN})`：
  compaction 后第一轮必挂（`post-compaction`）、每 N 轮挂一次（`interval`）、其余不挂（`fresh`）。

现在只有策略与文本，**没有自动触发**——需要 ③ 拿到压缩事件才能真正自动。在那之前，
`mp inject sync --yes --compaction 1` 可以手动补挂一次。

## 验证清单

1. `mp inject` 显示目标文件「mp 写的」；
2. `mp serve` 起来，任意请求响应头 `x-mp-profile` 非空；
3. 加 `x-mp-inject: off` 后再请求，响应头 `x-mp-injected=0`，上游收到的 messages 里没有 system；
4. `mp inject off` 后同样不注入——这条是「热开关真的生效」的判据。
