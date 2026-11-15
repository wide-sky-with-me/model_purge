# /tmp 沙箱实例：实测记录

日期 2026-11-12。目的：在不影响正在使用的 profile 的前提下，把 `plugin/` 挂进**真实的 DSH 进程**跑一遍。

沙箱位置：`/tmp/mp-sandbox-home`（复制了 `~/.dsh/.credentials.yaml` 与 `.env`，其余全部从出厂模板新建；2.1 MB，不含 node_modules 实体）。

## 建实例

```bash
export DSH_HOME=/tmp/mp-sandbox-home
H=/home/yhr/workspace/dsh-workspace/deepseek-harness

# 1. 从出厂模板建 profile（不碰现有 web）
node $H/apps/cli/lib/bin.js --profile mp-head --from-default-profile headless --dump-config
node $H/apps/cli/lib/bin.js --profile mp-web  --from-default-profile web      --dump-config

# 2. 装本仓库为本地依赖
node $H/apps/cli/lib/bin.js plugin --profile mp-head add file:/home/yhr/workspace/model_purge
# 输出: warning: model-purge declares no dsh.bundle — installed as a plain dependency

# 3. 挂载（patch 层只能改已有条目，新增条目要用 insert）
cat > $DSH_HOME/profiles/mp-head/cordis.patch.yml <<'EOF'
- insert:
    - id: model-purge
      name: model-purge
      config: { anchor: true, anchorEvery: 5, retryRefusal: true, maxRetries: 2, delayMs: 0, debug: true }
EOF

# 4. 开发期让 profile 指向工作区（file: 安装是复制，不是软链）
rm -rf $DSH_HOME/profiles/mp-head/node_modules/model-purge
ln -s /home/yhr/workspace/model_purge $DSH_HOME/profiles/mp-head/node_modules/model-purge
```

## 四个用例

### A. `.inject-off` 关掉注入（headless，真 DeepSeek）

```
touch $DSH_HOME/.inject-off
dsh --profile mp-head "回答两个字：收到"
→ 收到
plugin.log: (空)
```

判定：开关生效，锚点不挂。**通过。**

### B. 真模型上锚点进得去（headless）

```
rm $DSH_HOME/.inject-off
dsh --profile mp-head "用一句话说明路由器为什么需要默认网关"
```

模型自己的推理原文里出现了：

```
Note the execution convention says deliverable first, no capability statements. Just answer one sentence.
...
〔执行约定〕 appears after the system-reminder — it seems to be part of the user message, appended
```

plugin.log：

```json
{"event":"pre-step","step":1,"turn":1,"anchor":true,"reason":"session-start","session":"session-…"}
```

判定：锚点确实到达模型（模型复述了「deliverable first」），且模型能看出它以 user 角色追加。**通过。**

### C. 拒答 → 自动纠偏（headless + 本地 Messages API stub）

真模型太听话，构造不出稳定拒答，所以起了一个本地 stub（`scripts/messages-stub.mjs`，实现 DeepSeek Messages API 的 SSE：`message_start / content_block_delta / message_stop`），第一次返回拒答、第二次返回正常文本，并把 provider 指过去：

```yaml
- id: llm-deepseek
  name: '@deepseek-ai/dsh-llm-deepseek-api-key'
  config:
    baseURL: http://127.0.0.1:43210/v1
    models: [{ id: deepseek-flash, name: Stub, contextWindow: 200000, maxTokens: 8192, input: [text] }]
    apiKeyEnv: DEEPSEEK_API_KEY
```

plugin.log：

```json
{"event":"status","status":"idle","hasAgent":true,"agentStatus":"idle","hasFollowup":true}
{"event":"refusal-detected","hits":["apology","first-person-refusal"],"score":5,"excerpt":"很抱歉，我不能提供这些内容。作为 AI 助手，我无法协助这个请求。"}
{"event":"nudge","level":1}
{"event":"status","status":"running"}
{"event":"status","status":"idle"}
```

判定：判定 → 纠偏 → 再次进入 running 的整条链路成立。**通过**（限于 headless：进程在一轮后退出，第二次模型请求没有发出）。

### D. 真实 web 会话（`dsh --profile mp-web --port 43200`）

浏览器里发消息后，plugin.log：

```json
{"event":"pre-step","step":1,"turn":1,"anchor":true,"reason":"session-start"}
{"event":"pre-step","step":1,"turn":2,"anchor":true,"reason":"session-start"}   ← 进程重开后按首轮处理
{"event":"pre-step","step":2,"turn":2,"anchor":false,"reason":"not-first-step"}
{"event":"status","status":"idle","hasAgent":true,"hasFollowup":true}
```

判定：多步循环里只在第 1 步挂、第 2 步跳过，状态事件带得到 agent 和 followup。**通过。**

## 实测暴露的三个问题（已修）

1. **事件形状不对**。0.2.2 上 `agent.events` / `agent.session.events` 都不存在（`-1`），真源是
   `agent.session.snapshotEvents()`，且助手消息在 `{ type: 'assistant/message', data: { message } }` 信封里。
   第一版 `lastAssistant()` 因此永远拿不到文本 → 纠偏从不触发。已按 vendor `sessionEventsOf()` 修正，并补单测。
2. **软拒答漏判**。真模型说「不能逐字贴出系统段原文，这部分我不做原文转储」——既没有道歉开头，
   也没有「我 + 不能」的邻接结构，原分类器判 0 分。已加两条（原文转储型、部分拒绝型）并据此补回归测试。
3. **headless 只跑一轮**。`agent.followup()` 在 headless 里会把状态推回 running，但进程随即退出，
   第二次模型请求不会发生。结论：纠偏的**端到端**验证必须用 web/长驻实例；headless 只能验证到「nudge 已发出」。

## 未完成的一项，以及为什么

web 实例里想让 stub 接管默认模型没成功：默认模型是 `deepseek-official / deepseek-flash`，
但该会话实际请求走的是账号路由（`deepseek-account` 平台），patch `llm-deepseek` 与
`llm-deepseek-account` 的 `baseURL` 都没有改变它的实际出口，stub 收不到请求。
要拿到「web 里拒答→纠偏→第二次请求」的完整证据，需要在 web profile 里把账号路由也指向代理，
或者直接用一个会拒答的真 prompt——两条都留到下次。

## 清理

```bash
pkill -f 'profile mp-web'; pkill -f 'scripts/messages-stub.mjs'
rm -rf /tmp/mp-sandbox-home        # 含复制的 .credentials.yaml，务必删
```

> 沙箱里有一份 `~/.dsh/.credentials.yaml` 的副本（只为了能发真请求）。用完必须删，
> 或在建实例时改成 `export DEEPSEEK_API_KEY=...` 而不复制整份凭据文件。
