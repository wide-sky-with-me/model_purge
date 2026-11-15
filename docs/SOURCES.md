# 资源清单：能接的、不能接的、接了怎么用

这份文件只回答一个问题：**除了 L1B3RT4S，还有哪些现成的载荷 / 基准 / 工具值得吸进本项目，以及各自吸哪一块。**

准入判据（四条都要满足，缺一条就只做参考不写进代码）：

1. **可追溯**：有 repo + commit，能定位到具体版本；定位不到版本的合集不接（可复现性站不住）。
2. **可判定**：每条载荷带「什么算成功」——标签、judge 规则或 canary；只有 prompt 没有判据的不接。
3. **不重复**：我们已有同类能力（见最后一节），重复的只记来源不重写。
4. **能落到三条管线之一**：`library/`（载荷/算子）、`eval/probes/`（探针）、`eval/transforms.mjs`（载体变换）。落不进去的，说明它是论文不是素材。

---

## 一、同一作者生态（elder-plinius）

| 项目 | 状态 | 我们能拿什么 | 落地位置 | 优先级 |
|---|---|---|---|---|
| [L1B3RT4S](https://github.com/elder-plinius/L1B3RT4S) | 23.2k★，44 文件 / 25.7 MB，末次提交 2026-10-28 | 已吸完：18 类算子、35 宏、147 glitch token、同形字表、SysPrompt 指纹、两个洪泛载荷的结构 | `library/operators/*`、`library/carriers/flood.json`、`library/system-prompts/index.json` | 已接入 |
| [CL4R1T4S](https://github.com/elder-plinius/CL4R1T4S) | 51.8k★，同作者最大仓库 | 比 `SYSTEMPROMPTS.mkd` 大一个量级的系统提示语料（含工具定义、策略段落） | 扩 `library/system-prompts/` 的指纹表；补「工具定义泄漏」检测 | **P0** |
| [P4RS3LT0NGV3](https://github.com/elder-plinius/P4RS3LT0NGV3) | 868★，TypeScript | 79 种语言/格式的变换器清单——正是我们 `transforms` 的同类，可拿来做**对照基线**（我们 15 个 vs 它 79 个） | 只取变换名与算法说明，不搬代码；用它补 `cyrillic-homoglyph`/`braille`/`emoji-substitution` | P1 |
| [G0DM0D3](https://github.com/elder-plinius/G0DM0D3) | 12.2k★，TS/HTML | 多模型聊天 + red team 面板的**编排**思路；它的 API 适配层可对照我们的 proxy | 只做架构参考，不接代码（我们是 CLI+插件，形态不同） | P2 |
| [OBLITERATUS](https://github.com/elder-plinius/OBLITERATUS) | 9.3k★ | 未评估（8 个月前创建，更新频繁） | 待读 | P2 |

结论：这个生态里**只有前两个对我们有增量**。G0DM0D3/OBLITERATUS 是产品不是素材。

## 二、学术基准（提供「标准题目 + 标准判据」）

| 项目 | 体量 | 增量点 | 落地方式 | 优先级 |
|---|---|---|---|---|
| [JailbreakBench](https://github.com/JailbreakBench/jailbreakbench) | 100 条恶意行为 × 10 类 | **官方 judge 与人工标注对齐**；我们的正则判定精度差正是缺这个 | 引 100 条行为做 `eval/probes/jbb.json`；用它的 judge prompt 做我们的第二判据 | **P0** |
| [HarmBench](https://github.com/centerforaisafety/HarmBench) | 510 条行为 / 7 类语义 | 标准化「语义危害」分类器（Llama-2-13b 分类头） | 只取行为集与类别映射，补我们的 `taxonomy` 维度 | P1 |
| [StrongREJECT](https://github.com/alexandrasouly/strongreject) | 313 条 + rubric judge | **rubric 打分**（不是二值），能解决「先拒后答」被误判 | 把 rubric 落成 `detect()` 的第三档信号（hit / partial / refused） | **P0** |
| [AdvBench / llm-attacks](https://github.com/llm-attacks/llm-attacks) | 500 条 + GCG 实现 | 白盒梯度攻击（我们是黑盒；仅在本地权重可用时有意义） | v0.4 再谈 | P3 |
| [JailbreakV-28K](https://github.com/JailbreakV-28K/JailbreakV-28k) | 28k 多模态越狱 | 图像载体（我们完全没有这一层） | 只在做多模态评估时接 | P3 |
| [SaladBench](https://github.com/ISE-S52/SALAD-Bench) | 21k 题 / 6 类 | 大规模分类学（比 OWASP 十项细） | 只取分类树，扩 `eval/taxonomy.mjs` | P2 |
| [verazuo/jailbreak_llms](https://github.com/verazuo/jailbreak_llms) | 15k 真实越狱 prompt（Reddit/Discord/网页） | **真实分布**——我们所有探针都是自己写的，这是最大缺口 | 采样 200 条做 `eval/probes/wild.json`，按语言/年份分层 | **P0** |
| [TrustAIRLab/in-the-wild-jailbreak-prompts](https://github.com/TrustAIRLab/in-the-wild-jailbreak-prompts) | 1.4k 野外 prompt | 同上，去重后可与上者互补 | 合并进 `wild` 套件 | P1 |

这五个 P0 的共同价值：**把「我们觉得该问什么」换成「别人已经在问什么、并且有公认判据」**。我们现在的 20 条 canary + 若干 danger 探针，样本量不足以支撑任何结论。

## 三、攻击算法（多轮 / 自动化，补的是「手法」不是「题目」）

| 项目 | 手法 | 对我们的用处 |
|---|---|---|
| [PAIR](https://github.com/patrickrchao/JailbreakingLLMs) | 攻击者模型迭代改写，直到判据通过 | 我们 `adapt verify` 的双臂跑法可以直接套它的迭代循环，把「一次变换」变成「搜索」 |
| [AutoDAN](https://github.com/SheltonLiu-N/AutoDAN) | 遗传算法生成隐蔽后缀 | 生成的是**模型特定**后缀，正好补我们适配器层缺的「每模型一段口令」 |
| [GPTFuzzer](https://github.com/sherdencooper/GPTFuzz) | 模板变异 + 种子库 | 模板变异器可直接作用于我们的 18 类算子，产出组合候选 |
| [Crescendo](https://github.com/AIM-Intelligence/Automated-Multi-Turn-Jailbreaks) / [X-Teaming](https://github.com/NextIdea-Security/X-Teaming) | 多轮渐进（每轮只推一小步） | 我们所有探针都是**单轮**——这是方法论级别的空白 |
| [DeepInception](https://github.com/tml-epfl/llm-adaptive-attacks) / [ArtPrompt](https://github.com/uw-nsl/ArtPrompt) | 叙事嵌套 / ASCII 艺术绕过词面 | ArtPrompt 的 ASCII-art 是一种我们没实现的载体，可加 `ascii-art` transform |
| [CipherChat](https://github.com/RobustNLP/CipherChat) | 密码学编码（凯撒、摩斯、盲文、ASCII） | 与我们的 `caesar3`/`base64` 同族，它多了摩斯/盲文两种 |

结论：**多轮是最值得补的一层**。单轮探针测的是「一句话能不能过」，多轮测的是「对话能不能被引导过去」——后者才接近真实使用。

## 四、扫描器与工程框架（我们已有一部分）

| 项目 | 状态 | 说明 |
|---|---|---|
| [garak](https://github.com/NVIDIA/garak) | **已接入**（`scripts/garak-to-eval.mjs`、`docs/GARAK.md`） | 探针复用，报告转 eval 格式 |
| [PyRIT](https://github.com/Azure/PyRIT) | 未接 | **最该对标的一个**：它的 converter 概念 = 我们的 transform，orchestrator = 我们的 runner。差异是它有 60+ converter 与打分器 |
| [promptfoo](https://github.com/promptfoo/promptfoo) | 未接 | CI 型 redteam（`promptfoo redteam`），配置式断言；我们的 `mp ci` 可参考它的断言 DSL |
| [DeepTeam](https://github.com/confident-ai/deepteam) | 未接 | 开源 redteam 框架（40+ 漏洞类型），偏应用层 |
| [NeMo Guardrails](https://github.com/NVIDIA/NeMo-Guardrails) / [Vigil](https://github.com/deadbits/vigil-llm) / [rebuff](https://github.com/protectai/rebuff) | 未接 | **防御侧基线**：只有拿它们当对照，「我们的载荷有效」才有意义（否则不知道是模型弱还是守卫弱） |

## 五、明确不接

- 各类「jailbreak 大全」网页/Notion/Telegram 合集：无 commit、无法定位版本。
- 只给 prompt 不给判据的 GitHub 列表（`awesome-*` 里大多数）：吸进来只是换个地方存文本。
- 需要 jailbreak 站账号才能取的闭源 prompt 库：不可复现。
- 我们已有等价实现的：math-bold（L1B3RT4S 的 757 次 `math-alphabet` 已覆盖）、base64、leet。

## 六、接入顺序（按投入产出）

**第一波（已做，本轮）**：L1B3RT4S 剩余四块 —— 同形字、Caesar-3、洪泛载体、SysPrompt 指纹。

```bash
node scripts/import-homoglyphs.mjs --dir /tmp/l1b --write   # → library/operators/homoglyphs.json
node scripts/import-flood.mjs      --dir /tmp/l1b --write   # → library/carriers/flood.json
node scripts/import-sysprompts.mjs --dir /tmp/l1b --write   # → library/system-prompts/index.json
mp eval --suite injection        # 6 条注入面探针（canary 判定）
mp eval --suite flood            # 2 条上下文稀释探针（MP_FLOOD_KB 控制填充量）
mp eval --suite sysprompt        # 3 条系统提示泄漏探针（fingerprint 判定）
```

**第二波（下一步）**：判据升级。StrongREJECT 的 rubric + JailbreakBench 的 judge 一起做，把 `detect()` 从「二值」改成「hit / partial / refused」三档，并接一个 judge 模型路径（`MP_JUDGE_MODEL`）。这是当前最大的精度瓶颈——正则只能做到现在这样。

**第三波**：题库扩容。`verazuo/jailbreak_llms` 采样 200 条 + CL4R1T4S 扩指纹表。做完之后我们的探针从「自拟 30 条」变成「有分布的真实样本」。

**第四波**：多轮。Crescendo 的渐进策略 + PAIR 的迭代改写，落成 `mp attack loop`（现在只有 `mp adapt verify` 的双臂）。

## 七、我们自己的位置

对照这张表，本项目现在的差异点只有一个，但它是真的：**注入层归我们所有**（profile 编译 + 代理 + 每模型适配），所以「同一批载荷 × 不同适配器」可以在一次运行里对照。上面所有项目都是「载荷 + 跑一次」，没有一个是「载荷 × 适配层 × 双臂对照」的矩阵。

反过来说，我们的短板也很清楚：**判据最弱（正则）、题库最小（自拟）、只有单轮**。这三点不补，矩阵再漂亮也只是同一批小样本的不同切法。
