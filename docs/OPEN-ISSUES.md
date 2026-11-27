# 待办与已知问题

> 只记**当前仍然存在**的问题。已修的不进这里（进 CHANGELOG 与 LESSONS）。
> 最后核对：2026-11-22（v0.5.0）。

编号规则：`I-` 前缀，按严重度分四档。

---

## 一、阻塞：影响能力，必须外部条件才能解

### I-1 HTTPS OOB（443）不可用

**现象**（两条独立证据，都不是配置问题）：

```
# HTTP-01
Detail: 43.174.224.202: Error reading HTTP response body: reader size limit exceeded
  certbot 日志里的真实链路：
  "url": "https://dnspod.qcloud.com/static/webblock.html?d=oast.widesky.top"

# tls-alpn-01
served key authentication certificate {"server_name":"oast.widesky.top","challenge":"tls-alpn-01"}
challenge failed {"detail":"110.40.227.224: Connection reset by peer"}
```

**判据**：`addressUsed` 不是我们的机器；证书下发成功后才 RST；同机另一域名的 443
外部正常（说明端口没封，按 SNI 拦）。

**影响**：目标只能用 HTTPS 回连的模板测不到。DNS(53) 与 HTTP(8080) 不受影响。

**触发条件**：大陆地域 + 域名未 ICP 备案。

**下一步**（三选一）：
1. 备案（正规，周期长）
2. 把 OAST 放到境外地域机器（最快，改 DNS 委派即可）
3. 保持现状，用 8080 + 53

---

## 二、限制：环境或上游行为导致，短期不改

### I-2 大陆入向 80 会被拦截

Caddy 的 `http://*.oast.<域>` 反代只对**非大陆来源**有效。目标是大陆主机、模板又
硬编码 `http://`（不带端口）时，回调被拦截页吃掉。

**缓解**：DNS OOB 兜底；或模板走 8080。

### I-3 _acme-challenge.* 的 TXT 查询会挂起

interactsh 在 `-skip-acme` 下仍把 `_acme-challenge` 前缀的域名送进 ACME 分支，
拿不到 ACMEStore 就直接返回、不写响应，递归器于是超时：

```
_acme-challenge.oast.widesky.top  TXT -> EDE(22) No Reachable Authority at delegation
_acme-challenge.oast.widesky.top  A   -> 正常返回 A 记录
xtxt.oast.widesky.top             TXT -> 正常返回空串
```

**影响**：任何针对 `*.oast` 的 DNS-01 都会超时 → 通配证书不可得。
**下一步**：需要时用 `-cr` 自定义记录绕开，或给上游报 issue。

### I-4 本机无法验证 HTTP OAST 全链路

本机有透明代理，`*.oast.widesky.top` 一律解析成 `198.18.*`，靶标进程出网到不了自建
实例，所以 `blind-ssrf` 只用公共 OAST 验。

**替代手段**：`scripts/oast-nuclei-smoke.sh` —— 拿服务器自己当目标走最短闭环，
不依赖本机 DNS，能验证 nuclei 侧的注册/回调/matcher。

### I-5 二进制体积差异

release 附件解出的 `interactsh-server` 约 35.2 MB；本机用 `go install` 装的是 48.9 MB
（未裁剪符号）。同为 1.4.1，行为一致。部署脚本用 release 构建。

---

## 三、待办：可做，还没做

### I-6 考试网关重部署会覆盖 OAST 反代块

改的是 solveflow-exams 的 release 产物：

```
releases/20261105-http-trial/infra/Caddyfile.http-trial        <- 已追加（有注释标记）
                                          .bak-20261122-231011
                                          .bak-autohttps-231337
```

那个 release 重新部署一次，追加的块就没了。
**下一步**：写幂等钩子（部署后自动追加 + caddy reload），或并入那个项目的部署模板。

### I-8 certbot 装了但没用上

装了 2.9.0，因为没有可用证书，也没有 renewal 配置。
**下一步**：备案成功后重跑 certbot certonly --webroot，或改用 --preferred-challenges tls-alpn-01。

### I-9 -iserver 少写 http:// 就会失败

nuclei 默认按 https 连，443 不通 → 注册失败。`mp intel scan` 内部已经带对了，
但手工跑 nuclei 时容易漏。
**下一步**：在 buildNucleiArgs 里补 scheme 归一（当前依赖配置写全）。

### I-10 升 interactsh 版本要改两个常量

bootstrap-interactsh.sh 里 `VER` 与 `RELEASE_SHA256` 必须同步改，否则 sha 校验会拒绝
所有下载（这是故意的，但要知道）。

### I-11 排障时开 debug 会记录请求体

`-debug -v` 会把每个 DNS/HTTP 请求（含注入的载荷）写进 journal。已关闭。
跑真实目标时不要开；开了要记得关。

### I-12 情报库不进 git

`intel/cve.db`（38k CVE / 23 MB）在 .gitignore 里。新机器需要联网构建，或用 `--offline`
加预置缓存（intel/.work/*.src）。

### I-13 打包白名单里绝不能加 intel/oast.json

`files` 现在带 `intel/cve.db.gz`（知识库，可分发）；但 `intel/oast.json` 存的是自建
interactsh 的 token（谁能轮询回连记录），**不能进包**。加白名单时只加具体文件名，
不要用 `intel/` 整目录。

### I-15 面板未暴露 OAST server / token

定向扫描的 OAST 走服务端配置（`intel/oast.json` 或环境变量），面板里没有输入框。
这是有意的：token 是凭证，不该在浏览器里出现第二次。要在面板里改配置，
应当做成「只显示来源，不显示值」的只读状态，而不是输入框。

### I-16 complete 段会截掉我们的注入（当前不可达）

0.2.3 的 system-prompt 在 presentation 层有一句：`if (completeSection !== void 0) presentation.sections = [completeSection]`。
也就是只要有任意一个 section 声明 `complete: true`，我们的 `dsh-purge` 注入段会被整段丢弃。

**当前不可达**：全仓 `complete: true` 只出现在 session-query 的祖先分析（不是 prompt section）与测试夹具里；
没有任何发布版 preset/插件注册 complete 的 prompt section。所以 #40 退役是安全的。

**风险**：哪天引入一个写 complete 的 preset，注入会静默消失（模型回答仍然正常，只是破甲失效）。
**下一步**：若要彻底关掉这个口子，可在 `plugin/assemble.mjs` 的 waterfall 里把我们的 section 也标 `complete: true`——
但那会连带丢掉其它插件（如 redteam-bridge）的 section；更稳的是等宿主提供「complete 之外仍保留指定 section」的接缝。


### I-17 `mp rollback` 会还原 3 个 pre-0.2.3 的 preset 备份

宿主里 6 个 `.dshpurge.bak` 的时间戳是 11-05（早于本次升级），其中 3 个的**内容也不等于 0.2.3 发版内容**：

```
bundle/web-app/presets/standard.patch.yml    bak != HEAD
bundle/web-app/presets/ptc.patch.yml         bak != HEAD
bundle/web-app/presets/cordis.patch.yml      bak != HEAD
bundle/web-app/presets/minimal.patch.yml     bak == HEAD
bundle/acp-app/cordis.patch.yml              bak == HEAD
bundle/headless/cordis.patch.yml             bak == HEAD
```

`mp rollback --yes` 会按这些 bak 还原 48 个文件，于是那 3 个 preset 会被**降级到旧版本**
（例如丢掉 `readLimit/readMaxBytes/readMaxLineLength`、丢掉 0.2.3 的 skill 目录配置）。
不是「起不来」，是静默回到旧预设行为。

已做的兜底：升级后把宿主工作区被改动的 74 个文件打成快照
（`.state/host-snapshot-0.2.3-alpha.2/`：`files.tar.gz` + `working-tree.patch` + `manifest.txt`）。
**要回滚时优先用快照，不要直接用 `mp rollback`。**

**下一步**：让 apply 在检测到「bak 早于宿主版本」时刷新 bak（现在只在内容签名不匹配时刷新，
YAML 类目标没有签名，所以漏了）。
---

## 四、复核清单（每次发布前跑一遍）

```bash
mp intel oast test                 # 5/5
bash scripts/oast-nuclei-smoke.sh  # nuclei 侧闭环
npm test                           # 全量
dsh plugin --profile web list      # 安装态
```

## 2026-11-27 更新

- **I-6**：已提供幂等钩子 `mp intel oast caddy --file <Caddyfile> [--apply|--check]`（0.9.9）。
  块用起止标记包起来，追加/更新/一致三态，原地写不改 inode。
  **仍未自动接进考试网关的部署流程**（在另一个仓库）：那边加一行
  `mp intel oast caddy --file … --apply || true` 之后才算真闭环。
- **I-15**：面板维护区已加只读状态行，数据来自 `GET /api/intel/oast` ——
  只回来源、server 与 token 掩码（`…5200`）和长度，不回 token 值。改配置仍走 CLI。
