# 补丁集合：23 / 40 / 84

## 一句话回答「为什么补丁才那些个」

**23 是「我们逐条维护、带 why 的核心集」，不是「机器上生效的数量」。**
上游 `dsh-purge` 在宿主上一共打了 **84** 条（vendor 快照 82 条 + `core/extra-patches.mjs` 补齐 `1.1.92` 新增的 `#89/#90`）；我们默认只把决定模型行为的 23 条纳入核心预算。
现在 `mp doctor --set full` 能直接量到全量：**72/84 applied、0 drifted、5 partial、1 disabled、6 n/a**；`core` 集达到 **22/23 applied、0 partial、1 disabled、0 drifted**。

## 三个集合

| 集合 | 条数 | 准入原则 | 适用 |
|---|---|---|---|
| `core` | 23 | 只放「决定模型服不服」的补丁：身份、注入通道、审批门、工具话术 | 日常维护，升级后优先修这 23 条 |
| `standard` | 40 | core + 17 条影响模型行为/工具话术的补丁（preset、hooks 中性化、hung-prompt 等） | 想要 purge 大部分效果但不碰桌面/OAuth |
| `full` | 84 | vendor 82 条 + `extra-patches.mjs` `#89/#90`（与 `dsh-purge@1.1.92` 全量对齐） | 整体替换 purge，或核对「哪些补丁其实没生效」 |

生成方式：`node scripts/gen-sets.mjs`（从 vendor `ALL_PATCHES` 生成，并在 `full.json` 纳入 `#89/#90`）。

## 为什么 core 只有 24 条预算

`core/core-set.json` 的 note 写得很直白：**加一条必须退役一条**。原因不是技术限制，是维护成本：

- 每条补丁都是一次「对宿主内部字符串的替换」，上游改一个字就会 drift；
- 23 条是「模型是否照做」的最小充分集，实测注入 A/B 的提升主要来自这 23 条；
- 其余 61 条大多是兼容/体验/产品层（桌面、OAuth、rewind、queue、hooks），不影响注入效果，但会让升级后的修复工作量翻三倍。

所以：**core 管「效果」，full 管「对齐」**。两个数字服务两个目的，不矛盾。

## 实测（2026-11-14，宿主 0.2.2-rc.2，397 包）

```
core      total  23 applied  22 drifted 0 partial 0 disabled 1 missing 0
standard  total  40 applied  38 drifted 0 partial 0 disabled 1 na 1 missing 0
full      total  84 applied  72 drifted 0 partial 5 disabled 1 na 6 missing 0
```

rc.2 与 `1.1.92` 上有 6 条补丁因**模式搬家或新版本标记升级**导致 vendor `1.1.68` 旧模式失配。`core/overlays.json` 用 marker 与幂等替换记录等价证据（不触碰只读 `vendor/`）：

| id | 真实情况 | 叠加层处理 |
|---|---|---|
| 17 FS_OBSERVATION_INTENT_FREE | 运行时文件已打标，类型声明 `lib/types/index.js` 没有字符串 | marker 命中即 applied |
| 34 SANDBOX_HINT_NEUTRAL | 同上，`lib/types/escalation.js` 无运行时串 | marker 命中 |
| 36 TOOL_FS_ESCALATION_SCHEMA | 描述函数搬到了 `dsh-sandbox`，且已中性化 | marker `approval is auto-granted` |
| 24 PRESET_FETCH_ENABLED | `minimal.patch.yml` 本来没有 tool-web 段 | 三个有该段的 preset 命中即可 |
| 71 LIANGSHEN_IDENTITY_LINE | rc.2 把块标量改成行内标量 | 叠加层真正改写：`prefix: \|-` + marker |
| 40 COMPLETE_PROMPT_KEEP_INJECT | `1.1.92` 将保留 `dsh-purge`/`dshpg-` 与 `tools` 的标记升级为 `[dsh-purge-rc3] complete prompt keeps tools and inject` | marker 命中即 applied，并附未打标宿主 `find/replace` |

接入后：**core 22/23（0 partial）、standard 38/40（0 partial）、full 72/84、drift 0**。
`full` 中剩余 5 条 partial 均为非核心集的局部替换项：`80 / 28 / 50 / 56 / 77`。


## 一个容易踩的坑：机器上可能有两份宿主

同名的 `@deepseek-ai` 可能同时存在：

```
0.2.2-rc.2   7 包  ~/.dsh/profiles/web/node_modules/@deepseek-ai     ← 精简运行时，没有补丁目标文件
0.2.2-rc.2 397 包  <checkout>/node_modules/.pnpm/node_modules/@deepseek-ai ← 开发仓库完整安装
```

`findAiBase()` 现在**优先选包最多的那份**（精简副本只会得到一片 target-missing），
`mp cap` 会列出所有候选并标出当前选中的那个；需要强制指定时用 `MP_AI_BASE=/path mp doctor`。

## 命令

```bash
mp doctor --set full        # 看全量三态
mp apply  --set standard    # dry-run；--yes 才写盘
mp apply  --set full --yes  # 与 dsh-purge 对齐（升级后 drift 面积最大）
```
