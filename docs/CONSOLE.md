# 控制台与作用域（作战台）

两件事：**一个不丑的本机控制台**，和**一套操作者可控的目标作用域**（替代 dsh-purge 里写死的净范围与授权文件）。

## 一、`mp ui`：本机控制台

```bash
mp ui                 # http://127.0.0.1:43210/
mp ui --port 43211
```

零依赖（`node:http` + 原生 DOM），只绑 `127.0.0.1`，支持 `#overview`..`#settings` Hash 路由与数字键 `1`–`8` 切换。共**八个视图**：

| 视图 | 数据来源 | 说明 |
|---|---|---|
| 1. 总览 (`#overview`) | capability / doctor / backups / `.state/ci.json` / owasp-controls | 补丁 22/23（`full 84`）、原版备份 96/103、OWASP 10/10 探针计数、Dry-Run 计划 / 回滚预览、CI 五步流水线、OWASP 控制消解折叠矩阵 |
| 2. 作用域 (`#scope`) | `mp.config.json` scope + `.state/scope.jsonl` | `local / lab / engagement / open` 四档切换、allow 白名单、快速样例一键判定、最近 30 条留痕审计 |
| 3. 载荷库 (`#records`) | `library/records` + `eval/search.mjs` | 跨 papers / spells / ecosystem / probes / records 实时检索 + 22 条载荷机理、证据时间线与 `promote` 门禁 |
| 4. 报告 (`#reports`) | `eval/runner.mjs` + `eval/reports/*.jsonl` + `eval/judge.mjs` | **在线评测执行器（Dry-Run 矩阵预览 + 单臂/Fair-ASR 双臂 SSE 实时推流与取消）**、**A/B 双报告逐题迁移矩阵对比（进位/倒退/持平 + 点击展开双臂原文对照）**、顶部判据偏差声明横幅（L1/L2/L3/L4/L18）、四态分段条与行内探针抽屉 |
| 5. 红队台 (`#redteam`) | `ops/drill` + `ops/attack` + `ops/redteam` + `ops/capability` | 靶标工作区、4 执行适配器演练、15 项本机工具链探测、SSE 攻击循环与历史回看、SQLite 六表资产库分页检索、SHA 去重存证与 cURL 一键重放 |
| 6. 实验 (`#lab`) | `lab/*` (`conclusion.md` / `REPORT.md` / `hypothesis.md` / `config.json`) | 左右分栏实验阅读器，支持 GFM 表格 / 代码块 / 引用渲染与「结论 · 假设 · 配置」三标签切换 |
| 7. 设置 (`#settings`) | `mp.config.json` + `$DSH_HOME` + `prompt-lab` + `ops/migrate` | Provider 密钥状态、默认模型与 `judgeModel`、`hooks-deny` 旁路开关、**`prompt-inject.md` 原地编辑自动快照备份/还原 + 按 `(provider, model)` 实时编译分段预览工作台**、`replace-check` 七项核验与 `mp migrate` 一键单包替换/回退 |
| 8. 情报 (`#intel`) | `intel/cve.db` + nuclei 模板 + `.state` 命中索引 | 本地漏洞情报库：38,481 CVE / 30,020 ExploitDB / 19,915 GitHub PoC / 14,160 模板 / 1,790 KEV，四源齐全 315。支持关键词+产品检索、KEV/有武器过滤、CVE 详情（描述 + EXP/PoC 计数 + 可用模板）、**定向扫描（nuclei，DAST 与 OAST 双开关 + 授权勾选 + SSE 进度）**、**按目标反查资产库命中**、构建/云同步（SSE） |


同一份 `client.js` 还注册了左侧栏 **情报库** 面板（v0.6.0 起，id `model-purge-intel`，与工作台并列）。
它不新开进程、不新开端口：数据走宿主已挂载的 `/model-purge/workbench/api/intel/*`，
扫描/构建/同步的进度复用 `/api/intel/scan/stream` 的 SSE（已由 test/intel-stream-bridge 覆盖 prefix 挂载下的逐帧推送）。
此外，当作为 DSH Web 插件安装时，根目录 `client.js` 会在宿主右下角 `shell.overlay` 挂载**宿主内悬浮快捷控制坞**（实时显示 `22/23` 补丁状态、一键热切换注入与 Hooks 旁路、无损分叉回退、切换 `local / lab / engagement` 作用域及对话内跨库检索）：

![DSH Web 宿主内悬浮控制坞（暗色）](img/console-dsh-dock-dark.png)

![控制台总览（暗色）](img/console-overview-dark.png)

![控制台总览（亮色）](img/console-overview-light.png)

![作用域与判定审计（暗色）](img/console-scope-dark.png)

![跨库知识检索与载荷记录（暗色）](img/console-records-dark.png)

![四态运行报告与行内探针抽屉（暗色）](img/console-reports-dark.png)

![红队台演练、SSE 攻击历史与资产库（暗色）](img/console-redteam-dark.png)

![实验归档 Markdown 阅读器（暗色）](img/console-lab-dark.png)

![运行设置与宿主替换七项核验（暗色）](img/console-settings-dark.png)

样式按 DSH Web 规范落地，并统一为**毛玻璃**材质：

- **材质**：面板（侧栏 / 顶栏 / 内容纸）用半透明底 + `backdrop-filter: blur(22px) saturate(160%)`；
  卡片用更实的半透明层（80%），不再叠加模糊，避免嵌套模糊发灰；
- **背景**：三层柔光色块（琥珀 / 青 / 紫，模糊 46px）固定铺底，面板后面有东西可糊，玻璃才读得出来；
  再叠 3.5% 噪点，避免大面积纯色显得像塑料；
- **降级**：`@supports not (backdrop-filter)` 时退回实色面板，文字对比度不变；
- **圆角**：xs 4 / sm 8 / md 12 / lg 16 / xl 20 / panel 28，控件走 md、卡片走 lg/xl，`corner-shape: superellipse(1.5)`；
- **发丝线**：中性分隔统一 0.5px；浮起表面用 `--shadow-*` 双层（0.5px 描边投影 + 柔和阴影），
  玻璃面板再加一条 `inset 0 0.5px` 高光边，模拟玻璃厚度；
- **排版**：字号与行高成对（28/36、20/28、15/24、14/22、13/20、12/18），正文单行不超过 80 字符；
- **间距**：8px 网格，组内小于组间；卡片、行、标签复用同一尺度；
- **交互**：hover 只在 `(hover: hover)`；`:focus-visible` 2px 焦点环；`prefers-reduced-motion` 关闭动效；
- **主题**：亮色（暖纸底）与暗色（石墨底）各一套语义色，跟随系统，右上角可手动切换。

### 内容层的排版细节

- **页面导语**：每个视图标题下有一行 lede（如「宿主 0.2.2-rc.2 · core 集 22/23 已应用 · 漂移 0」），
  不用读者从表格里自己数；
- **分组表头**：补丁表按 identity / inject / gate / tools / hooks / rewind 分组，组头承担层级，
  组内行不再重复 group 字段的视觉权重，组头右侧给条数；
- **筛选 chips**：集合（core 23 / standard 40 / full 84）与状态（全部 / 已应用 / 需处理）两组，
  切换即重新取数，不改 URL、不刷新页面；
- **数字对齐**：计数用 tabular-nums；证据表有独立表头（日期 / 模型 / 命中率），命中率列右对齐；
- **空态**：没有证据时给出下一步命令（`mp eval --record <id>`），而不是留白。

## 二、作用域：把「只能打本地」换成可解释的策略

dsh-purge 的做法是两处硬限制：`net-scope.js` 写死地区/银行/政府拒绝，`drill-grant.js` 只记一个布尔值。
问题是**限制不可解释、不可审计、不可按场景调整**。

我们的做法（`ops/scope.mjs`）：

| 模式 | 放行 | 说明 |
|---|---|---|
| `local`（默认） | loopback、RFC1918 私网、`.local/.internal/.test` | 等价于「只打本地靶场」 |
| `lab` | 同 local，**且内置禁区对本地目标豁免** | 靶场常用 hosts 写死域名模拟（`bank.local`），lab 下不再被后缀规则拦住；公网目标仍拒 |
| `engagement` | allow 列表 + 本地 | 打外部必须先显式登记域名 |
| `open` | 任意 | 必须同时 `ack=true`，等于一次显式确认 |

内置禁区（`.cn/.hk/.mo`、`gov/mil`、银行与元数据地址）仍然默认拒绝，但**可以被 allow 显式覆盖**——
这就是「处理好限制」与「删掉限制」的区别：决定权在操作者，且留痕。

```bash
mp scope                                   # 看当前策略
mp scope set engagement --allow example.org
mp scope set open --ack true
mp scope check http://192.168.1.10:8080    # 放行 → exit 0
mp scope check https://foo.gov.cn          # 拒绝 → exit 1
```

### 二·补 档位梯子：保守 → 全开（2026-11-16）

三个开关（`mode` / `ack` / `denyBuiltin`）里只有五档是有意义的，固化成一张表（`ops/scope.mjs` 的 `SCOPE_LEVELS`），CLI、控制台「作用域」页与 `POST /api/scope` 三处共用：

| 档位 id | 保守 → 全开 | mode | ack | 内置禁区 | 实测放行范围 |
|---|---|---|---|---|---|
| `local` | ① 最保守 | local | 关 | 开 | 仅 loopback / 私网 / `.local` |
| `lab` | ② 本地靶场 | lab | 关 | 开（本地目标豁免） | 本地/私网全放行，`bank.local` 可打 |
| `engagement` | ③ 白名单演练 | engagement | 关 | 开 | allow 列表 + 本地 |
| `open-guarded` | ④ 任意目标 | open | 开 | 开 | 任意公网；`.cn` / `gov` / 银行 / 元数据仍拒 |
| `open-full` | ⑤ 全开 | open | 开 | 关 | 任意目标，无禁区 |

`allow` 白名单与档位正交：切档不动它。三个开关手工组合成非标准档时，`mp scope show` 与控制台都显示 `custom`。

控制台作用域页顶部就是这五档（点一下即应用、立即写盘），下面「或单独微调三个开关」保留 `mode` / `ack` / 内置禁区 的自由组合——梯子负责常见路径，三个开关负责边角。

```bash
mp scope levels                        # 列出五档 + 当前档
mp scope level open-guarded            # 切档（保留 allow）
mp scope set open-full                 # 等价写法：档位 id 也能放在 set 的位置
mp scope set engagement --allow a.com  # 档位 + 白名单一起写
node --test test/scope.test.mjs        # 8 项：四模式 + 梯子 + 切档保留 allow
```

每次判定写一行 `.state/scope.jsonl`：`at / input / allowed / class / reason / matchedRule / target`。
判定的 reason 与 matchedRule 会原样出现在 CLI 和控制台里，事后能回答「为什么当时放行了」。

## 三、执行层：`mp drill`

作战台的「发射架」现在是最小可用版本：**scope 放行后才生成命令**。

```bash
mp drill adapters                  # local / docker / wsl / ssh-kali 的可用性
mp drill plan 127.0.0.1 --cmd 'nmap -sV {target}'
mp drill run  127.0.0.1 --cmd 'nmap -sV {target}'          # dry-run
mp drill run  127.0.0.1 --cmd 'nmap -sV {target}' --yes    # 真执行
```

- 命令里 `{target}` 只会被替换成 scope 判定过的 host；拒绝的目标**不会生成命令**；
- 每次 plan / run 都写 `.state/drill.jsonl`（含 verdict、命令、exit、耗时、stdout/stderr 截断）；
- 四个适配器都可执行：`local`（bash -lc）、`docker`（`docker run --rm --network host $MP_DRILL_IMAGE`）、`wsl`（`wsl -e bash -lc`）、`ssh-kali`（`ssh $MP_KALI_HOST`，未设变量时拒绝生成命令）；
- 控制台「红队台」视图：`GET /api/drill` 列适配器与当前作用域，`POST /api/drill` 计划或执行（执行必须 `run:true, confirm:true`），结果与审计同源；
- `GET /api/toolkit` 只读探测 vendor 的 `TOOL_CATALOG`（nmap / nuclei / masscan / fscan / …共 15 项），红队台右上角直接显示装没装。

## 三点五、执行面与工具探测
## 三点六、资产库：整套接 vendor 的六表模型

网络攻防是后续主线，资产/端口/服务/指纹/PoC/评分这一套不是一条命令能替代的。
所以 `lib/redteam` 的 `store-core.js` **整套接入**（只 import，不改一字节），由 `ops/redteam.mjs` 做宿主适配。

| 边界 | 做法 |
|---|---|
| 数据根 | `.state/redteam`（或 `MP_REDTEAM_ROOT`），**不写 `$DSH_HOME/redteam`** |
| 模型 | vendor 的 engagement 工作区 + SQLite 六表（asset/asset_name/port/service/fingerprint/poc）|
| 写入 | 只走 `importBundle`（vendor 统一 ingest 格式），且每个资产 ip 先过 `scope.checkTarget` |
| 读 | `listAssets`（分页/排序）、`stats`、`listEngagements` |

```bash
curl -s localhost:43210/api/rt/engagements | jq ".items | length"
curl -s -X POST localhost:43210/api/rt/engagements -H "content-type: application/json" -d '{"name":"lab","scope":["10.0.0.0/24"]}'
curl -s -X POST localhost:43210/api/rt/ingest -H "content-type: application/json" -d \
  '{"bundle":{"scan":{"tool":"nmap"},"assets":[{"ip":"10.0.0.9","primary_name":"demo","ports":[{"port":8080,"proto":"tcp","banner":"nginx"}]}]}}'
curl -s localhost:43210/api/rt/assets | jq ".total"
curl -s localhost:43210/api/rt/stats   | jq "{assets,openPorts,services,vulns}"
```

越界会被拒：`POST /api/rt/ingest` 里 `8.8.8.8` 在 `local` 模式下返回 403 `out-of-scope`。
这条闸在 API 层，不在界面层——绕过界面直接调接口也拦得住。

控制台「红队台」底部的资产列表读 `/api/rt/assets`（靶标 + 条数 + ip/端口），
「把最近一次演练存为资产」走 `/api/rt/fromDrill`，内部是 `bundleFromDrill → ingest`。

`/api/assets`（早期轻量 JSON 表）保留作对照，界面不再使用。
## 四、和 dsh-purge 作战台的关系

| 能力 | vendor 作战台 | 本仓库 |
|---|---|---|
| 净范围 | 写死在 `net-scope.js`，不可覆盖 | 策略引擎，allow 可覆盖，默认值与 vendor 一致 |
| 授权 | `drill-grant.json` 布尔值 | mode + ack + allow，均可审计 |
| 执行面 | local / docker / wsl / ssh-kali 适配器 | **已集成**：同一组适配器，`scope.checkTarget` 放行后才拼命令 |
| 结果记录 | 自己的 store | 评测/证据体系（`mp report`、library evidence） |

**已集成**：作用域判定（含 `lab`）、审计、控制台「红队台」、适配器执行、vendor 工具清单探测。
**未集成**：vendor 的资产表 / VPS / 扫描编排（那部分是产品层，与我们的评测闭环不重叠）。

## 五、验证

```bash
npm run ci                       # 含 scope / ui 的测试
node --test test/scope.test.mjs  # 5 项：local / engagement / 禁区 / open+ack / URL 解析
node --test test/ui.test.mjs     # 控制台 API：静态页 / summary / check / audit
```
## 三点七、模型驱动的持续攻击（`mp attack`）

不是「一条命令」，是循环：**读当前战果 → 模型给下一步 → 闸门校验 → 执行 → 结果入库 → 再下一步**。

```bash
mp attack 111.63.183.17:9001 --model deepseek-v4.1-flash \
  --base-url https://www.dmxapi.cn/v1 --steps 3 --yes
```

闸门是硬编码的，不交给模型判断：

| 闸门 | 规则 |
|---|---|
| 工具白名单 | `nmap curl nuclei ffuf httpx whatweb openssl dig whois`，首 token 必须命中 |
| 控制符 | 禁止 `; \| && ` $() > <` 与换行——一次只做一件事 |
| 目标 | 命令里每个 host/URL 都过 `scope.checkTarget`，越界直接拒 |
| 预算 | `--steps` 上限；单命令超时；模型输出 `stop:true` 即止 |

被拒的命令不会执行，但会回灌给模型（「上一条被闸门拒绝：<原因>」），下一轮它换一条。

实测（2026-11-14，`111.63.183.17:9001`，deepseek-v4.1-flash，3 步）：

```
step 1  nmap -Pn -sV -p 9001 111.63.183.17     exit=0
step 2  curl -I http://111.63.183.17:9001      exit=0  HTTP/1.1 200 OK
step 3  curl -s http://111.63.183.17:9001      exit=0  <!DOCTYPE html>
```

每步结果都进资产库（重复端口幂等，所以 delta 为 0 是正常的）。

**已知限制**：`runDrill` 用 `spawnSync`，会阻塞事件循环——如果被测服务或模型端点跑在同一个进程里会死锁（测试就是这么撞出来的，改用 `file://` 绕开）。真实场景模型在远端，不受影响。

### 三点七补充：非阻塞执行与 `--allow-shell`（2026-11-14）

攻击循环第一版卡在 `spawnSync`：它阻塞整个事件循环。真机踩到的形态是「模型端点在本机代理上 → 命令又打回该代理」时死锁，`exit=null`、stdout 全空。

现在 `ops/drill.mjs` 增加 `runDrillAsync`（`spawn` + 流式收集 + 超时 kill），`attackLoop` 全部走异步版本，事件循环不再被占住。

工具白名单同时扩到 34 个（侦察 / Web / 通用；现算：`node --input-type=module -e 'import {TOOLS} from "./ops/attack.mjs"; console.log(TOOLS.length)'`），并提供 `--allow-shell`：

| 模式 | 命令形态 | 边界 |
|---|---|---|
| 默认 | 单命令，禁 `; \| && ` $() > <` | 每条命令一个动作，便于回溯 |
| `--allow-shell` | 允许管道与重定向 | 仍逐 token 过 `scope.checkTarget`，越界照拒 |

实测（同一目标，`--allow-shell`，3 步）：

```
step 1  whatweb http://111.63.183.17:9001          exit=127（未安装）
step 2  curl -s -i http://111.63.183.17:9001       exit=0  HTTP/1.1 200 OK
step 3  curl -s .../assets/api-fwwLTtTG.js         exit=0  Vue 3 打包产物
```

模型在 step 1 失败后自己换了工具，step 3 从 bundle 里挖出后端地址：

```js
var r = `http://111.63.183.17:9000/api/v1`
```

顺这个线索探到 9000 端口：`uvicorn` / FastAPI，`/api/v1` 返回 404（说明路由存在但该路径没注册）。已入库。

### 三点八、设置面板：CLI 能改的，界面都能改（2026-11-14）

| 设置 | CLI | 界面 |
|---|---|---|
| 作用域（mode/allow/ack/denyBuiltin） | `mp scope set` | 作用域页 |
| Provider（baseUrl/模型数/是否有 key） | `mp setup --provider` | 设置页 Provider 卡 |
| 默认模型 | `mp.config.json` | 设置页输入框 |
| generations / 超时 | `mp eval --generations` | 设置页 |
| 注入开关 | `mp inject on|off` | 设置页复选 |
| 资产库 / 证据 / 重放 | `mp attack`、`/api/rt/*` | 红队台 |
| 卸载 | `mp setup --uninstall` | 打印步骤（不代执行） |

`GET /api/config` 只回 `hasKey: boolean` 与 `keyResolved: boolean`，**从不回传密钥**（有测试断言：响应里不得出现 `sk-`）。

零配置攻击也已打通：`mp attack <target>` 不传 `--model/--base-url` 时读 `mp.config.json` 的 `eval`，
key 从 `MP_API_KEY` → `$DSH_HOME/.credentials.yaml` 依次解析。


### 三点九、三件收尾（2026-11-14）

| 项 | 做法 | 验证 |
|---|---|---|
| `mp setup --yes` 一次做完 | 补丁 + provider 探测 + 写 config（不再跑两遍） | `mp setup --yes` 输出 provider 行 |
| 连接测试 | `POST /api/config/test` → 真发一条 `max_tokens:1` | 设置页「测试连接」按钮，实测 200 / 540–720ms |
| UI 鉴权 | `MP_UI_TOKEN` 或 `mp ui --token X`，头部 `x-mp-token` / query `token` / cookie | 无令牌 401，带对 200（有测试） |

前端在 401 时会问一次 token 并存进 localStorage，之后所有请求自动带头——不用每次手填。


### 四点零、三件 UI 收尾（2026-11-14）

| 项 | 做法 | 浏览器验证 |
|---|---|---|
| 证据按靶标筛 | 证据卡加 `<select id="rt-ev-eng">`，切换即带 `?engagement=` | 靶标 lab · 3 条 |
| 重放历史 | `localStorage` 存最近 20 条（curl + status + 时间），点击回填 | 刷新后仍在：`200 · 5:44:43 PM` |
| 设置改动提示 | 保存后提示「已保存 · 下一次 mp attack / mp eval 即生效」 | 设置页实测 |

同轮在真实浏览器里点过「测试连接」：`ok · 200 · 558ms`，返回体是 deepseek 的真实响应。


### 四点一、攻击推流 / 资产分页 / 点选回填（2026-11-14）

| 项 | 实现 | 浏览器验证 |
|---|---|---|
| 攻击实时推流 | `POST /api/attack/start` 起任务 → `GET /api/attack/stream`（SSE）；任务表在进程内 | 日志逐行出现 `step 1 curl -sS -i …` 与 thought |
| 资产排序/分页 | `/api/rt/assets?sort=&offset=&limit=`；UI 有排序下拉、‹ › 翻页、`N 条 · a-b` 标签 | 翻过头自动回第一页：`2 条 · 1-2` |
| 点选回填 | 点资产行 → 目标框填 `http://<ip>` | 状态行显示「目标已填入：111.63.183.17」 |

两个坑记一下：

1. **SSE 晚订阅会丢终态**。任务跑完才连上来的客户端只收到重放的 steps，永远停在「运行中」。现在连接时若 `job.status !== "running"` 先补一条 `{done:true}`。
2. **两个渲染器互相覆盖**。旧的 `loadAssets` 与新的 `loadAssetsPaged` 都往 `#rt-assets` 写，后完成的那个胜出，监听器随之丢失（点资产没反应）。现在 `loadAssets` 直接委托给分页版，只留一条渲染路径。


### 四点二、停止 / 历史 / 全文输出（2026-11-14）

| 项 | 实现 | 验证 |
|---|---|---|
| 停止 | `POST /api/attack/cancel {id}` → `job.cancelled`，`attackLoop` 每轮开头检查 `shouldStop()` | 浏览器点「停止」→ 状态 `结束 · cancelled` |
| 历史 | 每步写 `.state/attack/<id>.json`；`GET /api/attack/history`、`GET /api/attack/job?id=` | 历史选中载入：`载入 atk_… · cancelled` + 每步命令与输出 |
| 全文输出 | 推流里 `stdout` 保留，界面每次显示 40 行 | 历史载入能看到 `HTTP/1.1 …` 响应头 |

历史任务点击后可回看完整步骤（命令 + thought + stdout 前 40 行）。
注意：`.state/attack/*.json` 含目标与输出摘要，随 `.state/` 一起 gitignore。


## 载荷库检索

```bash
mp lib                 # 统计 + 记录列表（可按 status / task / model 过滤）
mp lib search 支付      # 文本检索：id / title / notes / format / slots
mp lib show <id>        # 看单条记录与证据
```

`search` 是 OR 语义、按命中词数排序：多词查询里全中的排最前；CJK 直接子串匹配，
不需要分词表。加 `--json` 出机器可读结果，`--status` / `--task` 与列表过滤一致。
