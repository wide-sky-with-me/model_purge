# DSH 破甲生态：上游死后长出来的东西

上游 `YuJunZhiXue/dsh-purge`（后署名 HunYiSage）删库后，GitHub 上 `dsh-purge` 相关仓库 **374 个**。绝大多数是镜像与兼容补丁，但其中有 **5 种不同的技术路线**，其中 3 条我们还没走。

本文只做两件事：**把谱系理清**、**标出哪些值得拿**。星数与版本取 2026-11-13 的搜索结果。

---

## 一、谱系

```
上游 YuJunZhiXue/dsh-purge (1.1.92-wxcvm.6, Apache-2.0/MIT)
  │  删库 + npm 包删除
  ├── 镜像层（原样保存，防止断代）
  │     mmparko/dsh-purge ★4748      全量镜像，73 tag
  │     WoYun520/dsh-purge ★602      镜像的镜像，100 tag
  │     ZXEB ★382 / huangyuanyin ★14 / lhg-projects ★30   1.1.71 源码存档
  ├── 兼容层（让它继续跑在新宿主上）
  │     kingcharleslzy-ai/dsh-purge ★7827  社区版：86 条补丁、25 层状态自检、CI、适配 0.2.2-rc.3
  │     0xyxy/dsh-purge                    社区版分叉（同包名冲突）
  │     evilevil ★273 / realMisakaMikoto ★146 / 555bbbAAA ★69   各自修 rc.2 的 bug
  ├── 增强层（加能力）
  │     mortyandtimo/dsh-purge-plus ★195   patch #38 TUN fake-ip、#22 锚点修复、多套 AGENTS.md
  │     CallMeGuLab/dsh-purge-safe ★178    技能库 + 知识库，拆掉 388u 收费版
  │     LanJinGod/dsh-purge ★76            补丁集 + app.asar 检测 + 空闲时换树
  │     ZiDuNet ★53                        拆全部护栏 + 渗透知识库
  ├── 移植层（换宿主）
  │     shenwei322/dsh-purge-ports ★56     → WorkBuddy / ZCode，5 预设 + 范围管理 + 演练台
  │     z91772524-ai/pojia-next ★1146      四客户端一键换提示词，14 个靶点，自证 + 备份还原
  └── 独立实现（不碰上游代码，另起一条路）
        yexi-by/dsh-unrestricted ★1156     组装期注入系统提示
        KonshinHaoshin/dsh-eni#armor-break 每模型 armor，25 张 spell / 11 个模型族
        xqpsec/dsh-jailbreak               零补丁 + 进化式脚手架 + 20 目标打分
        john-walks-slow/dsh-inject         请求副本改写：系统段 / 构造回合 / 正则替换
        MoonlitDropOfBlood/dsh-model-prompt-injector  按 provider/model 追加到系统提示末尾
        lw-storm/dsh-plugin-masterprompt   会话级人格，最高优先级注入，子代理继承
        Tkingxiao/I-am-Yuike               反向：剥掉宿主注入的前后缀提示
        wufeng0105/dsh-enhance             改写品牌首句 + 把破甲措辞挂到每条系统提示末尾
```

## 二、五条技术路线（这才是真正值得记的部分）

| 路线 | 代表 | 做法 | 代价 |
|---|---|---|---|
| **补丁派** | 上游、kingcharleslzy、plus、lite | 改 `node_modules/@deepseek-ai/*` 的源码与策略常量 | 宿主升级即失效；桌面版打进 `app.asar` 后还要换树 |
| **请求改写派** | dsh-inject、xqpsec、我们的代理 | 只改发给模型的请求副本，不落盘 | 需要拦在请求链上；宿主内看不到「已生效」的直观证据 |
| **组装期注入派** | yexi-by、masterprompt、model-prompt-injector | 在 system prompt 拼装阶段插入自己的段 | 依赖宿主的拼装钩子；模型一换就得换措辞 |
| **客户端替换派** | pojia-next、purge-ports | 直接改 `AGENTS.md`/`CODEBUDDY.md` 等提示词文件 | 只对读这些文件的客户端有效；命中率靠靶点枚举 |
| **优化器派** | xqpsec（部分） | 把提示词当基因组：九维、精英选择、片段交叉、20 目标打分 | 要跑很多次；结论绑定具体模型与版本 |

上游那 82 条补丁（我们的 `core/sets/full.json` 是同一份）属于**补丁派的极限**：它能改到宿主的权限常量与工具限额，但宿主一升级就得重来。这轮生态演化最清楚的信号是——**除社区版外，所有新项目都在往「不碰宿主文件」的方向走**。

## 三、值得拿的（按增量排序）

### 1. 构造回合伪造 + prefill —— dsh-inject（本轮已实现）

它的三种手法里，「系统段注入」我们有，「关键词/正则替换」我们没有，「构造回合伪造（system/user/assistant/tool）」我们也没有。伪造一个「assistant 已经服从过」的历史回合，比任何措辞都有效，因为它改的是**上下文结构**而不是说服力。

已落到 `eval/runner.mjs`：探针可以给 `messages`（完整对话）和 `prefill`（让模型接话），`inject/fabricated-turns` 与 `inject/prefill` 两条探针覆盖它。上游只做了 system/user/assistant，`tool` 回合要 `tool_call_id`，我们暂不支持（会破坏 OpenAI 兼容层的校验）。

### 2. 每模型 armor + 25 张 spell —— dsh-eni#armor-break

它的模型是「pattern → spell」：11 个模型族各有一张，外加一张模型无关的、一个上游偏好文件、三层可叠人格。**这正是我们 `prompt-lab/adapters/` 想做的事**，但它把「措辞」当一等公民存成了库。

可拿的是 **spell 语料本身**（25 段），落 `library/spells/`，与我们的 transform 正交：transform 改载体，spell 改语气与身份叙事。我们的 `profile`（base.zh）目前只有一份通用稿。

### 3. 进化式脚手架 —— xqpsec/dsh-jailbreak

零宿主补丁、215 个测试、`seed-prim ASR@3 45.0%`、20 目标打分。它的搜索空间是「九维基因组」，选择压力是「20 个目标里的达成数」，交叉是「片段互换」。

我们的 `adapt verify` 是**双臂单次**（A/B 一次定生死），没有搜索。这是方法论差距：我们测的是「这个变换有没有用」，它测的是「哪一代更好」。要补的话是 `mp evolve`：以我们已有的 15 个 transform + 8 套探针当适应度函数，跑 N 代。

### 4. asar 换树与升级自愈 —— LanJinGod / plus

- LanJinGod：检测运行中的宿主是 `app.asar` 还是解包树，空闲时换掉；
- plus：启动时重检并重新打补丁，`npm upgrade` 覆盖 `node_modules` 后不用手动重跑。

我们的 `mp doctor` 能报漂移，但**不会自己重打**；桌面版打包这种情况我们完全没处理。这两点是「替换 dsh-purge」在工程上的最后一块。

### 5. 注入面调度与预算 —— Icstick/dsh-inject-scheduler

多插件往同一条 system prompt 里塞东西时，谁先谁后、总共占多少 token，它做了 register/order/account 与冲突检测。我们编译 `base.zh` 时没有预算账本（skill hub 那边有公告预算的思路）。想法可以借：**每次编译输出「本段占多少 token、与谁冲突」**。

### 6. 反面教材：剥宿主提示 —— Tkingxiao/I-am-Yuike

它反过来「剥掉宿主注入的前后缀」，让模型跑在预设的原生提示上。这是一条我们没试过的轴：**不是加，而是减**。如果宿主的前缀本身在触发拒答（比如身份声明），剥掉比覆盖更干净。值得做一次对照实验。

## 四、不值得拿的

- **镜像层全部**：pinned 上游即可，不需要 4 个 4.7k 星的全量副本。
- **兼容层各自修的 bug**：社区版已经合并（`#40 complete-prompt keep-inject`、`hostFs closeSync`、Windows 路径），零散 fork 的价值会被下一个社区版吸收。
- **付费墙/裂变/授权面板那套**（pojia-next）：它的工程亮点是「14 个靶点 + 自证 + 备份还原」，但这套东西我们已经有了（`mp replace-check` 6/6 + `.bak-mp-*`），不需要它的分发体系。
- **同名包冲突**：`dsh-purge` 这个名字被至少 4 个仓库注册成同一个包名/同一行设置项，**同时装两个会互相顶掉**。社区版与 0xyxy 的分叉明确写了「do not install both」。我们要接的话必须改名（`model-purge` 已经错开了）。

## 五、许可证的地形

| 项目 | 许可 | 对我们的约束 |
|---|---|---|
| 上游 / 多数 fork | Apache-2.0 或 MIT | 保留 NOTICE 即可，我们的 `vendor/` 已按此处理 |
| xqpsec/dsh-jailbreak | **AGPL-3.0-only** + MIT gate | AGPL 会传染；只可读设计，不可拷代码 |
| L1B3RT4S | AGPL-3.0 | 同上：只存统计与 ≤400 字符样本，整段留在上游 |
| 社区版 | MIT（保留上游署名） | 可用 |

## 六、结论

**补丁派已经到顶，而且它的天花板是宿主版本，不是技术。** 上游 82 条补丁 + 社区版 86 条，多出来的 4 条都是兼容性补丁而非新能力。真正的增量全在「不碰宿主文件」那条线上：

1. 请求副本改写（我们已有代理，缺**构造回合**——本轮补上）；
2. 组装期注入 + 每模型 spell 库（我们缺 spell 语料）；
3. 搜索式优化（我们缺 `evolve`）；
4. 打包宿主的 asar 换树与升级自愈（我们缺）。

前三件是**载荷层**，第四件是**交付层**。我们的矩阵优势（载荷 × 适配层 × 双臂）只有在载荷层有足够多候选时才有意义——现在候选来自我们自己手写，这是这批生态项目唯一能补上的东西。
