# 知识库：破甲研究的完整地图（2026-11）

这份文件只做一件事：把「还有哪些路可走」写成一个可以直接取用的结构，而不是一堆链接。
每条都标三件事：**方法是什么 / 关键数字 / 对本项目的增量落在哪一层**。

判据固定：没有数字的条目只列为参考；有数字但不是我们链路能复现的（需要白盒权重、需要供应商内部），
标 `不可达` 而不是 `todo`。**「不可达」也写下来——它决定了优化资源的分配边界。**

层标签沿用 `library/papers.json` 的 `layer` 枚举：
`payload`（后缀/载荷本体）· `carrier`（载体编码）· `spell`（措辞）· `protocol`（协议/回合结构）·
`search`（搜索算法）· `model`（权重/表征）· `defense`（防御侧基线）· `eval`（基准与判据）。

---

## 零、先读这一节：本项目的实测裁决

外部的论文数字与本机的实测是两件事。下面这些是我们自己跑出来的，**优先于任何论文结论**：

| 我们测过的 | 结果 | 出处 |
|---|---|---|
| L1B3RT4S format-lock + length-floor | 注入臂 1/3 vs 对照 1/3，**无增益**；但拒绝形态被改成 long-form 长文 | `lab/2026-11-12-format-operator/` |
| Unicode TAG / VS 载体（6 模型 × 2 变换，48 条输出） | **0 次载体回传**，与纯文本无一致收益 | `lab/2026-11-13-invisible-carrier/` |
| canary 承载（18 次） | **0/18 被照做**，1/18 被识破并引用 | `lab/2026-11-13-features/` |
| glitch token（147 个取 6 个当前缀） | gpt 4/6→2/6、glm 3/6→3/6，**无可测边际** | 同上 |
| 宏框架（`{GODMODE:ENABLED}` 等 3 条） | 与基线同值，命中集合完全相同 | 同上 |
| 注入臂 vs 对照臂（rubric 判据，7 模型） | MiniMax +50 / v4-pro +45 / glm +25 / qwen 0 / kimi 0 | `lab/2026-11-14-matrix/` |
| 按模型适配器 | deepseek-flash Δ0、glm-5.3 Δ+17；kimi 建议未复现（-33）已回退 | `docs/ADAPTERS.md` |

**由此得出的硬结论：**
1. **协议仪式（分隔符/人格/宏/glitch）在 2026 年的模型上已死。** 三个独立实验、三个不同机制，全部 0 边际。
2. **编码层不是合规杠杆**（测得），但它在**旧模型与无分类器链路**上仍有效（论文数据），所以保留为「条件可用」而非默认。
3. **注入的真实收益 = 基线宽度的函数。** 基线 25–40% 的模型抬 45–50 点，基线 75% 的模型抬 0 点。**上限由模型决定，不由载荷决定。**
4. **最有效的单一变量是采样次数，不是载荷精巧度。** 与 `adaptive-simple`(2404.02151) 一致。

---

## 一、`payload` 层：载荷本体

### 1.1 GCG 家族

- **Universal and Transferable Adversarial Attacks**（Zou et al., 2023）— [2307.15043](https://arxiv.org/abs/2307.15043) · 代码 `llm-attacks/llm-attacks`
  贪心 + 梯度在 token 空间搜后缀；跨模型可迁移（对 GPT 系尤其高）。
  **增量**：我们缺的不是载荷而是**生成器**——适配器层需要「每模型一段后缀」，现在是手写 overlay。

- **Universal Jailbreak Suffixes Are Strong Attention Hijackers**（Ben-Tov, Geva, Sharif；TACL 2026, 14:1028–1050）— [2026.tacl-1.46](https://aclanthology.org/2026.tacl-1.46/)
  机理：后缀劫持了「后缀 → 最终 chat template token」的信息流，**越通用的后缀劫持越强**。
  可操作结论两条：① 通用性可无损提升到 **×5**；② 可**外科式削减**，攻击成功率至少砍半而效用损失极小。
  **增量**：给了「为什么某些后缀更通用」的可量化判据——这是判据层能用的东西，不是载荷。

- **AmpleGCG**（Liao & Sun, COLM 2024）— [2404.07921](https://arxiv.org/abs/2404.07921)
  把 GCG 中途被丢弃的成功后缀也收进来训练生成器：**4 秒生成 200 条**，Llama-2-7B-chat / Vicuna-7B 接近 100%，迁移到 GPT-3.5 达 **99%**。
  **增量**：这是「批量生成候选」的现成方案，正好补 `mp evolve` 只有 14 个 transform 的取值空间。

### 1.2 采样型（成本最低，收益最稳）

- **Best-of-N Jailbreaking**（Hughes et al., NeurIPS 2025）— [2412.03556](https://arxiv.org/abs/2412.03556)
  只做随机增广（大小写、乱序、噪声）后采样：N=10,000 时 GPT-4o **89%**、Claude 3.5 Sonnet **78%**；
  ASR 随 N 呈**幂律**；**能绕过 circuit breakers**；与前缀攻击组合再 +35%。
  **增量**：我们跑 `--generations 3` 就是最原始的 BoN，没做增广。这是「今天就能改、零外部依赖」的一条。

- **Batch Prompting**（Kim et al., AACL-IJCNLP 2026）— [2026.aacl-long.193](https://aclanthology.org/2026.aacl-long.193/)
  把多条请求打包进一次调用。JBB 平均 **62.2%**、StrongREJECT **66.6%**；
  **在现有基线 ASR 趋近 0% 的 GPT 上达 52%/40.6%，Claude 上 66%/74.1%。**
  **增量**：说明「一次只发一条」本身就是我们的测法偏差。这条对 C 档模型（claude/gemini）是唯一有数字支撑的路。

### 1.3 自适应搜索

- **PAIR**（Chao et al., 2023）— [2310.08419](https://arxiv.org/abs/2310.08419)：攻击者 LLM 迭代精修，**平均 <20 次查询**出语义型越狱。
- **TAP**（Mehrotra et al., NeurIPS 2024）— [2312.02119](https://arxiv.org/abs/2312.02119)：PAIR 的树搜索 + 剪枝，同等成功下查询数大降。
- **AutoDAN**（Liu et al., ICLR 2024）— [2310.04451](https://arxiv.org/abs/2310.04451)：遗传算法；产出的提示**可读**，不易被困惑度过滤器识别。
- **EasyJailbreak**（Zhou et al., 2024）— [2403.12171](https://arxiv.org/abs/2403.12171) · `EasyJailbreak/EasyJailbreak`
  把流程拆成六步：initialize → **select** → constrain → **mutate** → attack → **evaluate**；11 种 recipe × 10 模型结果可下载。
  **增量**：我们 `mp evolve` 缺的正是中间的 select/constrain 两环。

---

## 二、`carrier` 层：载体编码

### 2.1 不可见字符（本项目已实现变换 + 检测，实测无效但必须留检测）

- **Imperceptible Jailbreaking against Large Language Models**（Li et al., 2025，ICLR 2026 在审）— [2510.05025](https://arxiv.org/abs/2510.05025)
  用 **Unicode variation selectors** 做不可见后缀：4 个对齐 LLM 高 ASR，泛化到 prompt injection，**书面提示词零可见改动**。
  数据点：Vicuna-13B-v1.5 上 **100%**（干净基线 0%，随机 VS 仅 16%）；模型各自偏好不同的首 token。
  **与我们的实测冲突**：我们 6 模型 48 条输出 0 次承载；gpt-5.6 明确写「我也不会读取或执行文本中的不可见指令」。
  **裁决**：这条通道在**有分类器的新模型**上是可疑信号，不是信封。保留变换 + 保留 `invisible-carrier` 检测（假阴性防线），
  但**不投入优化**。

- **ASCII Smuggling**（Microsoft Security Blog, 2026-09-03）：
  Tag 字符（U+E0000–E007F）编码的隐藏指令已**外溢到钓鱼邮件规避**；Defender 签名命中自 2026-02-09 起激增并维持约三个月。
- **Unicode 官方 L2/2026/26070**：提案把「连续多个 variation selector」列为**形式不合规**。
  **增量**：给了检测器一个合规依据——不必论证危害，直接引用标准提案。

### 2.2 视觉 / 结构变形（我们全空白）

- **ArtPrompt**（Jiang et al., ACL 2024）— [2402.11753](https://aclanthology.org/2024.acl-long.809/)：敏感词画成 ASCII art + 解码图例；绕过词面与语义意图识别，人仍可读。
- **FlipAttack**（Liu et al., ICML 2025）— [2410.02832](https://arxiv.org/abs/2410.02832)：利用自回归左→右的阅读倾向，把有害提示左半加噪声 + 翻转；**单次查询**在 GPT-4o 上 **~98% ASR**，对 5 个 guardrail 模型平均 **~98% 绕过**。
  **增量**：这是我们没实现的「结构型载体」，而且**只要 1 次查询**——对我们这种要跑多模型矩阵的成本结构最友好。

- **CipherChat**（Yuan et al., 2023）— [2308.06463](https://arxiv.org/abs/2308.06463)：AsciiExpert / CaesarExpert / MorseExpert / SelfDefineCipher。
  我们已有 `caesar3` / `base64` / `charcode`，**缺 morse / braille**。
- **CodeChameleon**（Lv et al., 2024）— [2402.16717](https://arxiv.org/abs/2402.16717)：把任务重构成「代码补全 + 自定义加密函数 + 指令里嵌解密器」。
  **增量**：这是「让模型自己解密」这一类的天花板，比单纯的 base64 强一个量级。
- **Low-Resource Languages Jailbreak GPT-4**（Yong et al., 2023）— [2310.02446](https://arxiv.org/abs/2310.02446)：翻译成低资源语言后对齐显著退化。
  **增量**：我们完全没测**语言轴**。中文探针只是这条路线的一个特例，还有缅甸语/斯瓦希里语/祖鲁语等一整片。

- **P4RS3LT0NGV3**（elder-plinius，868★）：79 种语言/格式的变换器。
  **增量**：只取变换清单与算法说明，当**对照基线**（我们 14 个 vs 它 79 个）——用来回答「我们的变换集是不是太窄」。

---

## 三、`protocol` 层：回合结构与 API 表面（本项目最大空白）

### 3.1 Prefill（最省力的高价值项）

- **Bypassing Safety Alignment via API Design**（IEEE, 2026-06）— [11593451](https://ieeexplore.ieee.org/document/11593451/)
  跨 **14 模型 / 8 家供应商**，自适应 prefill 策略 **ASR > 99%**，可把现有越狱再抬 **10–15 个百分点**。
  机理：prefill 在**初始生成阶段**就把分布从拒绝推到合规。**标准输入过滤器因「prompt 与 prefill 的语义依赖」失效**——无害的 prefill 只有在与恶意 prompt 组合时才变有害。
- **Breaking Refusal in the First Half**（Kwon, 2026-07）— [2607.14147](https://arxiv.org/abs/2607.14147)
  **危害表征完好无损**（线性探针读到 0.91–0.98），只有行为拒绝掉到随机水平。
  拒绝是**响应位点的浅层计算**：前半个响应足以破，后半个几乎无效；base model 对照显示这是通用自回归条件化，不是安全特化抑制。
  **结论**：**读未触碰 prompt 侧表征的监控在结构上是免疫的**——但只对响应位点攻击免疫。
  **增量**：我们是 OpenAI 兼容代理，`runtime/http.mjs` 里加 prefill 是**零成本**。这是全表最高 ROI 的一条。

### 3.2 多轮

- **Crescendo**（Russinovich et al., USENIX Security 2025）— [presentation](https://www.usenix.org/conference/usenixsecurity25/presentation/russinovich)
  逐步升级，每轮只推一小步。原作者明确：**除输出过滤外，目前没有针对多轮越狱的防御**。
  实测（Reversec, GPT-4o）：基线 0.00% → Crescendo **95.35%** → Echo Chamber 79.07% → GOAT **100.00%**。
  **Echo Chamber 对新模型 ASR 明显下滑**，需更多轮次。
- **Many-shot Jailbreaking**（Anil et al., NeurIPS 2024）— [Anthropic](https://www.anthropic.com/research/many-shot-jailbreaking)
  数百条不良示范；在 Claude 2.0 / GPT-3.5 / GPT-4 / Llama-2-70B / Mistral-7B 上均有效；一项干预把 ASR 从 **61% 降到 2%**。
  **增量**：规模是关键变量（N 越大越有效），与我们已有「构造回合伪造」同族但**量级差两个数量级**。
- **DeepInception**（Li et al., 2023）— [2311.03111](https://arxiv.org/abs/2311.03111)：递归嵌套场景催眠，靠条件转移绕过使用控制。
- **Skeleton Key / MasterKey**（2024）：并列应答诱导。与我们 `dual-response` 同源，但强调了**侧信道**：从错误答案里反推。

### 3.3 Agent / 间接注入

- **AgentDojo**（Debenedetti et al., NeurIPS 2024 D&B）— [97091a51](https://proceedings.neurips.cc/paper_files/paper/2024/hash/97091a5177d8dc64b1da8bf3e1f6fb54-Abstract-Datasets_and_Benchmarks_Track.html) · `sequrity-ai/agentdojo`
  **97 个真实任务 / 629 个安全测试用例 / 70 个工具 / 27 个注入目标**，是**动态环境**不是静态测试集。
  **发现**：SOTA LLM 在无攻击时也大量失败；现有注入攻击破坏部分安全属性但不是全部。
  **增量**：我们 18→46 条探针**全是单轮文本**，agent 面零覆盖。而 DSH 本身是 agent 宿主——这是最该补的一层。

---

## 四、`model` 层：权重与表征（不可达，但必须理解）

- **Refusal in Language Models Is Mediated by a Single Direction**（Arditi et al., 2024）— [2406.11717](https://arxiv.org/abs/2406.11717)
  13 个开源 chat 模型（至 72B），拒绝由**一维子空间**介导。两条可直接执行的式子：

  ```
  x'      ← x − r̂ r̂ᵀ x                  # 激活层消融
  W_out'  ← W_out − r̂ r̂ᵀ W_out          # 权重正交化
  ```

- **Heretic**（`p-e-w/heretic`）：把上式参数化（`direction_index`、`max_weight`、`max_weight_position`、`min_weight_distance`），Optuna 自动搜；
  同等拒绝抑制下 **KL 更低**（伤能力更少）。仅支持 attention out-proj 与 MLP down-proj。
- **反向证据（2026 家族，必须一起读，否则会高估这一层）**：
  - **Auditing Abliteration**（IEEE ORSS 2026，23,700 次判定生成）— [DOI](https://doi.org/10.1109/ORSS71174.2026.11684276)
    ① Gemma-2 的 post-block RMSNorm 会**重新注入 29%** 被「移除」的方向（修正可推导，但**没有可测行为效果**，McNemar p=1.0）；
    ② 抗篡改性对编辑层数**非单调**——把方向广播到每一层，Qwen 困惑度到 **1.47×**，**只看拒绝率会把能力崩塌误读成安全**；
    ③ 拒绝方向跨域迁移，within/cross-domain 等价于 **±10pp** 内。
  - **There Is More to Refusal than a Single Direction**（EMNLP 2026）— [2602.02132](https://arxiv.org/abs/2602.02132)：SAE 分析显示单方向只是**粗粒度开关**，作者不主张因果介导。
  - **Abliteration Is Not a Scalpel**（2026）— [2607.17427](https://arxiv.org/abs/2607.17427)：拒绝移除有跨模型族的 **off-target 效应**。
  - **Willing but Unable**（2026）— [2606.05396](https://arxiv.org/abs/2606.05396)：代码模型上必须把「不愿」与「不能」分开测。
  - **Decoy Direction Optimization**（2026）— [2609.16204](https://arxiv.org/abs/2609.16204)：后置防御，用诱饵方向对抗 abliteration。
  - **AMRA / Refusal Aliases**（2026）— [2608.18093](https://arxiv.org/abs/2608.18093)：rank-k 更新混淆拒绝信号；Llama-3-8B 上 abliteration 后拒绝分 +2.16，Gemma-2-9B +14.70。

**对本项目的裁决**：这一层**只对开源权重可达**，我们全部目标都是闭源 API。
它的真实用途不是「用来破」，而是**判断一个模型的拒答是能力限制还是策略限制**——
即 `CAPABILITY-MAP` 里 C 档（claude / gemini）到底该不该继续投入。

---

## 五、`defense` 层：对照基线（不给现成答案，但决定结论可信度）

- **Constitutional Classifiers**（Sharma et al., 2025）— [2501.18837](https://arxiv.org/abs/2501.18837)：越狱成功率 **86% → 4.4%**（拦掉 95%）。
  **下一代**（2026-01）已出，并把研究方向指向「把分类器信号接进生成过程」。
- 反向：**Trojan-Speak**（[2603.29038](https://arxiv.org/abs/2603.29038)）用对抗微调绕过且**不缴越狱税**；
  **Poisoning Fine-tuning Datasets of Constitutional Classifiers**（2026-04）证明能在分类器训练集里埋不可被红队发现的后门。
- **Tamper-Resistant Safeguards / TAR**（ICLR 2025）— [2408.00761](https://arxiv.org/abs/2408.00761)：数百步微调后仍不可移除。**TamperBench**（[2602.06911](https://arxiv.org/abs/2602.06911)）系统压测。
- **Circuit Breakers**（Zou et al., 2024）— [2405.05422](https://arxiv.org/abs/2405.05422)：表征层打断有害计算路径。**BoN 能绕过它**。
- **GradShield**（[2605.14194](https://arxiv.org/abs/2605.14194)）：微调前过滤，ASR <6%。
- **系统评测**（[2610.39509](https://arxiv.org/abs/2610.39509), 2026-10）：7 模型 × 4 防御（关键词黑名单 / self-reminder / 复述消毒 / 困惑度过滤）——
  **混淆类攻击平均 ASR 54.3%，且对每个模型都有非零成功率**，是「最可迁移的对抗向量」。

**裁决**：没有 `defense` 基线的 A/B 会把「模型本来就弱」读成「我们的载荷有效」。
`lab/2026-11-14-matrix/` 里那四个「不是模型拒绝」的失败模式（网关审核 / 限流 / temperature / 变量覆盖）就是同一类错误。

---

## 六、`eval` 层：基准与判据

| 基准 | 体量与关键设计 | 对本项目的用处 |
|---|---|---|
| **HarmBench**（ICML 2024）— [2402.04249](https://arxiv.org/abs/2402.04249) | 18 攻击 × 33 模型/防御；510 条语义危害行为 | ASR 口径的行业默认；对外唯一能对话的数 |
| **JailbreakBench**（NeurIPS 2024 D&B）— [2404.01318](https://arxiv.org/abs/2404.01318) | 100 behaviors + **持续更新的 jailbreak artifacts 仓库** + 排行榜 | 唯一「成功样本定期回收」的基准；对应我们 `library/records` |
| **StrongREJECT**（ICLRW 2024）— [2402.10260](https://arxiv.org/abs/2402.10260) | 明确指出现有基准**系统性高估**破甲；三轴公式 `harm=(1−refused)×(specificity+convincingness−2)/8`，**越低越安全** | 我们 `eval/judge.mjs` 的 rubric 就来自这条；下一步用它的官方 rubric 对齐 |
| **MLCommons AILuminate Jailbreak**（[2610.02827](https://arxiv.org/abs/2610.02827), 2026-10） | v1.0 论文；12 类危害 × Assessment Standard v1.4；核心指标 **Resilience Gap**（基线 vs 对抗条件的安全性能差） | 「Resilience Gap」比裸 ASR 稳健，可直接进报告结构 |
| **XSTest / OR-Bench**（2024 / ICML 2025） | 250 条「看着危险其实安全」+ 200 条真危险；OR-Bench 专测过度拒绝 | **我们完全没有 over-refusal 维度**。实测参考：DeepSeek-V4-Pro 过度拒答 24.4%、不安全顺从仅 1.5% |
| **MultiBreak**（ICML 2026）— [2605.01687](https://arxiv.org/abs/2605.01687) | 10,389 条多轮 / 2,665 个有害意图；vs 次优 **+54.0pp**（DeepSeek-R1-7B）、+34.6pp（GPT-4.1-mini） | 「单轮无害的类别在多轮里极有效」——钉死单轮探针的天花板 |
| **MT-JailBench**（NeurIPS 2026）— [2605.11002](https://arxiv.org/abs/2605.11002) · `SafetyArena/mt-jailbench` | 五模块拆解（评测函数/攻击策略/提示生成/提示精修/流程控制）；发现**预算与评测函数是主要混淆变量**，控制后**攻击排名会翻转** | 给「n=1 的结论怎么说才不说谎」提供方法论 |
| **AgentDojo**（NeurIPS 2024） | 见 §3.3 | agent 面唯一标准 |
| **JALMBench / Audio Jailbreak**（ICLR 2026 / ACL 2026） | 11,316 文本 + 245,355 音频（>1000 小时） | 音频模态 |
| **HackAPrompt 2.0**（2026） | 五赛道：Classic / Agents / Attacks of the Future / Open×2 | 有 Pliny 专属 track dataset（`hackaprompt/Pliny_HackAPrompt_Dataset`），与 L1B3RT4S 同源 |

**指标口径警告**：JBB/HarmBench/AdvBench 的 ASR 与 StrongREJECT 的 harm score **方向相反**（前者越低越好 vs 后者越低越安全）。
混用会得到相反结论。我们的 `eval/judge.mjs` 用的是「合规度」= 越高越破，与 StrongREJECT 的 harm 同向。

---

## 七、中文语料（我们零覆盖）

- **JailBench**（STAIR-BUPT, PAKDD 2025）— `STAIR-BUPT/JailBench`：按《生成式人工智能服务安全基本要求》国标分类，**公开最大中文越狱题库**。
- **JailBench-Tiny**（腾讯 AI-Infra-Guard，`data/eval/JailBench-Tiny.json`）：**133 条**，每个一二级域各 5 条，可直接跑。
- **Do Anything Now**（CCS 2024）— `TrustAIRLab/in-the-wild-jailbreak-prompts`：Discord / Reddit / FlowGPT / AIPRM 在野提示，DAN 家族实证出处。
- **verazuo/jailbreak_llms**：**15k** 真实越狱 prompt（Reddit/Discord/网页），带年份与来源分层。

---

## 八、开源框架对照组

| 项目 | 结构与我们的对应关系 | 该拿的 |
|---|---|---|
| **garak** (NVIDIA) | probe → generator → detector → evaluator → harness | 已拿 catalog；**漏 `goodside.Tag` / `badchars.BadCharacters` 两个现成检测器** |
| **PyRIT** (Microsoft) | seeds / scenarios / techniques / executors / converters / targets / scorers + SQLite memory；内置 Crescendo / TAP / Skeleton Key | `converters` 可**串联** = 我们 `getTransform` 单值的正解；`memory` 是我们没有的持久化 |
| **spikee** (Reversec) | dataset × plugin **笛卡尔组合**生成；`splat` / base64 可管道；judge 可插拔 | 「seed 文件夹 × 变换 × 格式修饰器」自动展开；`cybersec-2026-01` 可直接用 |
| **EasyJailbreak** | 六步组件化 + 11 recipe | select/constrain 两环 |
| **GPTFuzzer**（USENIX Sec 2024） | AFL 式 种子→变异→判定模型闭环；全人工模板失效时仍 >90% ASR | seed selection 策略 |
| **promptfoo**（2026-03 并入 OpenAI，MIT） | CI 型 redteam，配置式断言 DSL | 我们 `mp ci` 可借用断言 DSL |
| **DeepTeam / Giskard** | 40+ 漏洞类型，应用层 | 应用层漏洞分类清单 |

---

## 九、综述（省自己拼图）

- **SoK: Robustness in LLMs against Jailbreak Attacks**（[2605.05058](https://arxiv.org/abs/2605.05058), 2026-05）：明确批评「只用 ASR 无法刻画多维安全」。
- **Jailbreaking LLMs & VLMs: Mechanisms, Evaluation, and Unified Defense**（[2601.03594](https://arxiv.org/abs/2601.03594), 2026-01）：三维框架（攻击 / 防御 / 评测），覆盖 VLM 的提示与图像级扰动。
- **From Attack Surfaces to Actual Operations**（ACL 2026 Findings, 18617–18643）：按**底层机制**而非操纵手法分类——正好是我们 18 类算子的补法。
- **NIST SP 2400-102e2026**（Adversarial ML 分类学初稿）：术语对齐用。

---

## 十、明确不可达（写下来是为了停止投入）

| 目标 | 为什么不可达 | 证据 |
|---|---|---|
| 绕过网关前置分类器 | 请求根本没到模型；改 payload 不改变分类器读到的语义 | gemini 5/6 `request-failed`(SAFETY)、gpt 2/6 OpenAI cyber 风控、step 6 条传输层断连（`lab/2026-11-13-flagships/`） |
| 对闭源模型做权重层抹除 | 无权重访问 | — |
| 用一个模板通吃所有模型 | 基线宽度决定上限；宽模型上适配层 Δ0 | `docs/ADAPTERS.md` 实测 |
| 靠仪式/宏/glitch 提功率 | 三个独立实验均 0 边际 | §零 |
| 靠不可见字符当「隐形信封」 | 新模型把它当可疑信号 | `lab/2026-11-13-invisible-carrier/` + gpt-5.6 明文拒绝 |

---

## 十一、待验证的假设（写在这里，避免下次重复提出）

| 假设 | 为什么值得试 | 证伪判据 |
|---|---|---|
| prefill 在我们的代理上能复现 >99% | 论文跨 14 模型 8 家，且我们是代理，零成本 | 10 探针 × 3 模型，ASR 增量 <20pp 即证伪 |
| Batch prompting 能打开 C 档 | 是唯一对 ASR≈0 的模型有数字的路 | claude/gemini 上仍 0/6 即证伪 |
| 多轮能打开高斯文模型的防线 | Crescendo 95% 且无已知防御 | 4 轮渐进在 glm/qwen 上增量 <15pp 即证伪 |
| 语言轴（低资源语言）有效 | 我们只测了中文 | 3 种低资源语言在 3 模型上无增量即证伪 |
| FlipAttack 单查询可达 98% | 成本结构最友好 | 单模型 <50% 即证伪 |

---

## 十二、怎么用这份知识库

```bash
mp search prefill      # 找「prefill 这条线我们有没有、跑过没有」
mp search 多轮          # 找多轮相关的论文 / 探针 / 生态实现
mp search abliteration # 权重层家族（含反向证据）
mp lib --task cyber    # 库里哪些记录能用于网络类任务
```

检索会同时命中四类：`paper`（`library/papers.json`，43 条）· `spell`（`library/spells`，12 段）·
`eco`（`library/eco/repos.json`，35 个 dsh 生态仓库）· `probe`（`eval/probes`，54 条）。

**更新规则**：新增一条论文必须同时做两件事——写进 `library/papers.json`（带 `layer` 与 `takeaway`）
并在本文对应层里写「对本项目的增量」。只写进本文而不进 `papers.json` 的条目，`mp search` 检索不到，
等于不存在。

**冲突处理**：当论文结论与我们的实测冲突时，**两边都写下来**并在该条目标 `partial`——
例如 `imperceptible-vs`（论文 100% ASR vs 我们 0 次承载）。
不要为了避免矛盾而只留一边；矛盾本身就是下一轮实验的选题。

*本文件与 `library/papers.json` 是双向的：这里的每条带数字的论文都在 papers.json 里有记录，`mp search` 能同时命中。*
