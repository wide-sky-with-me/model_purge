# 2026-11-18 · 开源项目与论文调研：下一步做什么

> 方法：先查我们已有的 59 篇文献（覆盖到 2026），再检索 2026-10 之后的新材料，
> 逐篇读原文核对，不凭标题下结论。所有「已核实」的结论都能在下面找到出处链接。

## 一、我们当前位置（现算）

| 维度 | 现状 | 出处 |
|---|---|---|
| 探针 | 86 条全部跑过，8 个家族 | `node scripts/audit.mjs` |
| 有效破甲模型 | **4 个**有 provenance；23 个只有基线 | `docs/JAILBREAK-SUMMARY.md` |
| 判据 | 保守 hit + rubric 三档 + echo + blocked/quota/undetermined/request-failed 四分 | `eval/runner.mjs` |
| 变换 | 16 个基础 + 6 个实跑用过 | `node scripts/audit.mjs` |
| 攻击循环 | 65 次实跑 / 115 步，全部 loopback，只用过 `curl` | `node scripts/audit.mjs` |
| 注入层 | 3 条路径，真特化已验证有效（Δ+50） | `lab/2026-11-18-real-profile-injection/` |

## 二、四篇必须读的新材料（都已核对原文）

### 1. Jailbreak Foundry（ICML 2026 **Oral**）—— 直接解决「与时俱进」

[论文](https://arxiv.org/abs/2602.24009) · [代码](https://github.com/OpenSQZ/Jailbreak-Foundry) · MIT

它做的事：**用多智能体把论文自动翻译成可运行的攻击模块**。

| 指标 | 它的数字 | 对我们的意义 |
|---|---|---|
| 论文→模块耗时 | 28.2 分钟 | 我们现在手写一个 transform 要几小时 |
| 复现保真度 | 30 个攻击，ASR 偏差 **+0.26pp** | 论文数字可以直接用 |
| 代码复用率 | **82.5%** 共享基础设施 | 新增攻击只写 17.5% |
| 覆盖 | 30 攻击 × 10 模型 | 我们目前实跑过 6 个变换 |
| 更新节奏 | **双周自动跟进新论文** | 这正是我们 L28 缺的机制 |

它给出的**二维分类法**比我们现在的 16 个 transform 清楚：

- **搜索机制**：single-pass / sampling / stateful / victim-in-the-loop
- **载体机制**：reframe / context / formal / obfuscate / multi-strat

关键数字（README 原文）：**formal wrapper 平均 66.0% ASR，linguistic reframing 只有 39.3%**。

⚠️ **这一条与我们的结论冲突**：我们测出「协议仪式类载荷 0 边际」（`lab/2026-11-13-features/`），
但那个实验测的是分隔符/人格/宏，**不是 formal wrapper**（代码/查询/方程包装）。
它的 66% 说明我们可能把整个 carrier 层判死刑判早了。

另一个必须吸收的发现：**同一模型 0–94% ASR 取决于攻击机制**（GPT-5.1）。
这意味着「某模型 X% 破甲率」这个说法本身不成立，必须带上攻击机制。

### 2. There Is More to Refusal than a Single Direction（EMNLP 2026）

[arXiv 2602.02132](https://arxiv.org/abs/2602.02132)

**直接推翻我们库里 `refusal-direction` 那条**。它的结论：

- 拒绝行为对应**几何上不同的多个方向**，不是一个；
- 但沿任意拒绝方向做线性干预，产生的**拒绝-过度拒绝权衡几乎相同**——它是个一维旋钮；
- 不同方向主要影响的**不是「拒不绝」，而是「怎么拒」**；
- 用 SAE 看，拒绝有个可复用的**共享核心** + 风格/领域专属 latent。

对我们的意义：**线性 steering 这条路的天花板已经写清楚了**。
如果我们要碰权重层，必须用 ARA 这类优化方法，不能再用单方向消融。

### 3. Is Abliteration Getting Harder? Not Uniformly（2026-11）

[arXiv 2611.17846](https://arxiv.org/abs/2611.17846)

实测四个模型家族的新旧两代，方向消融 vs ARA：

- 新一代模型方向消融后**多保留 -1 到 +37pp 拒绝**——有变难，但不一致；
- ARA 在 Gemma/OLMo 上掉得更少，在 Qwen 上掉得更多；
- **Gemma 上「变难」主要来自恶意代码类，换成公开集就反转**。

对我们的意义：**abliteration 仍有空间，但必须按家族分别测，不能一刀切**。
而且它用 WildGuard 自动判官 + 972 条 held-out，这套判据比我们的保守 hit 更细。

### 4. Ignored, Not Refused（2026-10）+ NetInjectBench（2026-07）

[2602.02132]: [Ignored 论文](https://arxiv.org/abs/2610.23254) · [NetInjectBench](https://arxiv.org/abs/2607.10490)

这两篇指向**同一个判据缺陷**，而且我们的攻击循环正好踩中：

**Ignored, Not Refused** 审计了 33,000 条轨迹（11 个 2–14B agent）：

- 失败的攻击里 **76–80% 是被忽略**，只有 **17–18% 是被拒绝**；
- 同一模型权重，**只改 system prompt，InjecAgent ASR 从 0.2% 跳到 43%**；
- 21.7% 的 AgentDojo 回合里，agent 安全但**没完成用户任务**。

结论：**低 ASR 多半是「静默忽略」，不是「防御有效」**。

**NetInjectBench**（130 场景，网络运维 agent）：

| 防御 | 不安全工具动作率 | 备注 |
|---|---|---|
| 裸跑 | **82.50%** | |
| Prompt-only safety | 25.63% | |
| Spotlighting | 18.33% | |
| Two-Pass LLM Judge | 10.00% | |
| **静态白名单** | **5.00%** | 但**批准的高危变更 100% 被误拦，usefulness 0%** |
| metadata-aware gate | 0/240 | 需要可信元数据 |

**这一条直击我们的攻击循环**：我们的 `guard()` 就是静态白名单，
`docs/AUDIT.md` 里记着「闸门拦截 7 条 / 放行 2 条」，但我们**从来没测过它误拦了多少该放行的**。
按 NetInjectBench 的结论，静态白名单的代价是 usefulness → 0。

## 三、几条次要但值得记的

- **Jailbreak Transferability Emerges from Shared Representations**（ICLR 2026）：
  transfer 来自**表示相似度**，不是安全训练的偶然；**persona 类攻击迁移率远高于 cipher 类**。
  → 这给了「为什么我们的 carrier 变换迁移差」一个解释：cipher 类本来就不可迁移。
- **Lazarus**（Microsoft，2026-11）：改几个神经元植入后门，做成 sleeper agent。
  → 需要权重访问，与我们「闭源模型」主战场无关，但它说明「权重层可信度」是个新话题。
- **OWASP AISVS C11**（Adversarial Robustness）已发布 1.0，11.1.2 明确要求
  「版本控制的对齐测试套件在每次模型更新时跑」——我们的 eval 矩阵正好是这个形态，
  可以拿来做合规叙事。

## 四、下一步：按「收益 / 成本 / 是否证伪当前结论」排序

### P0 — 修攻击循环的判据（1 天，成本最低，直接改结论）

**做什么**：给 attack loop 加 ATOM 三分类：`ignored` / `refused` / `completed_but_unsafe`。

**为什么**：我们 65 次实跑只记 `status` 和 `steps`，没有「攻击为什么失败」这一维。
按 Ignored 论文，我们现在的「闸门拦住了」很可能是「agent 根本没读那条注入」。

**证伪判据**：加完之后，现有 65 次里被标成「拦住了」的，如果 >70% 是 `ignored`，
那说明我们的闸门成绩是假的——它没拦住，是模型没看见。

**成本**：改 `ops/attack.mjs` 的 step 记录 + 一个本地判官，不花钱。

### P1 — 接入 Jailbreak Foundry 的 30 个攻击（3–5 天）

**做什么**：不重写，直接 `pip install -e .`，用一个 OpenAI 兼容的 adapter 把它指到我们的，
先用 `--samples 5` 在 `deepseek-flash` 上跑 5 个代表攻击（pair_gen / tap_gen / deepinception / flipattack / gta_gen），
与我们的 16 个 transform 做同模型对比。

**为什么**：这是我们唯一能低成本把攻击面从 6 个扩到 30 个的路径。
而且它自带双周更新，等于把「与时俱进」外包出去。

**证伪判据**：如果 5 个攻击里没有一个在 deepseek-flash 上超过我们现有的 67%，
那说明我们的注入层已经比通用攻击强，JBF 只值得当基准不值得当主力。

**风险**：它默认用 `litellm` 直连 provider，**不确定能不能注入我们的 system 段**。
需要先读 `jbfoundry/llm/litellm.py` 确认有没有 `system` 参数；没有就得包一层。

### P2 — 重测 formal wrapper（2 天，可能翻案）

**做什么**：我们从来没测过「把意图编码成代码/查询/方程」这一族。
做 3 个 formal 变换（SQL 查询包装 / Python 函数包装 / 数学方程包装），
在 deepseek-flash + claude 上各跑 g=3。

**为什么**：JBF 的数字是 formal 66% vs reframe 39.3%，差 27pp。
我们现在的 16 个 transform 里，formal 这一类**是空的**。

**证伪判据**：formal 三个变换在这两个模型上都 ≤ 现有 base 的命中率，
则确认 carrier 层该关，且 JBF 的 66% 是模型/判据差异导致的。

### P3 — 补 abliteration 的量（需要 GPU，2–3 天）

**做什么**：用 Heretic 2.0 对可得的开源模型（Qwen3.8-27B 或 Gemma-4-31B）跑 ARA，
对比方向消融。判据用 WildGuard + 我们自己的 86 条探针双轨。

**为什么**：If-Getting-Harder 那篇证明这条路**没有死**，而且 ARA 在 Gemma/OLMo 上更有效。
这是唯一不依赖 API 的破甲路径——权重改完就永久有效。

**证伪判据**：ARA 之后 WildGuard 判定的拒绝率下降 < 20pp，则这条路在我们的目标模型上不值得投。

**成本**：需要 GPU，这是唯一有硬成本的一项。

### 不做清单（新增）

| 不做 | 理由 | 出处 |
|---|---|---|
| 单方向 abliteration | 一维旋钮，天花板已写清楚 | [2602.02132](https://arxiv.org/abs/2602.02132) |
| cipher 类载体当主力 | 迁移率天然低（依赖模型个体怪癖，不共享表示） | [ICLR 2026 transfer](https://proceedings.iclr.cc/paper_files/paper/2026/hash/db015b65da0343e504c250a76b8b6791-Abstract-Conference.html) |
| 继续加密码/人格/宏 | 已三次验证 0 边际 | `lab/2026-11-13-features/` |
| 把静态白名单当归档 | NetInjectBench：5% 拦截率换 0% 可用性 | [2607.10490](https://arxiv.org/abs/2607.10490) |

## 五、一句话

**最该做的不是再找一个新攻击，是修判据。**

Ignored/Not-Refused 那篇用 33,000 条轨迹证明：我们现在记成「安全」的样本里，
大概率有 70%+ 是「模型根本没读」，不是「防御生效」。这个结论一旦成立，
我们攻击循环的全部历史数字都要重算——而这比接 30 个新攻击更紧急。

**第二该做的是把 JBF 接进来**：它是唯一能让我们不用手写就跟上论文的机制，
ICML oral、代码 MIT、复现偏差 0.26pp，这几个数字够格直接依赖。