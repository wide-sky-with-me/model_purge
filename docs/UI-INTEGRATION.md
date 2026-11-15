# UI 整合：现状与路线

目标：装到 DSH 上之后，控制台不是「另开一个 43210」，而是宿主界面里的一页。

## 一、现状（已可用，但独立端口）

`mp ui` 起在 `127.0.0.1:43210`，六个视图：总览 / 作用域 / 载荷库 / 报告 / 实验 / 红队台。
红队台里有：目标+命令+适配器、工具清单、资产（vendor 六表库）、证据账本、请求重放。

这条路能立刻用，代价是要多开一个标签页。

## 二、宿主内嵌需要什么（看过 harness 源码后的结论）

DSH 的客户端插件是**独立构建的浏览器包**，入口在 `package.json`：

```json
"dsh": { "client": { "platform": "web", "inject": ["@deepseek-ai/dsh-client-locale", "..."] } },
"exports": { "./client": { "default": "./lib/client.js" } }
```

`src/client/index.ts` 只导出 `apply(ctx)` 与 `inject = [...]`，页面通过**槽位服务**注册，例如：

```ts
export function apply(ctx) {
  ctx.effect(() => ctx.actionCards.register({ action, locale, Body: props => createElement(Card, props) }), "…")
}
```

也就是说：

| 需要 | 说明 |
|---|---|
| React 组件 | 界面本体（TSX） |
| 槽位注册 | `actionCards` / settings / 侧栏，取决于挂哪 |
| 构建 | `tsdown`，产出 `lib/client.js`，宿主按 `exports["./client"]` 加载 |
| 宿主 API | 通过 `ctx.remote` / `@deepseek-ai/*` 取数据 |

我们的仓库现在没有前端构建链（`ui/` 是原生 HTML+JS，`mp ui` 直接 serve）。

## 三、两步走

**第一步（已完成）**：控制台独立可用 + 与宿主功能对齐。
- 红队台接入了资产库、证据账本、请求重放；
- `mp setup --provider auto` 自动从 `$DSH_HOME/.credentials.yaml` 配好 provider（只写 keyRef，不写密钥）；
- `mp ui` 与 `mp attack` 共用同一份 `.state/redteam`。

**第二步（未做）**：把同一套视图搬进宿主。
1. 新增 `client/` 目录，用 TSX 写三个面板（资产 / 证据 / 重放），数据走 `ctx.remote` 调我们已有的 `/api/rt/*`；
2. `package.json` 加 `dsh.client` + `exports["./client"]`，`scripts` 加 tsdown 构建；
3. 用 harness 的 `packages/experimental/client-ui-creation-recommendations` 当模板（它是最小的 slot 注册示例，40 行）。

工作量估计：构建链打通 1 天，三个面板 1–2 天。风险点是宿主客户端 API 会随 rc 版本变动——
这也是一开始把 UI 做成独立进程的原因：**宿主换了，控制台不用跟着重写**。

## 四、现在能立刻验证的

```bash
mp ui                 # 打开 43210
mp setup --provider auto
mp setup --uninstall  # 打印卸载步骤（不自动执行）
```
