# 自建 interactsh（腾讯云）

把 OAST 从 ProjectDiscovery 的公共池搬到自己机器上。做完之后
`--oast` 的目标信息只到你自己那里。

实测环境：interactsh-server（`go install .../cmd/interactsh-server@latest`）、
nuclei v3.11.1、2026-11-22。

---

## 0. 先确认要不要做

| 你在意什么 | 结论 |
|---|---|
| 目标 IP / 扫描时刻 不能给第三方 | **必须自建** |
| 只是测自己的靶标，不在意 | 用公共池即可（默认行为） |
| 想测 SSRF / blind RCE / XXE | 必须有 OAST，否则这类洞完全看不见 |

公共池的代价（实测确认）：nuclei 会把 `*.oast.fun` 之类域名注入 payload 发给目标，
目标服务器因此**主动向第三方发起请求，带着它自己的 IP**；注册记录把
「随机子域 ↔ 本次扫描」绑死，第三方可据此推断某 IP 在某时刻被扫描过。

---

## 1. 前置条件

| 项 | 要求 |
|---|---|
| 服务器 | 任意 Linux，1 核 1G 够用（官方文档也是 $5 droplet） |
| **公网 IP** | 必须。OAST 的本质是「让目标能反过来连到你」 |
| 域名 | 必须。interactsh 要当权威 DNS，纯 IP 做不了 |
| 端口 | **53 TCP+UDP**、80、443（或自定义端口，见 §4） |
| root | 53/80/443 是特权端口，服务端要 root 或 `setcap` |

腾讯云的话：轻量应用服务器或 CVM 都行，**推荐香港/新加坡地域**（见 §5 备案问题）。

---

> **先跑这个**：`bash scripts/oast-dns-plan.sh <主域名> <服务器IP>`
> 它会把第 2–5 步需要填的每一条记录、每一条校验命令按你的实际域名打印出来，
> 并带失败判据。本文其余部分是可以直接照抄的说明。

## 2. DNS 配置（最容易做错的一步）

**不是加一条 A 记录就够。** interactsh 要成为这个（子）域的**权威 DNS**，
所以要配**自定义 NS 委派**。

### 2.1 第一步：在域名注册商处注册 glue record

给主域名（假设 `example.com`）添加两条自定义主机名，值都是你的服务器 IP：

```
ns1.example.com   A   <SERVER_IP>
ns2.example.com   A   <SERVER_IP>
```

腾讯云买的域名：控制台 → 我的域名 → 解析 → 「**自定义 DNS / 自定义 Nameserver**」
（注意不是普通的「添加记录」，是注册 NS 主机名）。

### 2.2 第二步：把专门用于 OAST 的子域委派过去

用子域而不是主域（避免影响主域正常解析）：

```
oast.example.com.    NS   ns1.example.com.
oast.example.com.    NS   ns2.example.com.
```

IANA 要求至少 2 条 NS（且不能指向同一 IP），所以 ns1/ns2 都建、都指同一台也能过检。

### 2.3 验证委派生效

```bash
# 应返回 ns1/ns2
dig +short NS oast.example.com

# 应返回你的服务器 IP（说明委派后 A 记录由 interactsh 自己答）
dig +short A anything.oast.example.com
```

第 2 条在服务端起之前是查不到的——**先起服务再验这一条**。

---

## 2.4 Cloudflare 托管的域名（widesky.top 属于这种）

域名 DNS 托管在 Cloudflare 时，做法与「注册商处加 NS」略有不同，但**Free 套餐就够**。

官方文档 `developers.cloudflare.com/dns/manage-dns-records/how-to/subdomains-outside-cloudflare/`
的可用性表写着：

| 功能 | Free | Pro | Business | Enterprise |
|---|---|---|---|---|
| **Delegate a subdomain (outgoing)** | **Yes** | Yes | Yes | Yes |
| Subdomain setup（反向，把外部子域接进来） | — | — | — | 仅 Enterprise |

要做的是前一种：把 `oast.<你的域>` **委派出去**。

### 第 1 步 · 两条 DNS-only 的 A 记录（给 ns1 / ns2）

Cloudflare 面板 → 该域名 → DNS → Records：

```text
类型  A    名称  ns1    内容  <服务器IP>   代理状态  仅 DNS（灰色云）
类型  A    名称  ns2    内容  <服务器IP>   代理状态  仅 DNS（灰色云）
```

> **橙色云必须关掉。** 开着时代理会把 `ns1.<域名>` 解析到 Cloudflare 自己的 IP，
> 于是 `oast` 的委派指向 Cloudflare 而不是你的服务器 —— interactsh 收不到任何查询，
> 表现是「服务在跑、模板也跑了、就是 0 命中」。

### 第 2 步 · 委派 oast 子域

```text
类型  NS   名称  oast   内容  ns1.<你的域>
类型  NS   名称  oast   内容  ns2.<你的域>
```

Cloudflare 允许在子域上建 NS 记录（这就是 outgoing delegation）。
每个委派名上限 10 条，官方建议不超过 7 —— 两条足够。

> 若委派的权威 NS 启用了 DNSSEC，需要在 Cloudflare 补一条 `DS` 记录。
> 自建 interactsh 一般不启 DNSSEC，可忽略。

### 第 3 步 · 验证委派生效

```bash
dig +short NS oast.widesky.top          # 应返回 ns1 / ns2 .widesky.top
dig +short A test123.oast.widesky.top   # 服务端起之后应返回服务器 IP
```

第一条在改完 5–30 分钟内生效（受 TTL 影响）。第二条在 interactsh 起来之前查不到。

### Cloudflare 特有的三个坑

| 现象 | 原因 | 处理 |
|---|---|---|
| NS 记录加不上 / 报错 | 加到了 apex 而不是 `oast` 子域 | 名称填 `oast`，不是 `@` |
| 委派配好了但 0 命中 | ns1/ns2 的 A 记录开着橙色云 | 改成「仅 DNS」 |
| `dig A xxx.oast.域` 返回 Cloudflare IP | 同上，或 `oast` 上误加了 A 记录 | 删掉 `oast` 的 A，只留 NS |

---

## 3. 部署

### 3.1 装二进制

```bash
# 有 go 的话
GOBIN=/usr/local/bin go install github.com/projectdiscovery/interactsh/cmd/interactsh-server@latest

# 或直接下 release
# https://github.com/projectdiscovery/interactsh/releases
```

**大陆机器直连 GitHub 会失败**（`curl: (56)` / 连接重置，实测连续 3 次）。
`scripts/bootstrap-interactsh.sh` 因此内置了镜像回退：

```bash
# 默认顺序：直连 → ghfast.top → gh-proxy.com → ghproxy.net，前一个失败自动换下一个
bash bootstrap-interactsh.sh

# 自己指定源（空格分隔，github 表示直连）
MP_DL_MIRRORS='github https://your.mirror' bash bootstrap-interactsh.sh

# 完全离线：把 zip 或已解压的二进制传上来
bash bootstrap-interactsh.sh --from /path/interactsh-server_1.4.1_linux_amd64.zip
bash bootstrap-interactsh.sh --from /path/interactsh-server
```

实测（2026-11-22，腾讯云 ap-shanghai，只取前 1 MB）：

| 源 | 结果 |
|---|---|
| `github.com` 直连 | code 000，73 KB 后断开 |
| `ghfast.top` | 206，完整 1 MB ✅ |
| `gh-proxy.com` | 206，完整 1 MB ✅ |
| `ghproxy.net` | 206 但 261 KB 后中断 ⚠️ |

**镜像不是盲信**：脚本里固定了 release 附件的 sha256，下载后校验，不匹配就换源：

```
RELEASE_SHA256="b7dde5f2…5115e"   # interactsh-server_1.4.1_linux_amd64.zip
```

这个值是 2026-11-22 用 `ghfast.top` 与 `gh-proxy.com` **两个独立镜像交叉核对**得到的
（两个 zip 字节完全一致）。升版本时要同步改这个常量，或置空跳过校验。

> 注意体积差异：release 构建解出的 `interactsh-server` 约 35 MB；
> `go install` 出来的约 48 MB（未裁剪符号）。两者都是 1.4.1，功能一致。

### 3.2 直接跑（先手动验通，再交给 systemd）

```bash
OAST_DOMAIN=oast.example.com
SERVER_IP=203.0.113.9        # 改成你的公网 IP
OAST_TOKEN=换成你的随机串

sudo interactsh-server \
  -d "$OAST_DOMAIN" \
  -i "$SERVER_IP" \
  -t "$OAST_TOKEN" \
  -disable-update-check
```

参数含义：

| 参数 | 作用 |
|---|---|
| `-d` | 你的 OAST 域名（**不是**主域名，是委派出去的那个子域） |
| `-i` | 公网 IP。DNS 响应里返回的 A 记录就是它 |
| `-t` | 认证 token。不给就是无认证公开实例 —— **别这么干** |
| `-disable-update-check` | 每次启动联网查更新，在生产里没必要 |
| `-skip-acme` | 跳过 ACME 证书。**仅用于本地测试**，生产别加（会关掉 TLS） |
| `-http-port` / `-dns-port` / `-https-port` | 改端口，见 §4 |

启动成功的标志：

```
[INF] Listening with the following services:
[DNS] Listening on UDP 0.0.0.0:53
[HTTP] Listening on TCP 0.0.0.0:80
[HTTPS] Listening on TCP 0.0.0.0:443
```

自检：

```bash
sudo interactsh-server -hc        # 官方 health check
```

### 3.3 systemd

`/etc/systemd/system/interactsh.service`：

```ini
[Unit]
Description=interactsh-server (self-hosted OAST)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=/usr/local/bin/interactsh-server \
  -d oast.example.com \
  -i SERVER_IP \
  -t TOKEN_HERE \
  -disable-update-check
Restart=always
RestartSec=5
# 53 是特权端口，要么 root 要么给二进制 setcap：
#   setcap 'cap_net_bind_service=+ep' /usr/local/bin/interactsh-server
User=root
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now interactsh
sudo systemctl status interactsh --no-pager
sudo journalctl -u interactsh -f
```

---

## 4. 安全组 / 防火墙

**腾讯云安全组**（控制台 → 安全组 → 入站规则）要开：

| 协议 | 端口 | 用途 |
|---|---|---|
| UDP | 53 | DNS 交互（**最容易漏**，纯 DNS 型 OOB 全靠它） |
| TCP | 53 | DNS over TCP（大响应/区域传送） |
| TCP | 80 | HTTP 交互 |
| TCP | 443 | HTTPS 交互 + ACME 证书签发 |

同时确认机器内防火墙：

```bash
sudo ufw allow 53/tcp; sudo ufw allow 53/udp
sudo ufw allow 80/tcp; sudo ufw allow 443/tcp
sudo ufw status
# 或 firewalld
sudo firewall-cmd --add-service=dns --add-service=http --add-service=https --permanent
sudo firewall-cmd --reload
```

> **UDP 53 是最常被忘的一条。** 只开 TCP 时，HTTP 型 SSRF 能测出来，
> 纯 DNS 型（目标只做一次解析、不发 HTTP）完全测不到 —— 表现为「模板跑了但 0 命中」，
> 很容易误判成目标没有漏洞。

---

## 5. 备案问题（大陆地域必看）

**大陆服务器的 80/443 对外提供 HTTP 服务需要 ICP 备案。** 没有备案时
腾讯云会拦截 80/443 的域名访问。

三种解法，按推荐度：

### 方案 A：用香港 / 新加坡地域（推荐）

腾讯云境外地域不需要备案。代价是延迟略高，但 OAST 对延迟不敏感。

### 方案 B：用非标准端口

interactsh 支持改端口，且 **nuclei 会把端口带进注入的 payload URL**（实测确认）：

```bash
sudo interactsh-server -d "$OAST_DOMAIN" -i "$SERVER_IP" -t "$OAST_TOKEN" \
  -http-port 8080 -https-port 8443
```

实测注入的形状：

```
http://dc1cd51jkro4p0fq78o0tmbegezfxm94j.127.0.0.1:18080
                                         ^^^^^^ 端口被带上了
```

所以安全组开 8080/8443 即可，不触发备案。**注意**：DNS 用 53，这个不受备案影响；
但「目标只做 DNS 解析」的场景仍需要 53 可达。

### 方案 C：备案

长期用就正规备案。

---

### 5.1 拦截的实测症状（2026-11-22，腾讯云 ap-shanghai）

想把 HTTPS OOB 也开起来时踩到的，记下来因为**报错信息完全指向错误的方向**。

**现象一：certbot HTTP-01 报「读取响应体超限」**

```
Detail: 43.174.224.202: Error reading HTTP response body: reader size limit exceeded
```

`43.174.224.202` 不是你的机器。查 certbot 的日志能看到完整链路：

```
"url": "http://oast.example.com/.well-known/acme-challenge/<token>",
"url": "https://dnspod.qcloud.com/static/webblock.html?d=oast.example.com",
"addressUsed": "43.174.224.202"
```

即：机房把 80 口的 HTTP 请求**302 到 DNSPod 的未备案拦截页**，LE 跟随重定向后
拿到一个体积超限的 HTML，于是报成「读取超限」而不是「被拦截」。

**现象二：Caddy 的 tls-alpn-01 报「Connection reset by peer」**

```
served key authentication certificate {"server_name":"oast.example.com","challenge":"tls-alpn-01"}
challenge failed  {"detail":"<你的公网IP>: Connection reset by peer"}
```

注意顺序：**证书已经正确下发**（`served key authentication certificate`），
失败发生在之后。两个不同的 LE VA 节点均复现，所以不是偶发。结论是 443 上
这个 SNI 被重置。

**判据（怎么区分「拦截」和「你自己的问题」）**

| 观察 | 含义 |
|---|---|
| `detail` 里出现 dnspod / qcloud 的地址 | 机房拦截页，不是你的服务 |
| `addressUsed` 不是你的公网 IP | 请求根本没到你这 |
| 先 `served key authentication certificate` 再 RST | 本地服务正常，链路被重置 |
| `curl` 本机能拿到 200、外部拿不到 | 同上，别怀疑配置 |

**对照组**：同一台机器上 `solveflow.example.com`（443，显式证书）外部访问正常，
说明 443 本身没被封，是**按域名/SNI** 拦的。

**结论**：大陆地域的 OAST 就走 **8080(HTTP) + 53(DNS)**，别指望 443。
要 HTTPS 就先备案，或者把机器放到境外地域（方案 A）。

---

## 6. 客户端接入

### 6.1 直接给 nuclei

```bash
nuclei -u https://target \
  -dast \
  -iserver https://oast.example.com \
  -itoken "$OAST_TOKEN" \
  -t ~/nuclei-templates/dast/vulnerabilities/ssrf/
```

### 6.2 走本项目的 mp

```bash
mp intel scan https://target \
  --dast --yes \
  --oast \
  --oast-server https://oast.example.com \
  --oast-token "$OAST_TOKEN"
```

或用环境变量（写进 shell profile，避免每次敲 token）：

```bash
export MP_OAST_SERVER=https://oast.example.com
export MP_OAST_TOKEN=换成你的随机串

mp intel scan https://target --dast --oast --yes
```

警告文案会区分两种情况：

```
公共：! 已开 --oast：目标会被诱导解析 ProjectDiscovery 的公共 interactsh 域名
      （oast.fun 等），等于把目标地址交给第三方。
自建：! 已开 --oast，但用的是自建 OAST：https://oast.example.com
      （目标信息只到你自己那里）
```

---

### 6.3 固化到项目（推荐）

自建实例的 server/token 是长期资产，别只放 shell 环境变量——换个终端就丢，
丢了 `--oast` 就回落到 nuclei 默认的公共 interactsh（`oast.pro/fun/live/site` 共享池），
等于把目标地址交给第三方，而且**不会有任何提示**。

写进本地配置：

```bash
mp intel oast set --server http://oast.example.com:8080 --token '<TOKEN>'
mp intel oast            # 看当前生效值与来源（命令行 / 环境变量 / 配置文件）
mp intel oast test       # 跑 5 项自检，全绿才算可用
```

落点 `intel/oast.json`（0600 权限，`intel/` 整个在 `.gitignore` 里）。
解析优先级：**命令行 `--oast-server` &gt; 环境变量 &gt; 配置文件**。
文件存在但 JSON 坏了会直接抛错——静默当作「没配」比报错更危险。

`mp intel oast test` 的本机实测输出：

```
== OAST 自检 ==
  [OK]   [1] register
         correlationID: qie66dnbpln7odgm2imc
         payload 域: qie66dnbpln7odgm2imcyy1cz1oeteqtc.oast.widesky.top  (33 字符标签)
  [OK]   [2] DNS 经公网 DoH 触发
         解析到 110.40.227.224
  [OK]   [3] HTTP 交互通道
         HTTP 200 (Host: htpbrkdam4q.qie66dnbpln7odgm2imcyy1cz1oeteqtc.oast.widesky.top)
  [OK]   [4a] DNS 交互被记录并解出
  [OK]   [4b] HTTP 交互被记录并解出

== 结果: OK 5 / FAIL 0 ==
```

它不依赖 `interactsh-client`：`scripts/oast-selftest.mjs` 用 `node:crypto` + 裸 TCP
把 `register → 触发 → poll → 解密` 走完。DNS 那一项故意走 **Cloudflare DoH**，
因为那等价于「互联网上任意一台机器来查」，能真正验证 UDP 53 的入向连通性。

---

### 6.4 协议细节（猜错会静默失败）

三处都可能让你看到「HTTP 200 但没有数据」，都已在 `scripts/oast-selftest.mjs` 里按源码实现：

| 项目 | 正确做法 | 猜错的后果 |
|---|---|---|
| payload 域 | 单个 33 字符标签 = correlationID(20) + nonce(13) | 用两级标签 → 服务端取不到 request id |
| correlationID 字母表 | 前 20 字符属于 `0123456789abcdefghijklmnopqrstuv` | 含 `w x y z` → 静默丢弃 |
| nonce 字母表 | 后 13 字符属于 `ybndrfg8ejkmcpqxot1uwisza345h769` | 含 `l o v 0 2` 等 → 静默丢弃 |
| `aes_key` | RSA-**OAEP-SHA256** 解 | 用 PKCS#1 v1.5 → `Invalid key length` |
| 交互体 | **AES-256-CTR**，前 16 字节是 IV | 当成 GCM → `unable to authenticate data` |

服务端的判定函数（v1.4.1 `pkg/server/util.go`）只做字母表与长度校验，
**不匹配就完全不报错**，这是最难查的地方。详见 `docs/LESSONS.md` L80。

---

### 6.4.1 换 token：只跑一条命令

token 是对称共享口令，一个值存在三处（服务器 systemd unit、本机 `intel/oast.json`、
历史上还有一份 `/tmp` 副本）。手改三步的失败模式是**静默失效**：
nuclei 注册失败不会让扫描报错，只会让所有 OAST 模板不响，
你看到的是一份「跑完了、没有盲漏洞」的报告。

先说一次远端信息（只需一次，之后写进配置文件）：

```bash
mp intel oast set --ssh yhr@<host> --key ~/.ssh/x.pem \
  --unit /etc/systemd/system/interactsh.service
```

然后：

```bash
mp intel oast rotate          # 只看计划，不动手
mp intel oast rotate --yes    # 真执行
```

顺序是刻意的，不是随手排的：

```
改服务端并重启 → 用新 token 跑自检 → 通过才写本机配置 → 清 /tmp 残留
                ↘ 不通过 → 用旧 token 回滚并重启，本机配置不动
```

反过来（先写本机）会在自检失败时把两边都留在不一致状态，还得再修一轮。

**判据**是自检本身：`scripts/oast-selftest.mjs` 必须 5/5。实测一次完整轮换：

```
结果   已轮换并通过自检
新 token  dd49…（48 字符，已写入本机配置）
残留副本  已清理 /tmp/oast-token.txt

# 负向对照：旧 token 再跑自检必须失败
[FAIL] [1] register     → == 结果: OK 0 / FAIL 1 ==
```

负向对照那一步别省：只验新 token 能用，证明不了旧 token 已经作废。

**什么时候别轮换**：有扫描在跑的时候。重启 interactsh 会清空在途注册，
正在跑的 OAST 全部落空，DNS 也会断 1–2 秒。命令会先查
`/api/intel/jobs`，有 running 就拒绝；要强制加 `--force`。

---

## 6.5 一个容易误判的前提：验证注册要用带参数的 URL

验收「nuclei 能不能注册到我的实例」时，**目标 URL 必须带参数**。

对的做法：

    nuclei -u 'https://oast.example.com/?url=probe' \
      -t ~/nuclei-templates/dast/vulnerabilities/ssrf/response-ssrf.yaml \
      -dast -v -iserver https://oast.example.com

错的做法（无参数）：

    nuclei -u 'http://127.0.0.1:1' -t .../response-ssrf.yaml -dast -v -iserver https://oast.example.com

原因：DAST 变体的是 **URL 里已有的参数**。没有参数就没有注入点，模板整条被跳过，
interactsh 也就不会初始化 —— 输出里看不到 `Using Interactsh Server`，
看起来像「注册失败」，实际是「压根没走这一步」。

同理 `-v` 也必须有：那行 INFO 只在 verbose 下打印。

实测对照（2026-11-22）：

| 目标 | `-v` | 出现 `Using Interactsh Server` |
|---|---|---|
| `https://oast.pro/?url=x` | 有 | **有** |
| `https://oast.pro/` | 有 | 无 |
| `http://127.0.0.1:1`（无参） | 有 | 无 |

`scripts/check-oast.sh` 的第 6 项已按这个要求构造 URL。

---

## 7. 验收清单

按顺序，每条都要有明确结果：

| # | 检查 | 期望 |
|---|---|---|
| 1 | `dig +short NS oast.example.com` | 返回 ns1/ns2 |
| 2 | `ss -uln \| grep :53` | 有监听（服务端在本机时） |
| 3 | `sudo interactsh-server -hc` | health check 通过 |
| 4 | `dig +short A test.oast.example.com` | 返回服务器 IP |
| 5 | `curl -s http://test.oast.example.com/` | 有响应（interactsh 页面或 200） |
| 6 | `curl -sk https://test.oast.example.com/` | 有响应（TLS 正常，说明 ACME 成功） |
| 7 | `nuclei ... -iserver ... -itoken ...` 的日志 | `Using Interactsh Server: oast.example.com` |
| 8 | 服务端 `-v` 日志 | 出现 `Polled N interactions for <id>` |
| 9 | 对一个**你自己控制的**目标跑 SSRF 模板 | 命中，且服务端日志出现交互记录 |

第 7 条是「注册成功」的证据，第 9 条是「真的能收到回调」的证据。**两条都要有。**
本地实测第 7 条的表现：

```
[INF] Using Interactsh Server: 127.0.0.1:18080
[DBG] Polled 0 interactions for dc1cd51jkro4p0fq78o0 correlationID
[DBG] Deregistered correlationID dc1cd51jkro4p0fq78o0 for key
```

---

## 7.1 实测记录（2026-11-22，腾讯云 ap-shanghai）

环境：Ubuntu 24.04，4 核 / 3.6 GiB，公网 `110.40.227.224`（NAT），网卡 `eth0: 10.0.0.13/22`。

| 项 | 结果 | 证据 |
|---|---|---|
| NS 委派 | 通 | DoH `oast.widesky.top NS` → `ns1/ns2.oast.widesky.top` |
| 泛解析 | 通 | 3 个**全新随机**子域均解析到 `110.40.227.224` |
| UDP 53 入向 | 通 | 停服务后 Cloudflare 立刻报 `EDE(22) No Reachable Authority at delegation`；起服务即恢复 |
| HTTP 8080 | 通 | `Server: oast.widesky.top` + `X-Interactsh-Version: 1.4.1` |
| 端到端 | 通 | `mp intel oast test` 5/5；nuclei loopback `matcher-status: true` |

**判定手法值得复用**：想知道「公网到底能不能到我这台机器的 53 端口」，
不要在本机 `dig`——本机 DNS 可能被代理污染。用 DoH 查一个随机子域：
- 有答案 → 递归器真的访问了你的权威 NS，UDP 53 通。
- 报 `EDE(22) No Reachable Authority` → 委派存在但 53 不可达（安全组没开）。
- 报 `NXDOMAIN` → 委派本身没生效。

**这台机器上三个具体坑**：

```text
1) -lip 0.0.0.0  -> "address already in use"    # systemd-resolved 占着 127.0.0.53:53
2) -lip 110.40.227.224 -> "cannot assign requested address"  # 公网 IP 是 NAT，不在网卡上
3) -lip 10.0.0.13 -> OK                          # 绑内网 IP，-i 仍填公网 IP（那是 DNS 应答值）
```

`scripts/bootstrap-interactsh.sh` 现在会自动判断这两种情况。
另外这台机器 80/443 被别的 caddy 容器占着，所以走 `-skip-acme`：
没有 HTTPS OOB，但 HTTP(8080) + DNS(53) 已覆盖绝大多数模板。

安全组只需开三个入向：**UDP 53、TCP 53、TCP 8080**。不需要 80/443。

---

## 8. 常见失败

| 现象 | 原因 | 处理 |
|---|---|---|
| `Using Interactsh Server` 不出现 | `-iserver` 格式错（少了 `https://`）或缺 `-itoken` | 补全；token 不匹配时服务端会拒 |
| 注册成功但永远 0 交互 | **UDP 53 没开** / NS 未委派 | 按 §4、§2 检查 |
| `dig A xxx.oast.example.com` 无结果 | NS 委派还没生效（DNS 缓存 TTL） | 等 5–30 分钟，或换 `@ns1.example.com` 直查 |
| `curl https://...` 证书错 | ACME 失败（80 端口不可达） | 确认 §4 的 80 开放；或 `-cert`/`-privkey` 自带证书 |
| 服务端起不来，报 bind permission | 53/80/443 是特权端口 | 用 root，或 `setcap 'cap_net_bind_service=+ep'` |
| 大陆机器 80 被拦 | 未备案 | 见 §5 |
| 每次启动卡几秒 | 联网查更新 | 加 `-disable-update-check` |

---

## 9. 安全提醒

自建 OAST 等于在自己服务器上跑一个**公开可达的 DNS + HTTP 服务**，被设计成
接收任意来源的连接。所以：

- **必须设 token**（`-t`）。无 token 的实例任何人可用，会成为别人的 OAST。
- 别把它放在有敏感数据的机器上 —— 它要在公网暴露 53/80/443。
- 默认开了 SMTP(25/587)、LDAP(389)、SMB(445)、FTP(21) 等服务，用不到就
  通过防火墙挡住，别全部暴露。
- 交互数据默认在内存保留 30 天（`-e`），含目标 IP。介意就用 `-e 1` 缩短。
- 定期 `apt upgrade` / 跟 release —— 这是个暴露在公网的网络服务。

---

## 附：本地验证（无需公网）

想先确认链路通不通，可以在本机起一个 `-skip-acme` 实例：

```bash
interactsh-server -d 127.0.0.1 -i 127.0.0.1 -lip 127.0.0.1 \
  -http-port 18080 -dns-port 15353 -https-port 18443 \
  -skip-acme -disable-update-check -debug

# 另一个终端
nuclei -u http://127.0.0.1:1 \
  -t ~/nuclei-templates/dast/vulnerabilities/ssrf/response-ssrf.yaml \
  -dast -iserver http://127.0.0.1:18080
```

看到 `[INF] Using Interactsh Server: 127.0.0.1:18080` 就说明注册链路通了。
（`-skip-acme` 关掉了 TLS，所以用 `http://` 而不是 `https://`。）

非 root 时 SMTP/LDAP 会因特权端口失败，不影响 DNS/HTTP/HTTPS 的主功能。
