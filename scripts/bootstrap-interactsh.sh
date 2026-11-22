#!/usr/bin/env bash
# bootstrap-interactsh — 自包含的一键部署，不依赖本仓库任何文件。
#
# 贴到腾讯云服务器上（root）执行，只需改三个开头变量。
set -euo pipefail

# ─── 改这三个 ───────────────────────────────────────────────
DOMAIN="oast.example.com"          # 委派出去的 OAST 子域
PUBIP="203.0.113.9"                # 服务器公网 IP
TOKEN="CHANGE-ME-$(head -c12 /dev/urandom | base64 | tr -d '+/=')"
# HTTP/HTTPS 端口：大陆未备案改成 8080 / 8443
HTTP_PORT=80
HTTPS_PORT=443
# 1 = 跳过 ACME。80 被别的服务（caddy/nginx/docker）占用时必须设 1，
# 否则证书签不下来、HTTPS 起不来，服务会卡在启动。
SKIP_ACME=0
# 绑定地址。默认自动探测：
#   公网 IP 直接配在网卡上（如 VPS）-> 绑 0.0.0.0
#   公网 IP 是 NAT（腾讯云/阿里云默认）-> 绑内网 IP，外部经 NAT 转发
# 为什么必须显式绑：0.0.0.0:53 会和 systemd-resolved 的 127.0.0.53:53 冲突，
# 报「address already in use」；而直接绑公网 IP 在 NAT 机器上会报
# 「cannot assign requested address」。2026-11-22 两个都踩过。
LISTEN_IP=""
# ────────────────────────────────────────────────────────────

# 自动推导 LISTEN_IP（用户没显式给时）
if [ -z "$LISTEN_IP" ]; then
  if ip -4 addr show 2>/dev/null | grep -q "inet $PUBIP/"; then
    LISTEN_IP=0.0.0.0
    echo "  公网 IP 在本机网卡上 -> 绑 0.0.0.0"
  else
    LISTEN_IP=$(ip -4 -o addr show scope global 2>/dev/null | awk '$2!="docker0" && $2!~/^br-/ && $2!~/^veth/ {print $4; exit}' | cut -d/ -f1)
    if [ -z "$LISTEN_IP" ]; then LISTEN_IP=0.0.0.0; echo "  探测不到内网地址，回落 0.0.0.0"; 
    else echo "  公网 IP 是 NAT -> 绑内网 $LISTEN_IP（外部经 NAT 转发）"; fi
  fi
fi
VER=1.4.1
# 下载源顺序，可用 MP_DL_MIRRORS 覆盖（空格分隔；github 表示直连官方）
# 为什么需要镜像：大陆机器直连 github release 常被重置（curl: (56) / RST），
# 而 release 附件是唯一官方来源。镜像只是同一 URL 的反代，产物一致。
DL_BASES="${MP_DL_MIRRORS:-github https://ghfast.top https://gh-proxy.com https://ghproxy.net}"
# 官方 release 附件 sha256（2026-11-22 用 ghfast / gh-proxy 两个独立镜像交叉核对一致）
# 置空可跳过校验；升版本时同步更新，否则会拒绝所有下载。
RELEASE_SHA256="b7dde5f294dc4ca5f3ec3d1b9dec5f3ad3939ea77a68e286909c014369f5115e"
# 离线安装：--from 给本地 zip 或已解压好的二进制，完全不联网
FROM=""
while [ $# -gt 0 ]; do
  case "$1" in
    --from)   FROM="${2:-}"; shift 2 ;;
    --from=*) FROM="${1#*=}"; shift ;;
    *)        shift ;;
  esac
done
BIN=/usr/local/bin/interactsh-server
SVC_USER=interactsh

[ "$(id -u)" -eq 0 ] || { echo "需要 root"; exit 1; }
case "$(uname -m)" in
  x86_64)  ARCH=amd64 ;;
  aarch64) ARCH=arm64 ;;
  *) echo "不支持的架构 $(uname -m)"; exit 1 ;;
esac

echo "[1/5] 下载 interactsh-server v$VER ($ARCH)"
apt-get update -qq >/dev/null 2>&1 || true
command -v unzip >/dev/null || (apt-get install -y -qq unzip >/dev/null 2>&1 || yum install -y -q unzip >/dev/null 2>&1)
tmp=$(mktemp -d)
# --- 下载（官方直连优先，失败自动换镜像）---
REL_PATH="projectdiscovery/interactsh/releases/download/v$VER/interactsh-server_${VER}_linux_${ARCH}.zip"

if [ -n "$FROM" ]; then
  case "$FROM" in
    *.zip) cp -f "$FROM" "$tmp/is.zip"; unzip -oq "$tmp/is.zip" interactsh-server -d "$tmp" ;;
    *)     install -m 0755 "$FROM" "$tmp/interactsh-server" ;;
  esac
  echo "  使用本地来源: $FROM"
else
  DL_OK=0
  for base in $DL_BASES; do
    if [ "$base" = "github" ]; then
      url="https://github.com/$REL_PATH"; label="直连 GitHub"
    else
      base="${base%/}"
      url="$base/https://github.com/$REL_PATH"; label="镜像 $base"
    fi
    echo "  尝试 $label ..."
    if curl -fsSL --connect-timeout 15 --max-time 600 --retry 2 --retry-delay 2 "$url" -o "$tmp/is.zip" \
       && unzip -tqq "$tmp/is.zip" >/dev/null 2>&1; then
      echo "  下载成功（$label，$(du -h "$tmp/is.zip" | cut -f1)）"
      if [ -n "$RELEASE_SHA256" ]; then
        got=$(sha256sum "$tmp/is.zip" | cut -d' ' -f1)
        if [ "$got" != "$RELEASE_SHA256" ]; then
          echo "  !! sha256 不匹配，拒绝使用该源" >&2
          echo "     期望 $RELEASE_SHA256" >&2
          echo "     实得 $got" >&2
          echo "     （若是升版本，请同步改脚本里的 RELEASE_SHA256；置空则跳过校验）" >&2
          continue
        fi
        echo "  sha256 校验通过"
      fi
      DL_OK=1
      break
    fi
    echo "  该源失败，换下一个"
  done
  if [ "$DL_OK" -ne 1 ]; then
    echo "所有下载源均失败。" >&2
    echo "  离线安装：在同架构机器上下载 zip，scp 过来后重跑" >&2
    echo "    bash $0 --from /path/interactsh-server_${VER}_linux_${ARCH}.zip" >&2
    echo "  或自定义镜像：MP_DL_MIRRORS='github https://your.mirror' bash $0" >&2
    exit 1
  fi
  unzip -oq "$tmp/is.zip" interactsh-server -d "$tmp"
fi
install -m 0755 "$tmp/interactsh-server" "$BIN"
rm -rf "$tmp"
"$BIN" -version 2>&1 | grep -o 'Current Version: [0-9.]*' | sed 's/^/  /' || echo "  版本读取失败"

echo "[2/5] 系统用户与端口权限"
id "$SVC_USER" >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin "$SVC_USER"
setcap 'cap_net_bind_service=+ep' "$BIN"
echo "  setcap 完成（允许非 root 绑 53/80/443）"

echo "[3/5] systemd 单元"
ACME_FLAG=""
if [ "$SKIP_ACME" = "1" ]; then ACME_FLAG=" -skip-acme"; echo "  已选：跳过 ACME（仅 HTTP + DNS，无 HTTPS）"; fi
cat > /etc/systemd/system/interactsh.service <<UNIT
[Unit]
Description=interactsh-server (self-hosted OAST)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$SVC_USER
Environment=HOME=/var/lib/interactsh
StateDirectory=interactsh
StateDirectoryMode=0700
ExecStart=$BIN -d $DOMAIN -i $PUBIP -lip $LISTEN_IP -t $TOKEN -disable-update-check -dns-port 53 -http-port $HTTP_PORT -https-port $HTTPS_PORT$ACME_FLAG
Restart=always
RestartSec=5
LimitNOFILE=65535
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/lib/interactsh
PrivateTmp=true
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload && systemctl enable interactsh >/dev/null 2>&1

echo "[4/5] 启动"
systemctl restart interactsh
sleep 4
if ! systemctl is-active --quiet interactsh; then
  echo "  启动失败，日志："
  journalctl -u interactsh -n 25 --no-pager
  exit 1
fi
echo "  运行中"

echo "[5/5] 自检"
ss -tuln | grep -E ":($HTTP_PORT|$HTTPS_PORT|53)\b" | sed 's/^/  /' || echo "  没有监听端口！"
probe="selfcheck-$(date +%s).$DOMAIN"
ans=$(dig +short +time=4 +tries=1 @127.0.0.1 A "$probe" 2>/dev/null | head -2 || true)
[ -n "$ans" ] && echo "  本机泛解析: $probe -> $(echo "$ans" | tr '\n' ' ')" || echo "  本机泛解析查不到（NS 委派未生效？）"

cat <<NEXT

════════════════════════════════════════════
完成。Token（客户端要用同一个）：

  $TOKEN

接下来在控制台做两件事：
  1) 注册 ns1/ns2 两个主机名 -> $PUBIP
  2) 给 $DOMAIN 加两条 NS 指向 ns1/ns2

安全组放行：UDP 53 / TCP 53 / TCP $HTTP_PORT / TCP $HTTPS_PORT

回到开发机验收：
  bash scripts/check-oast.sh $DOMAIN $PUBIP '$TOKEN'

接入 mp：
  export MP_OAST_SERVER=https://$DOMAIN
  export MP_OAST_TOKEN='$TOKEN'
  mp intel scan <TARGET> --dast --oast --yes
════════════════════════════════════════════
NEXT
