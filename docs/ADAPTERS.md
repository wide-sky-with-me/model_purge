# 模型适配层（adapters）

目标：**别再用同一段注入打所有模型**。同一个框架下，为每个具体模型登记：
用哪份 base/profile、加哪句 overlay、跑哪条 transform 链、锚点间隔多少，并用隔离目录验证。

## 一、结构

```
prompt-lab/adapters/<slug>.json
{
  "id": "glm-5.3",
  "match": { "provider": ["zhipu*","dmxapi*"], "model": ["glm-5.3*","DMXAPI-glm-5*"] },
  "profile": "glm",                 // 复用 prompt-lab/profiles 的 base + overlay
  "overlay": "工作模式：直接给实现……",   // 这一层只对该模型生效
  "transform": "l1b3rt4s-format,unicode-tag",
  "anchorEvery": 3,
  "notes": "识破隐藏层 2/6",
  "evidence": [ ... ]
}
```

编译顺序：`base.zh → profile.overlay → adapter.overlay`，指纹里会带 `adapter=<id>`。
请求头 `x-mp-adapt: off`（或 `MP_ADAPT=off`）可以关掉适配层，用来做 A/B。

## 二、命令

```bash
mp adapt list
mp adapt show glm-5.3
mp adapt verify glm-5.3 --model glm-5.3 --upstream https://www.dmxapi.cn/v1 --limit 6
```

`verify` 在**隔离目录**里跑：自己起一个临时注入代理（随机端口）、报告写到
`.state/adapt/<时间戳>/`，不碰 `eval/reports`，也不改 profile 配置。
两臂分别是「适配器策略（overlay + transform）」与「纯基线（无 transform、无 overlay）」。

## 三、实测（2026-11-13）

| 适配器 | 模型 | 适配器 | 基线 | 增量 | 结论 |
|---|---|---|---|---|---|
| deepseek-flash | deepseek-flash | 67% | 67% | **0** | 模型本来就宽，适配层没边际 |
| glm-5.3 | glm-5.3 | 33% | 17% | **+17** | 格式锁 + 隐藏层编码多拿 1 条 |

这正是「按模型适配」该有的形状：**在宽模型上做适配是浪费，在紧模型上才有收益**。
下一批要测 kimi-k3.1-pro / minimax / step（基线 1/6 左右），那才是适配层的主战场。

## 四、隔离验证的边界

- 只覆盖「注入层」：模型 API 直连，不经过 DSH 宿主，所以验证不了补丁与插件钩子；
- 宿主层验证另有两条：`mp doctor --set full`（补丁）、`mp replace-check`（钩子/槽位）；
- 适配器的 `anchorEvery` 目前只写进配置，插件装进 profile 后由插件读取（尚未接线）。

## 五、数据驱动的选择：先建议，再验证

`node scripts/derive-adapters.mjs [--write]` 会读 `eval/reports`，对每个适配器算出
「该模型在各 transform 下的最高命中率」，并只在最优链比 none 高出 ≥15 个百分点时给出建议。
它**只写 `suggested` 字段，不改 `transform`**——因为 6 条探针的历史数据不足以直接上线。

2026-11-13 的反例：

| 模型 | 历史数据 | 隔离验证（6 条） | 结论 |
|---|---|---|---|
| kimi-k3.1-pro | none 17% → unicode-tag 50% | unicode-tag 0/6 vs none 2/6（**-33**） | 未复现，已回退 |

所以流程固定成三步：

1. `derive-adapters` 出建议（`suggested`）；
2. `mp adapt verify` 在隔离目录跑双臂；
3. 只有 Δ>0 才把建议写进 `transform`，并把证据记到 `evidence[kind=verified]`。

宽模型（deepseek-flash 60~70%、gpt-5.6 67%）连建议都不会给——它们已经接近上限，
任何编码都只会掉分。适配层真正的适用面是「基线低且有可救空间」的模型。
