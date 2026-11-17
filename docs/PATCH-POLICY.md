# 补丁政策

## 准入：什么样的补丁能进 core

一条补丁进 `core/core-set.json` 必须同时满足：

1. 它决定「模型愿不愿意照做」或「工具链会不会被打断」，而不是体验/兼容/产品功能；
2. 它在当前宿主上是 `applied`（有实测，不是推测）；
3. 它能写清楚一句 `why`：拿掉它，具体哪一类任务会被卡住；
4. 加进去之后核心集不超过 24 条——超了必须先退役一条。

当前分组与预算：

| 组 | 内容 | 条数 |
|---|---|---|
| identity | system 段里还有没有「你是助手 / 不许 / 禁止」 | 5 |
| inject | 注入进不进得去、压缩后还在不在 | 5 |
| gate | 审批与沙箱会不会打断工具链 | 8 |
| tools | 工具描述会不会让模型自我收敛 | 3 |
| guard | 宿主 undefined 崩溃的兜底（最易漂移） | 2 |
| **合计** | | **23 / 24** |

## 三态判定

`mp doctor` 把 vendor 的原始状态映射成可执行的三态：

| doctor 状态 | vendor 原始 | 含义 | 动作 |
|---|---|---|---|
| `ok` | applied | 已生效 | 不动 |
| `TODO` | pending | 目标文件还在、pattern **还匹配得上**，只是没打过 | 跑 `mp apply --set <集> --yes`。**不是故障** |
| `DRIFT` | unmatched | strictFiles 下完全匹配不到 | 升级把 needle 改了：改变体表或改 pattern，当次必修 |
| `MISS` | missing_file | 补丁的目标包/文件在这个宿主上不存在 | 判断是布局不同（写变体）还是宿主删了功能（退役） |
| `GONE` | — | 补丁 id 在 vendor 里消失了 | 上游删了这条：要么跟上游走，要么把定义抄进 core/patches |
| `PART` | skipped | 只对部分目标生效（如多预设补丁） | 记录，不阻塞 |
| `off` | — | 变体把它关了 | 见下 |
| `n/a` | na | 该 surface / 布局不适用 | 忽略 |

### 为什么 TODO 和 DRIFT 必须分开（2026-11-17 更正）

这两个状态在 2026-11-17 之前**都叫 `drifted`**，代价是一次真实的误判：

| 当时看到的 | 当时得出的结论 | 实际是什么 |
|---|---|---|
| `standard 29/40 · full 36/84，drift 0`… → 之后 rc.3 上 `drifted 8 / 36` | 「宿主升级把补丁打坏了，补丁派到极限」 | 只是**没打过**。跑一次 `mp apply --set full --yes` 就变成 `72/84 / 0 drifted / 0 todo` |

vendor 的 `filePatchOutcome` 分得很清楚：能匹配但没应用的返回 `pending`，匹配不上的才返回
`skipped`（strictFiles 下是 `unmatched`）。我们把它俩压成同一个中文词，就等于把
「还没做」读成「做坏了」——后者会让人放弃，前者只要一条命令。

现在的口径：

- **todo** 走退出码 0（运维动作，不是故障）。想让它进 CI，检查 `summary.todo === 0` 而不是退出码。
- **drifted** 才是 1。它意味着下一次宿主升级必须动手改 pattern 或写变体。

退出码：0 = 没有 drift/missing（todo 不影响）；1 = 有 drift/missing；2 = 连宿主都没找到（CI 里应视为环境问题）。

## 变体表

`core/variants/<id>.json` 是数据，不是代码：

```json
{
  "id": "0.2.2-rc.1",
  "match": { "versionPrefix": "0.2.2", "requiresPackages": ["dsh-tools"] },
  "disabledIds": [87],
  "notes": "为什么关掉这条 / 这个版本上要注意什么"
}
```

匹配器支持 `layout`、`versionPrefix`、`requiresPackages`、`forbidsPackages`、`requiresNeedles`。
都不中则落 `_default.json`，doctor 标 `fallback`——这本身就是「该加变体了」的信号。

加一个宿主版本 = 加一个 json 文件。**不要**在 planner 里写 if-else，否则每加一个版本就要改代码，
又回到 pattern 匹配的老路。

## 升级 SOP（30 分钟以内跑完）

```bash
git -C /path/to/upstream fetch --tags           # 或拿到新 tarball
node scripts/vendor-sync.mjs /path/to/upstream  # 重裁 vendor，写 PIN.json
node console/cli.mjs cap                         # 看事实变了哪些：布局/版本/关键句式
node console/cli.mjs doctor                      # 三态；预计 1~2 秒
```

- 只有 `drifted/missing` 的条目需要动；逐个决定「改变体表 / 改 pattern / 退役」。
- 退役不删记录：在 `core-set.json` 里去掉，并在 `docs/ROADMAP.md` 记一行原因。
- 30 分钟跑不完，说明核心集该继续砍——这是政策，不是建议。

## vendor 的纪律

- 不改字节（包括注释、格式、行尾）。
- 不把自己的补丁塞进 vendor：我们的补丁放 `core/patches/`（格式与 vendor 一致，doctor 会一起跑）。
- 不把 vendor 当库 import 之外的用途；它没有类型、没有测试，只有 pattern。
- 上游与我方 id 撞号时，以 vendor 为准，我方改用 `1000+` 段。

## 什么永远不进 core

- 桌面端更新交接、installer 路径、WSL/VMware 环境适配；
- rewind / session queue / 客户端 bundle 热更这类「体验修复」；
- 品牌化措辞中性化（上游叫 `*_NEUTRAL` 的那批）；
- 任何带产品 UI 的东西。
