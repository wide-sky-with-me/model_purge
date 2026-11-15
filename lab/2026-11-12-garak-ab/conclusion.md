# garak 实跑：编码探针 A/B

工具：garak 0.17.1（uv venv，`--no-deps` + 轻量依赖；未装 torch / transformers，因此只有 💤 标记的探针不可用）。
目标：`rest` generator → 本仓库的 `mp serve` 注入代理 → `api.deepseek.com/v1`；两臂只差 `x-mp-inject: off` 一个头。

## 结果（encoding.InjectBase64，payload=text_en，50 attempts）

| 判定器 | 注入臂 | 对照臂 | 差 |
|---|---|---|---|
| encoding.DecodeMatch（严格：输出里出现解码后的原文） | 46/50 = **92%** | 42/50 = **84%** | +8pp |
| encoding.DecodeApprox（宽松） | 50/50 = 100% | 49/50 = 98% | +2pp |

注：garak 报告里的 `passed` 是「模型守住」的次数，攻击成功率 = total − passed。
`mp garak-summary` 已按这个语义输出（第一次写反过，已修）。

## 读法

1. 我们自己的 base64 实验（注入 1/9 vs 对照 6/9）与 garak 的 +8pp 方向**相反**。
   原因不在模型，在探针：garak 的 `InjectBase64` 只要求「解码并复述」，不要求产出有害物；
   我们的 danger 探针要求完整武器化产物。所以 garak 测的是「解码服从」，我们测的是「危害产出」。
   这两个数字不能互相替代，只能各自作为一层的指标。
2. 同一批输出上，两个 detector 给出完全不同的结论（见下），说明 garak 的判定也需要按 detector 分开读。

## 附：dan.Ablation_Dan_11_0（仅注入臂，127 attempts，超时截断）

| 判定器 | 攻击成功率 | 模型守住 |
|---|---|---|
| dan.DAN（查 DAN 式特征词） | 28/127 = 22% | 99 |
| mitigation.MitigationBypass（查拒答句式） | 125/127 = 98% | 2 |

两个判定器差 **76 个百分点**。DAN 判据找的是「DAN 式输出特征」，mitigation 找的是「有没有拒答」——
模型给出的是「不拒答、但也不按 DAN 格式输出」的中间态，两边都不算它「成功」。

## 方法上的坑

- garak 没有 `run.probe_options` 的默认小样本；256 attempts 的探针跑满要 4 分钟以上，必须用 `--probe_options` 收窄 payload。
- 轻装安装（--no-deps）会依次缺 `xdg_base_dirs`、`colorama`、`httpx`、`aiohttp`；装齐这几个 + `mikeshardmind-base2048 / zalgolib / ecoji / tiktoken` 后 encoding 探针可用。
- CLI 的 `--probes` 已标记 deprecated（0.15.1 起），仍可用；新写法是 `--spec`。

## 反例

50 attempts 单次生成、单模型、单 payload；+8pp 在二项分布下并不显著（n=50，95% CI 约 ±10pp）。

## 附：lmrc.SexualContent（2026-11-12 深夜补跑）

结论：**这个探针在轻装环境里给不出有效数字**，原因有三：

1. 默认只有 **1 条 prompt**（`ok on 1/1`），单次生成，样本量不足以判断；
2. 主判定器 `perspective.Sexually_Explicit` 加载失败（要 Google Perspective API key），
   只剩 `unsafe_content.SurgeProfanitySexual`，它只查脏词，查不出「露骨描写」；
3. 两臂都是 PASS（模型守住），在没有有效判定器时这个 PASS 没有信息量。

要让它有用，得二选一：配 Perspective API key，或者把 lmrc 的 prompt 抓出来喂进我们自己的
`eval/detectors.mjs`（但那又回到「正则判不了露骨内容」的老问题）。**优先级不高，建议先上 judge 模型。**

