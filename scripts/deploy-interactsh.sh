#!/usr/bin/env bash
# deploy-interactsh — 在服务器上一次性装好自建 interactsh。
#
# 在**服务器上**以 root 运行（不是在你的开发机上）：
#
#   sudo bash deploy-interactsh.sh oast.example.com <公网IP> <TOKEN> [http端口] [https端口]
#
# 例：
#   sudo bash deploy-interactsh.sh oast.example.com 1.2.3.4 s3cr3t-token
#   sudo bash deploy-interactsh.sh oast.example.com 1.2.3.4 s3cr3t-token 8080 8443   # 大陆未备案
#
# 做四件事：装二进制 → 建系统用户与权限 → 写 systemd → 自检
# 不改 DNS、不改云安全组（那些在控制台做，见 docs/OAST-SELFHOST.md）。
set -euo pipefail

DOMAIN="${1:-}"
PUBIP="${2:-}"
TOKEN="${3:-}"
HTTP_PORT="${4:-80}"
HTTPS_PORT="${5:-443}"
BIN=/usr/local/bin/interactsh-server
SVC_USER=interactsh

die() { printf '错误: %s\n' "$1" >&2; exit 1; }
say() { printf '\n== %s ==\n' "$1"; }

[ -n "$DOMAIN" ] || die "缺 OAST 域名。用法见文件头注释"
[ -n "$PUBIP" ]  || die "缺公网 IP"
[ -n "$TOKEN" ]  || die "缺 token（不设 token 的实例任何人可用，别这么干）"
[ "$(id -u)" -eq 0 ] || die "需要 root"

say "0. 环境检查"
command -v systemctl >/dev/null || die "没有 systemd，本脚本不适用"
case "$(uname -m)" in
  x86_64)  ARCH=amd64 ;;
  aarch64) ARCH=arm64 ;;
  *) die "不支持的架构: $(uname -m)" ;;
esac
echo "  架构: $ARCH"
echo "  域名: $DOMAIN"
echo "  公网IP: $PUBIP"
echo "  HTTP端口: $HTTP_PORT   HTTPS端口: $HTTPS_PORT"
echo "  低端口(<1024)需要 setcap: $([ "$HTTP_PORT" -lt 1024 ] && echo 是 || echo 否)"

say "1. 装二进制"
if [ -x "$BIN" ]; then
  echo "  已存在，跳过：$($BIN -version 2>&1 | head -1 || echo '(版本读取失败)')"
else
  if command -v go >/dev/null; then
    echo "  用 go install（最稳，版本可控）"
    GOBIN=/usr/local/bin go install github.com/projectdiscovery/interactsh/cmd/interactsh-server@latest
  else
    echo "  没有 go，从 release 下载"
    VER=$(curl -sI https://github.com/projectdiscovery/interactsh/releases/latest \
          | grep -i '^location:' | sed 's|.*/tag/v||' | tr -d '\r\n')
    [ -n "$VER" ] || die "取不到最新版本号；装个 go 或手动下 release"
    URL="https://github.com/projectdiscovery/interactsh/releases/download/v${VER}/interactsh-server_${VER}_linux_${ARCH}.zip"
    echo "  $URL"
    tmp=$(mktemp -d)
    curl -fsSL "$URL" -o "$tmp/is.zip" || die "下载失败: $URL"
    ( command -v unzip >/dev/null || (apt-get install -y unzip || yum install -y unzip) ) >/dev/null 2>&1 || true
    unzip -o -q "$tmp/is.zip" -d "$tmp"
    install -m 0755 "$tmp/interactsh-server" "$BIN"
    rm -rf "$tmp"
  fi
fi
[ -x "$BIN" ] || die "二进制没装成"
echo "  $($BIN -version 2>&1 | head -1)"

say "2. 系统用户与端口权限"
if ! id "$SVC_USER" >/dev/null 2>&1; then
  useradd --system --no-create-home --shell /usr/sbin/nologin "$SVC_USER"
  echo "  已建系统用户 $SVC_USER"
else
  echo "  用户 $SVC_USER 已存在"
fi

NEED_LOW=0
[ "$HTTP_PORT" -lt 1024 ] && NEED_LOW=1
[ "$HTTPS_PORT" -lt 1024 ] && NEED_LOW=1
[ "$NEED_LOW" -eq 1 ] && {
  # 53 一直是特权端口，所以基本总会走这条
  setcap 'cap_net_bind_service=+ep' "$BIN"
  echo "  已给二进制 setcap cap_net_bind_service（允许非 root 绑低端口）"
}

say "3. 写 systemd 单元"
cat > /etc/systemd/system/interactsh.service <<UNIT
[Unit]
Description=interactsh-server (self-hosted OAST for model_purge)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$SVC_USER
# ACME 证书存在 $HOME/.local/share/certmagic（实测），
# 所以 HOME 必须是可写的真实目录 —— 系统用户用 --no-create-home 时 HOME 是空的，
# 配合 ProtectHome=true 会让证书签发直接失败，表现为 HTTPS 起不来。
Environment=HOME=/var/lib/interactsh
StateDirectory=interactsh
StateDirectoryMode=0700
ExecStart=$BIN -d $DOMAIN -i $PUBIP -t $TOKEN -disable-update-check -http-port $HTTP_PORT -https-port $HTTPS_PORT
Restart=always
RestartSec=5
LimitNOFILE=65535
# 收紧：它只需要网络、绑定低端口、写自己的状态目录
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
systemctl daemon-reload
systemctl enable interactsh >/dev/null 2>&1
echo "  /etc/systemd/system/interactsh.service 已写入"

say "4. 启动"
systemctl restart interactsh
sleep 4
if systemctl is-active --quiet interactsh; then
  echo "  服务运行中"
else
  echo "  服务没起来，最近日志："
  journalctl -u interactsh -n 25 --no-pager
  exit 1
fi

say "5. 本机自检"
echo "  监听端口："
ss -tuln | grep -E ":($HTTP_PORT|$HTTPS_PORT|53)\b" || echo "    没有在听！看日志"
echo
echo "  服务端日志末尾："
journalctl -u interactsh -n 8 --no-pager | sed 's/^/    /'

say "5.5 证书存储目录"
if [ -d /var/lib/interactsh ]; then
  echo "  /var/lib/interactsh 存在（ACME 证书会落在这里）"
  ls -la /var/lib/interactsh 2>/dev/null | head -4 | sed 's/^/    /'
else
  echo "  !! /var/lib/interactsh 没建出来 —— 检查 systemd 单元的 StateDirectory"
fi

say "6. 本机 DNS 自检（对外可达性还需云安全组放开）"
if command -v dig >/dev/null; then
  probe="selfcheck-$(date +%s).$DOMAIN"
  ans=$(dig +short +time=4 +tries=1 @127.0.0.1 A "$probe" 2>/dev/null | head -2)
  if [ -n "$ans" ]; then
    echo "  本机泛解析正常：$probe -> $(echo "$ans" | tr '\n' ' ')"
  else
    echo "  !! 本机查不到泛解析。检查 -d 是否与 NS 委派的域一致"
  fi
else
  echo "  没有 dig，跳过"
fi

cat <<'NEXT'

== 接下来在控制台做（本脚本不碰）==

1) 域名注册商处：给主域注册 ns1/ns2 两个主机名，A 指向上面的公网 IP
2) 给 OAST 子域加 NS 委派 -> ns1/ns2
3) 云安全组入站放行：
     UDP 53（最容易漏）
     TCP 53
     TCP <HTTP_PORT>
     TCP <HTTPS_PORT>

然后回到你的开发机跑验收：

  bash scripts/check-oast.sh <OAST域名> <公网IP> '<TOKEN>'

全绿后再接到 mp：

  export MP_OAST_SERVER=https://<OAST域名>
  export MP_OAST_TOKEN='<TOKEN>'
  mp intel scan <TARGET> --dast --oast --yes

NEXT
