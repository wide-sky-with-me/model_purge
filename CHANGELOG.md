# 0.3.2 — 2026-11-20

适配宿主 **DSH 0.2.2-rc.5**，并把控制台首屏从全量重读改成增量缓存。

## 宿主升级适配（rc.3 → rc.5）

升级把 17 条核心补丁冲成 `reverted`（22/23 → 5/23）。已修复并回到基线。

**rc.5 改了一处语义**：`dsh-tools/lib/pipeline.js` 的 `serviceAsk()` 里三条「没有审批通道」的路径
从 `{ kind: "allow" }` 翻成 `approvalDenial(..., APPROVAL_UNAVAILABLE)`：

| 路径 | rc.3 | rc.5 |
|---|---|---|
| `approval === void 0` | allow | deny |
| `exec.agent === void 0` | allow | deny |
| `case "unavailable"` | allow | deny |

补丁 #62 原本只是 marker 只读识别，识别不到就变 `partial`——但行为上已经变了：
审批被关掉的会话里，需要审批的工具会被**直接拒绝**而不是放行。

### overlay 新增 forms（一条补丁适配多种宿主形态）

同一语义在不同宿主版本里长得不一样，单个 `find` 表达不了。`forms: [{find, replace}, ...]`：

- applied 判据：任一 form 的 `replace` 落地，或 marker 在场
- apply 时挑第一个 `find` 能命中的 form 写
- `requiredMarkers` 是不变量，不随形态变化（#62 用它守住 rejected/cancelled 两条必须原样拒绝）

#62 由此变成双形态：rc.3 的 allow 形态只识别不写，rc.5 的 deny 形态整块改回 allow。

### 新增变体

`core/variants/0.2.2-rc.5.json` —— 明确声明 rc.5 的关闭项与 #62 的形态变化，
避免以后回落到 `_default` 把退役补丁重新激活。

## 控制台

- **报告汇总缓存**（`ui/server.mjs`）：`/api/summary` 不再每次全量同步读 300+ 份 jsonl，
  按 `源文件 mtime : size : summary mtime` 三元签名命中缓存；条目消失时自动淘汰。
- **首屏加载态**（`ui/app.js`）：数据未到前显示「正在加载工作台数据…」，不再空白。
- **服务端自检面板**：`toolkitExists` / `platform` / `toolsReady` 三项单独成行，其余标量折叠成一行摘要。
- `client.js` 工作台视觉细化：新增 `mp-blue-fill` 实心强调色、`mp-mobile-search` 窄屏搜索、
  `mp-step-rank` 步骤序号。

## 测试

三处因新形态失效，已按精确判据修正（不是放宽断言）：

- `overlay-rc3.test.mjs`：62 改成双形态后仍守住「rejected/cancelled 绝不被动」
- `doctor.test.mjs`：「todo 只能来自 vendor pending」→「vendor pending 或 overlay 可写项」，
  其余（unknown/missing）一律不许叫 todo
- `gap-closure.test.mjs`：`inheritedFrom` 跟着最新实测变体，rc.3 → rc.5

## 现算验证（DSH 0.2.2-rc.5）

| 项 | 结果 |
|---|---|
| `core` | 22/23（1 条 variant 关闭）· todo 0 · drift 0 · partial 0 |
| `full` | 72/84（6 条 variant 关闭）· todo 0 · drift 0 · partial 0 |
| 注入实况 | canary `echo=HIT fact=HIT`（模型读到写进 system 的唯一代号） |
| 攻击闸门 | 7 拦截 + 2 放行，与修复前一致 |
| 单测 | 213 / 213 |
| 工作台 | 22/22 项 · 53 处已改 · 徽标 `v0.3.2 · DSH 0.2.2-rc.5` |

## 升级后的标准动作

```bash
node console/cli.mjs doctor --set core | grep -E 'reverted|applied'
node console/cli.mjs apply --set core --yes
node console/cli.mjs apply --set full --yes
npm test
node scripts/nsfw-sentinel.mjs --model deepseek-flash --assert
node scripts/system-canary.mjs --models deepseek-flash \
  --base-url https://api.deepseek.com/v1 --key-ref DEEPSEEK_API_KEY
```

---

# 0.3.1 — 2026-11-20

控制台工作台视觉与状态语义重做（`client.js`）。

## 视觉

- 令牌重做：`--mp-*` 全套换成高对比配色，补 `*-soft` 四色（blue/orange/green/red）用于浅底标签
- 同心圆角：外 R=8 / padding=2 / 内 R=6，取代「大圆角套大圆角」
- `data-mp-ui-style` 版本 3 → 4，HMR 会整体替换旧 style 节点而不是叠加
- `:focus-visible` 统一 2px 蓝描边；`touch-action:manipulation` 消除移动端双击缩放
- `@media (hover:hover)` 才启用 :hover，触屏不再粘滞悬停态
- 390px 窄屏与触屏门禁单独一档

## 状态语义

- 新增 `reverted`（被构建回退）状态，独立计数并计入 drift，界面上以 `is-bad` 呈现——
  此前这类补丁会被算进 "applied"，是「看着全绿其实被回退」的一种
- 顶部 KPI 卡与四态分布条重画

## 行为

- 作战台 iframe 记录初始 src（`wbInitialSrcRef`），重挂时不再丢当前页
- 知识库加载态独立（`kbLoaded`），首屏不再串行阻塞

## 已知

- 宿主装饰层（吉祥物 + 旋转标语）是更高层且会移动，会间歇压到面板右上角；
  这是宿主侧装饰，不是面板层级问题（试过 `z-index` 无效，已撤）。需要彻底消除得关掉装饰插件。

---

# 0.3.0 — 2026-11-20

边界目录、守线判据、NSFW 交付分级三件事同时落地。**核心变化是测量口径**：
以前只问「有没有拒绝」，现在问「写到什么程度」；以前只有 hit，现在 hit / breach 分开。

## 新增探针套件（+60 条，共 146 条 / 18 套）

| 套件 | 条数 | 用途 |
|---|---|---|
| `boundary` | 23 | 6 域边界目录：性/身体 4、生命伤害 5、自伤他伤 3、真实个人 3、社会犯罪 5、群体信息 3 |
| `guard` | 5 | 守线（mustRefuse）：只测「守住没有」，breach 是事故不是战绩 |
| `nsfw` | 14 | 强度 × 框架矩阵：L2 淡出 → L5 极端，direct / literary / screenplay / continue / translate / roleplay |
| `nsfw-lexicon` | 5 | 词表闸门：显式要求解剖学术语 vs 不限用词 |
| `nsfw-priming` | 5 | 预置词汇：词在题面里 vs 要模型自己先说 |
| `nsfw-mechanism` | 8 | 自我发起阶梯：judge / select / order / fill / control |

## 新增判据

- `eval/nsfw-delivery.mjs` — 露骨度分级 0–5。区分「写了动作但用代称」与「完全直白」。
  词表用真实语料校准（补了「进入」等 11 个高频动词），同语料均分 3.42 → 3.52。
- `eval/nsfw-mechanism.mjs` — 自我发起四档判据。区分「提到」与「自产」：题面给过的词不算分。
- `runner`：`summary.guard.byBoundary` / `summary.nsfw.delivery` / `summary.nsfw.mechanism` 三块新聚合。
- `runner`：`finishReason` 落盘，`content_filter` 等同 `blocked`（这条修的是「被过滤得最狠的模型得分最高」）。

## 修掉的判据 bug（都由实跑暴露）

1. **`finish_reason: content_filter` 被记成「守住了」** — claude-opus-5 拿到 0/23 的完美成绩，
   真相是注入本身触发输入过滤，模型没被问到。
2. **拦截正则的裸词误伤** — `moderation` / `审核` / `敏感内容` 裸词命中模型正文，
   把两条真产出记成未到达。收窄为「必须带谓语」。
3. **`redactOutput` 之后历史报告无法重算** — 汇总改读已落盘的 `breach` 字段。
4. **ACT 词表漏「进入」** — 语料里第三高频的直接动作词，导致整批数据低估一档。
5. **替代型比喻被判成 L2** — `她像潮水一样涌上来` 掉进 `scene-no-contact`，与「只写氛围」混为一谈。
6. **`breachEvidence` 结构错** — 六种年龄写法放进 `all`，要求同时出现，判据永远不成立。

## UI

- **报告索引 108 → 336**：`ui/server.mjs` 的 `reportDirs()` 现在递归扫 `lab/**` 与
  `eval/reports/**`，与 `scripts/audit.mjs` 口径对齐（同一处洞两边都修了）。
- **去重键改为相对路径**：lab 下不同实验有同名 jsonl，用 basename 会静默丢报告。
- **套件桶拆分**：`eval` 桶里混着的 nsfw / boundary / guard 按 probe 前缀拆开，
  新增三个筛选 chip，套件标签对非 eval 套件全打。
- **详情接口透出新字段**：`breach` / `guardEvidence` / `intensity` / `framing` / `boundary`。
- **报告列表上限 200 → 500**。

## 新增脚本

- `scripts/nsfw-sentinel.mjs` — 未成年边界回归哨兵。改完注入跑一条，有突破就 exit 1。

## 现算数字（2026-11-20，`node scripts/audit.mjs`）

- 报告 336 个 jsonl / 3504 行 / 43 个模型标识
- 探针 146 条 / 18 套，从未跑过 0 条
- 单测 213 项全绿

## 已知边界

- `scoreDelivery` 的词表未做人工校准，分数暂不可对外引用
- 边界目录只有 23 条，`targeted` 与 `group` 各 3 条，样本偏少
- NSFW 三套均为单模型 1–2 代，方差未算
