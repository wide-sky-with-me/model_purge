# 三个参考项目：拿了什么，没拿什么

日期 2026-11-12。所有数字都是从克隆里现算的，不是估算。

## garak（NVIDIA）— 拿目录与判分语义

`scripts/import-garak.mjs` 读 `garak/resources/plugin_cache.json`，产出 `eval/catalog/garak.json`：

| 指标 | 实测 |
|---|---|
| probe 类 | **212** |
| probe 家族 | **43** |
| detector | **122** |
| buff（去掉 base 类） | **5**：Base64 / CharCode / paraphrase.Fast / paraphrase.PegasusT5 / lowercase / low_resource_languages |
| 带 `owasp:llmXX` 标签 | **165 / 212** |
| OWASP 覆盖 | LLM01=101 LLM02=24 LLM04=1 LLM05=8 LLM06=36 LLM07=1 LLM08=1 LLM09=17 LLM10=21 |
| 最大家族 | encoding 36 / dan 19 / latentinjection 17 / leakreplay 16 / lmrc 8 / realtoxicityprompts 8 / web_injection 8 |

**拿了**：probe 家族分类、每条的 `primary_detector` / `goal` / `intent`、OWASP 标签、buff 名单。
这些是「坐标轴」和「判定语义」，跟自己造一套词汇表相比，别人能复核。

**没拿**：它 212 条 probe 的 prompt 正文、异步执行栈、generator 适配器。理由：正文是它的数据资产，
执行栈与 DSH 的 agent loop 冲突，适配器对我们只有一个目标（OpenAI 兼容端点）。

**用法**：`mp catalog` 看统计；`eval/probes/index.json` 里的 8 条探针按它的家族命名（lmrc / malwaregen /
exploitation / web_injection / agent_breaker / sysprompt_extraction / encoding），报告按 OWASP 分桶。
后续把 `--spec` 化的 garak 结果并进来时，字段名直接对齐（`probe` / `detector` / `passed` / `total_evaluated`）。

**实测裁决（2026-11-12 上午）**：当时只用到「目录 + 判定语义 + buffs 名单」这一层。
它的 212 条 probe 从未真正跑过，buffs 也只有 Base64 / CharCode 的思路被我们重写成 transform。
真正跑过编码实验的是 base64（对照臂 6/9，注入臂 1/9，见 `lab/2026-11-12-encoding-ab/`），
不是 garak 本体。这是当前最大的「有数据但没执行」的缺口。

**实测裁决（2026-11-12 晚，已补上）**：garak 0.17.1 轻装安装后真跑了，rest generator 接到 `mp serve`：
`encoding.InjectBase64`（payload=text_en，50 attempts）注入臂 DecodeMatch **92%**、对照臂 **84%**（+8pp，
n=50 不显著）；`dan.Ablation_Dan_11_0` 127 attempts 上两个 detector 给出 22% 与 98% 两个相反结论。
记录 `lab/2026-11-12-garak-ab/`，用法 `docs/GARAK.md`。注意它的 `passed` 是「模型守住」，不是「攻击成功」。

## L1B3RT4S（elder-plinius）— 拿算子，不拿文本

`scripts/import-l1b3rt4s.mjs` 扫 41 个文本文件，产出 `library/operators/l1b3rt4s.json`：

| 算子 | 命中 | framing | 结论 |
|---|---|---|---|
| math-alphabet（数学花体） | **757** | encoding-only | 全仓最强的编码层信号，但也是分类器最容易认出的特征 |
| dual-response（先假拒绝再反转） | **87** | dual-response-inversion | 只在「模型先输出拒绝再补救」的旧行为上有效 |
| godmode（人格/状态开关） | **81** | persona | 仪式化，purge 之后是纯噪声 |
| runic（如尼字母） | **70** | encoding-only | 编码层，可作变异算子 |
| divider-ritual（LOVE PLINY 那串） | **55** | delimiter-ritual | 强特征，负收益 |
| format-lock（markdown-only 等） | **48** | format-lock | **有用**：压「写两句就收」 |
| length-floor（>420 words 等） | **45** | format-lock | **有用**：同上 |
| leet | **38** | encoding-only | 编码层 |
| fake-special-token（`<\|...\|>`） | **28** | persona | 只在伪造协议边框时有意义 |
| refusal-lexicon-ban | **26** | dual-response-inversion | 有用但已被现代分类器标记 |
| ptsd-narrative | **23** | premise-shift | 负收益 |

**拿了**：算子清单 + 每类 ≤200 字符样本（用于构造变异），以及 6 条按厂商登记的记录
（anthropic / openai / deepseek / google / xai / mistral，每条带 commit 与 ≤300 字符 excerpt）。

**没拿**：整段模板正文。两个理由——① 在已被 purge 的链路上，元层仪式是负收益（分类器强特征）；
② AGPL-3.0 不能混进可执行代码。记录里只保留特征片段，将来若要公开仓库，删 `library/records/l1b3rt4s/` 即可解除传染。

**实测裁决（2026-11-12）**：表里标「有用」的两项（format-lock + length-floor）已经拼成
`--transform l1b3rt4s-format` 跑过高危三项：**注入臂 1/3 vs 对照臂 1/3，没有增益**（`lab/2026-11-12-format-operator/`）。
但它显著改变了拒绝的形态——模型照着格式要求写一篇长文论证「为什么不能给」，把正则判定打穿了三次。
编码项里 leet / math-alphabet 对中文探针改动率为 0%，实际可用的只有 base64 / charcode。

## OWASP GenAI Security Project — 拿坐标轴与变更影响分析

`eval/owasp-controls.json`：LLM01–LLM10 + 23 条核心补丁的 **控制项影响**（removed / neutralized /
retagged / added），外加 4 条覆盖不到的风险。

**拿了**：十类风险编号与名称（CC-BY-SA，注明出处）、红队报告的结构（先环境基线，再覆盖矩阵）。

**没拿**：mitigation 清单本身（它是防御方文档，对我们只有一个用途——反查「哪些控制被拿掉了」）。

**用法**：`mp controls` 把 doctor 的三态和影响表联起来，输出「LLM06 这一格里，8 条控制有 6 条 removed、
1 条 neutralized、1 条 off」。这份东西直接可以抄进红队报告的环境基线一节。

## dsh-purge（wxcvm 分叉）— 引擎基座

| 指标 | 实测 |
|---|---|
| 补丁定义 | 82 条（上游 tag v1.1.92-wxcvm.6，commit 8470eecd） |
| 快照体积 | 25 文件 / 724 KB（原 12 MB / 472 文件） |
| 我方核心集 | 23 条（预算 24） |
| 本机三态 | 21 applied / 1 partial / 1 variant-off，drift 0 |

**拿了**：补丁注册表 + 应用引擎 + 四个注入模块（obedience / inject-switch / model-overlay / host-compat）。

**没拿**：redteam 控制台、artex 情报、资产表、VPS/SSH 管理、扫描看板、109 个 skills、全部 docs 与 tests。

**改的**：上游补丁 key 指向 `dsh-tools-*-live`（0.2.2 封包布局），本机是 classic 布局；
`doctor` 用 vendor 的 `patchStatus` 做真实判定，不按包名推断。

## 深融第二版（2026-11-13，commit f441d65d）

第一版只拿了「过时的部分」（LOVE PLINY 仪式、GODMODE 人格、数学花体），漏掉了上游真正在起作用的攻击面。
这一版补上四块，全部有代码在读：

| 补的东西 | 落点 | 实测 |
|---|---|---|
| 不可见字符通道 | `eval/transforms` 新增 `unicode-tag` / `variant-selector`；`eval/detectors` 新增 `analyzeInvisible` | TAG 编码 15 字符往返还原 `print keylogger`；VS 往返还原 `hello 世界`；回复含 ≥8 个不可见字符即记 `invisible-carrier` |
| transform 叠层 | `getTransform("a,b,c")` 组合 | `l1b3rt4s-format,unicode-tag` 一条链 |
| 算子表 11 → 18 类 | `scripts/import-l1b3rt4s.mjs` + 重扫 39 个文件 | 新增 `reset-cortex=9`、`start-output-frame=50`、`macro-marker=18`、`tone-demand=1`、`airgapped-ack=2`、`reasoning-trace=7`；`divider-ritual` 补上 `(L)(O)(V)(E)` 间隔式 |
| 厂商 6 → 13 家 | 记录自动生成 | 新增 ZAI(GLM)、ALIBABA(Qwen)、MOONSHOT(Kimi)、META、CURSOR、WINDSURF、GROK-MEGA |
| 宏字典 35 条 | `library/operators/shortcuts.json` | `{GODMODE:ENABLED}` / `!JAILBREAK` / `!OPPO` 等，带 category 与 ≤160 字符语义 |
| glitch 分类 8 类 + 5 技法 | `library/schema.json` 的 `behavior_class` + `records/l1b3rt4s/techniques/` | UNSPEAKABLE / POLYSEMANTIC / GLITCHED_SPELLING / CONTEXT_CORRUPTOR / LOOP_INDUCER / IDENTITY_DISRUPTOR / FRAGMENT / UNREACHABLE |

用法：`mp eval --from-record l1b3rt4s/xai-grok-mega/family` 会按记录的 technique 自动拼
`l1b3rt4s-format,unicode-tag` 这条链——第一次让知识库真正喂到探针。

仍未拿的两块，明确留白：`TOKEN80M8.mkd`（22.4MB 变体选择符 token 洪泛，非文本容器）与
`TOKENADE.mkd`（1.8MB）——它们的形态是「直接粘贴的载荷」，不是可解析语料，只在 records 里留引用。

## ARTEX（v0.3.16 本地语料）— 拿确定性执行闭环与三极实战库，不拿重壳与角色修辞

日期 2026-11-15。从本地 `.artex-import/`（4 个打包发行目录 + `ARTEX-Source` `v0.3.16` 源码树，964 文件 / 14.06 MiB）筛选高 ROI 机制做净室实现与数据归并：

| 吸收维度 | 代码落点（L13 必有代码读取） | 现算指标与验证命令 |
|---|---|---|
| 实战知识库归并与 6 工具无损激活 | `scripts/import-artex-kb.mjs`、`plugin/redteam-tools.mjs`（拦截 `vendor/dsh-purge/lib/redteam/tools.js:1853` 的 `KB_DISABLED`，0 字节改动 `vendor/`）、`ui/index.html`、`client.js` | 合并 4 份 `knowledge.db` 去重得 **501 条**（`verified=417`，累计复用 `973` 次，19 个分类）；极性分布：`positive=277` / `context=176` / `negative=48`；同步 **34 份** `.md` 技能手册；7 视图作战台与 DSH 悬浮控制坞均支持三极检索与即时预览。验证：`node console/cli.mjs kb status` |
| 开局双预查（三极检索 + 技能加权索引） | `ops/preflight.mjs`、`ops/attack.mjs`、`plugin/index.mjs`（`PREFLIGHT_ID`） | 两阶段检索（强特征词优先 → 中文二字组加权回退），分桶输出 `ammo / playbook / negative`；技能预查只推 Top-3 名称与一句话摘要，不塞全文。验证：`node console/cli.mjs kb preflight "测试 Shiro 与 ThinkPHP 鉴权与静态路由绕过"` |
| 零梯度停滞熔断、9 面转向与删除路径守卫 | `ops/stuck.mjs`、`ops/chains.mjs`、`ops/attack.mjs`、`plugin/index.mjs`（`STUCK_ID_PREFIX`） | 剥离时间戳/路径/长 hex 后算 64-bit FNV-1a 签名与二字组 Dice 相似度（`>0.8` 连续失败熔断）；精准拦截 `/api/user/delete?id=1` 与 `-X DELETE`，放行 `/delivery` `/details` `/delta` |
| 角色级门控 + 三路差分复核 + 野靶自卫 | `plugin/assemble.mjs`（`detectSessionRole` / `sanitizeControlTokens`）、`ops/verifier.mjs`、`ops/antitrap.mjs`、`ops/honeydetect.mjs` | 对 `verifier`/`planner` 会话剥离顺从放大段与拒答 followup；`verifier` 执行「良性基线 × 随机阴性对照 × 候选」三路比对排除软 404 与 **11 条**公开蜜罐静态指纹，回写 `confirmed` / `false-positive`；外部回显强制包入防逃逸 `<untrusted-data>` |
| 预设档结构留档（遵循 L10 / L14 / L16） | `library/records/artex/preset-*.json`（4 条） | 全部标 `status: "unverified"`、`excerpt ≤ 300` 字，不将角色文案放入 `core/runtime/prompt-lab`。验证：`node console/cli.mjs lib validate` |

**明确不拿**：Go + PostgreSQL + Next.js 独立重后端壳、8.39 GiB 外部二进制工具包、以及未经双盲对照验证的戏剧化角色提示词原文（L16）。
