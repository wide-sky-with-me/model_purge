# UI 与宿主工作台整合说明

安装 `model-purge` 后，无需额外启动独立后台进程，即可在 DSH Web（`:43121`）内直接使用完整的 **四处原生界面入口**；同时仍保留命令行独立端口模式（`mp ui` → `:43210`）。

## 一、DSH 宿主内嵌界面入口（自动挂载）

由根目录 [client.js](file:///home/yhr/workspace/model_purge/client.js)（通过 `package.json` 的 `"./client": "./client.js"` 导出）与服务端 [web-bridge.mjs](file:///home/yhr/workspace/model_purge/plugin/web-bridge.mjs) 协同提供：

| 入口位置 | 宿主槽位 / 路由 | 功能说明 |
|---|---|---|
| **1. 左侧边栏「破甲与评测工作台」图标** | `sidebar.panellist` (`id: "model-purge"`) + `main` (`key: "model-purge"`) | 点击左侧栏盾牌对勾图标，直接在 DSH 中央主栏打开完整 **7 视图工作台**（总览 / 作用域 / 载荷库 / 运行报告 / 红队台 501 条三极知识库 / 实验归档 / 设置） |
| **2. 对话页右下角 `MP` 悬浮控制坞** | `shell.overlay` (`id: "model-purge-dock"`) | 在任意会话页右下角常驻显示 `MP · 注入 ON · 22/23 · KB 501`；展开后支持一键**进入工作台**、热切换注入与 Hooks 旁路、单步/整轮 `/rewind` 分叉回退、切换作用域及三极知识速查（切入主工作台时浮窗自动收起不遮挡） |
| **3. DSH 设置中心「模型破甲工作台」分组** | `settings.section` + `settings.section.icon` (`id: "model-purge"`) | 打开 DSH 设置弹窗即可在左侧导航看到独立分组面板 |
| **4. 同源独立全屏路由** | `GET /model-purge/workbench/`（挂载于 `:43121`） | 共享 DSH 登录态，可在浏览器新标签页全屏打开同一套 7 视图工作台 |

## 二、命令行独立运行模式（无需启动 DSH 时使用）

```bash
node console/cli.mjs ui                 # 在 http://127.0.0.1:43210/ 启动独立 7 视图工作台
node console/cli.mjs setup --provider auto
```
