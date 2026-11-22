#!/usr/bin/env bash
# oast-dns-plan — 给定域名与服务器 IP，打印自建 interactsh 需要添加的**精确** DNS 记录。
#
# 不做任何修改，只输出要你在域名注册商处填写的内容 + 校验方法。
#
# 用法：
#   bash scripts/oast-dns-plan.sh <主域名> <服务器公网IP> [OAST子域前缀]
#
# 例：
#   bash scripts/oast-dns-plan.sh example.com 1.2.3.4
#   bash scripts/oast-dns-plan.sh example.com 1.2.3.4 oast    # 默认前缀就是 oast
set -uo pipefail

BASE_DOMAIN="${1:-}"
SERVER_IP="${2:-}"
PREFIX="${3:-oast}"

if [ -z "$BASE_DOMAIN" ] || [ -z "$SERVER_IP" ]; then
  echo "用法: bash $0 <主域名> <服务器公网IP> [OAST子域前缀，默认 oast]" >&2
  echo "例:   bash $0 example.com 1.2.3.4" >&2
  exit 2
fi

OAST_DOMAIN="$PREFIX.$BASE_DOMAIN"

cat <<EOF
════════════════════════════════════════════════════════════════
自建 interactsh 的 DNS 配置
  主域名    $BASE_DOMAIN
  服务器    $SERVER_IP
  OAST 域   $OAST_DOMAIN
════════════════════════════════════════════════════════════════

【为什么不能只加一条 A 记录】
interactsh 要当这个 OAST 子域的**权威 DNS**，才能对任意随机子域回 A 记录
（这是 OOB 检测的基础：目标解析 xxxx.$OAST_DOMAIN 时必须有答案）。
所以需要「自定义 NS 委派」，不是普通解析记录。

────────────────────────────────────────────────────────────────
第 1 步 · 在域名注册商处注册两条自定义主机名（glue record）

腾讯云：控制台 → 我的域名 → $BASE_DOMAIN → 解析 → 「自定义 DNS / Nameserver」

  主机名              类型   值
  ns1.$BASE_DOMAIN   A     $SERVER_IP
  ns2.$BASE_DOMAIN   A     $SERVER_IP

（两条都指同一台机器可以过检。IANA 要求至少 2 条 NS，不能只有 1 条。）

────────────────────────────────────────────────────────────────
第 2 步 · 把 OAST 子域委派给这两条 NS

在同一 DNS 控制台，给 $OAST_DOMAIN 添加：

  主机记录（名）   类型   值
  $PREFIX                 NS    ns1.$BASE_DOMAIN.
  $PREFIX                 NS    ns2.$BASE_DOMAIN.

注意末尾的点（FQDN 写法）。有些面板要求填 $PREFIX，有些要求填完整 $OAST_DOMAIN，
按面板提示填。

【不要用主域名做 OAST 域】会覆盖主域原有解析。

────────────────────────────────────────────────────────────────
第 3 步 · 云安全组入站放行

  协议   端口    用途                        漏了会怎样
  UDP    53      DNS 交互（最容易漏）        纯 DNS 型 OOB 完全测不到
  TCP    53      DNS over TCP（大响应）      部分查询失败
  TCP    80      HTTP 交互 + ACME 签发        证书签不下来，HTTPS 不可用
  TCP    443     HTTPS 交互                   HTTPS 型 OOB 测不到

大陆地域且未备案：80/443 会被拦。改用非标准端口（interactsh 支持）：
  interactsh-server ... -http-port 8080 -https-port 8443
然后安全组开 8080/8443 即可。nuclei 会把端口带进注入的 payload URL（已实测）。

────────────────────────────────────────────────────────────────
第 4 步 · 在服务器上部署

  把 scripts/deploy-interactsh.sh 传上去，然后：

  sudo bash deploy-interactsh.sh $OAST_DOMAIN $SERVER_IP '<TOKEN>'

  大陆未备案时：
  sudo bash deploy-interactsh.sh $OAST_DOMAIN $SERVER_IP '<TOKEN>' 8080 8443

────────────────────────────────────────────────────────────────
第 5 步 · 回到本机验收

  bash scripts/check-oast.sh $OAST_DOMAIN $SERVER_IP '<TOKEN>'

  6 项检查：NS 委派 / 泛解析 A / UDP 53 / HTTP / HTTPS+证书 / nuclei 注册。
  全绿后接入：

  export MP_OAST_SERVER=https://$OAST_DOMAIN
  export MP_OAST_TOKEN='<TOKEN>'
  mp intel scan <TARGET> --dast --oast --yes

────────────────────────────────────────────────────────────────
手动校验命令（每一步都能单独验）

  # 1. NS 委派是否生效（应返回 ns1/ns2）
  dig +short NS $OAST_DOMAIN

  # 2. 委派后应由 interactsh 自己答（服务端起之前查不到）
  dig +short A test$RANDOM.$OAST_DOMAIN

  # 3. 直查权威（绕过缓存），应 NOERROR 且带 A
  dig @$SERVER_IP A test$RANDOM.$OAST_DOMAIN

  # 4. HTTP / HTTPS
  curl -sI http://$OAST_DOMAIN/ | head -1
  curl -skI https://$OAST_DOMAIN/ | head -1

  # 5. 证书主体
  echo | openssl s_client -connect $OAST_DOMAIN:443 -servername $OAST_DOMAIN 2>/dev/null \
    | openssl x509 -noout -subject

失败判据：
  - 第 1 条为空      → NS 委派没生效或还没传播（等 5-30 分钟）
  - 第 2 条为空      → interactsh 没起来，或 -d 参数与委派的域不一致
  - 第 3 条超时      → UDP 53 没开（最常见）
  - 第 4 条 502/000  → 80 被拦（未备案）或服务没起来
  - 第 5 条证书错    → ACME 失败，检查 80 是否可达

────────────────────────────────────────────────────────────────
安全提醒

  - **必须设 token**（-t）。无 token 的实例任何人都能用，会变成别人的 OAST。
  - 别放在有敏感数据的机器上，它要在公网暴露 53/80/443。
  - 默认还开了 SMTP(25/587)/LDAP(389)/SMB(445)/FTP(21)，用不到就用防火墙挡住。
  - 交互数据默认在内存保留 30 天（-e 可调），含目标 IP。
EOF
