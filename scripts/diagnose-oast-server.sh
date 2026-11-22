#!/usr/bin/env bash
# diagnose-oast-server — 在 OAST 服务器上跑，逐项定位「委派存在但 NS 不应答」。
#
# 用法（服务器上）：
#   bash diagnose-oast-server.sh oast.widesky.top 110.40.227.224
#
# 只读检查，不改任何配置。每项给通过/失败判据。
set -uo pipefail

DOMAIN="${1:-}"
PUBIP="${2:-}"
[ -n "$DOMAIN" ] || { echo "用法: bash $0 <OAST域名> <公网IP>" >&2; exit 2; }

pass=0; fail=0; warn=0
ok()   { printf '  [OK]   %s\n' "$1"; pass=$((pass+1)); }
bad()  { printf '  [FAIL] %s\n' "$1"; [ -n "${2:-}" ] && printf '         → %s\n' "$2"; fail=$((fail+1)); }
warno(){ printf '  [WARN] %s\n' "$1"; [ -n "${2:-}" ] && printf '         → %s\n' "$2"; warn=$((warn+1)); }
sec()  { printf '\n[%s] %s\n' "$1" "$2"; }

echo "════════ OAST 服务器诊断 ════════"
echo "  域名: $DOMAIN"
echo "  公网: $PUBIP"
echo "  主机: $(hostname) / $(uname -r)"
echo "  时间: $(date -Is)"

# ── 1. 二进制 ────────────────────────────────────────────────
sec 1 "interactsh-server 二进制"
BIN=$(command -v interactsh-server 2>/dev/null || echo "")
if [ -z "$BIN" ] && [ -x /usr/local/bin/interactsh-server ]; then BIN=/usr/local/bin/interactsh-server; fi
if [ -n "$BIN" ]; then
  ok "$BIN"
  "$BIN" -version 2>&1 | grep -o 'Current Version: [0-9.]*' | sed 's/^/         /'
  # setcap 决定能否以非 root 绑 53/80/443
  if command -v getcap >/dev/null; then
    cap=$(getcap "$BIN" 2>/dev/null)
    if echo "$cap" | grep -q cap_net_bind_service; then ok "setcap: $cap"
    else warno "没有 setcap cap_net_bind_service" "非 root 跑时绑不了 53/80/443；要么用 root，要么 setcap"; fi
  fi
else
  bad "找不到 interactsh-server" "跑 scripts/bootstrap-interactsh.sh 或手动 install 到 /usr/local/bin"
fi

# ── 2. 进程与 systemd ────────────────────────────────────────
sec 2 "进程状态"
if systemctl list-unit-files 2>/dev/null | grep -q '^interactsh.service'; then
  st=$(systemctl is-active interactsh 2>/dev/null)
  if [ "$st" = "active" ]; then ok "systemd interactsh = active"
  else bad "systemd interactsh = $st" "systemctl status interactsh --no-pager ; journalctl -u interactsh -n 40"; fi
  echo "         ── 最近日志 ──"
  journalctl -u interactsh -n 8 --no-pager 2>/dev/null | sed 's/^/         /'
else
  warno "没有 interactsh.service" "可能在前台跑，或没部署"
fi

if pgrep -af 'interactsh-server' >/dev/null 2>&1; then
  ok "进程存在: $(pgrep -c interactsh-server) 个"
  pgrep -af 'interactsh-server' | head -3 | sed 's/^/         /'
else
  bad "没有 interactsh-server 进程" "服务根本没启动——这就是 NS 不应答的直接原因"
fi

# ── 3. 监听端口 ──────────────────────────────────────────────
sec 3 "监听端口"
listen=$(ss -tulnp 2>/dev/null | grep -E 'interactsh' || ss -tuln 2>/dev/null | grep -E ':(53|80|443)\b')
if [ -n "$listen" ]; then
  echo "$listen" | sed 's/^/         /'
  echo "$listen" | grep -qE ':(0\.0\.0\.0|\[::\]|\*):53\b' && ok "53 在全部地址上监听" \
    || warno "53 没监听在 0.0.0.0/:: 上" "只绑 127.0.0.1 时外部无法解析"
  echo "$listen" | grep -qE '3\b|:53' || true
else
  bad "没有任何监听" "服务没起或立刻退出了"
  echo "$listen" | grep -qE ":(0\.0\.0\.0|\[::\]|\*):53\b" && ok "53 在全部地址上监听" \
    || warno "53 没监听在 0.0.0.0/:: 上" "只绑 127.0.0.1 时外部无法解析"
fi

# ── 4. 本机自答 ──────────────────────────────────────────────
sec 4 "本机解析自检（服务端应当自己答出泛解析）"
if command -v dig >/dev/null; then
  probe="self-$(date +%s).$DOMAIN"
  # 只认真正的 IP 形态答案。dig 把 "connection refused" 这类错误也写到 stdout，
  # 直接判 -n 非空会把「拒绝连接」当成「有应答」——本脚本自己就踩过。
  is_ip() { echo "$1" | grep -qE '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$|^[0-9a-fA-F:]+$'; }
  out=$(dig +short +time=4 +tries=1 @127.0.0.1 A "$probe" 2>/dev/null | head -1)
  if [ -n "$out" ] && is_ip "$out"; then ok "127.0.0.1 回 $probe -> $out"
  else bad "127.0.0.1 查不到 $probe" "interactsh 的 -d 参数是否等于 $DOMAIN？服务起了吗？"; fi
  # 用公网 IP 问自己，验证 bind 不是只在 loopback
  out2=$(dig +short +time=4 +tries=1 @"$PUBIP" A "$probe" 2>/dev/null | head -1)
  if [ -n "$out2" ] && is_ip "$out2"; then
    # 198.18.0.0/15 是 RFC 2544 基准段：若本机跑着 fake-IP 代理，
    # 任何 @IP 查询都会回这一类地址，判定为「有应答」是假阳性。
    case "$out2" in
      198.18.*|198.19.*) warno "直查 $PUBIP:53 拿到 $out2（RFC 2544 基准段）" "本机有 fake-IP 代理，此项不可信；在服务器上跑才准" ;;
      *) ok "直查 $PUBIP:53 有应答 -> $out2" ;;
    esac
  else bad "直查 $PUBIP:53 无应答" "53 只绑在 127.0.0.1，或本机防火墙挡了自己"; fi
else
  warno "没有 dig" "装 dnsutils / bind-utils"
fi

# ── 5. 本机防火墙 ────────────────────────────────────────────
sec 5 "本机防火墙"
if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q 'Status: active'; then
  echo "         ufw: active"
  ufw status 2>/dev/null | grep -E '53|80|443' | sed 's/^/         /' || warno "ufw 没放行 53/80/443"
elif command -v firewall-cmd >/dev/null && firewall-cmd --state 2>/dev/null | grep -q running; then
  echo "         firewalld: running"
  firewall-cmd --list-ports 2>/dev/null | tr ' ' '\n' | grep -E '^(53|80|443)' | sed 's/^/         /' || warno "firewalld 没放行端口"
else
  ok "本机 ufw/firewalld 未启用（或未安装）"
fi
iptables -S 2>/dev/null | grep -E 'DROP|REJECT' | grep -E '53|80|443' | head -3 | sed 's/^/         iptables: /' || true

# ── 6. 结论 ──────────────────────────────────────────────────
printf '\n════════ 结果: OK %d / WARN %d / FAIL %d ════════\n' "$pass" "$warn" "$fail"
if [ "$fail" -gt 0 ]; then
  cat <<'TIP'

最常见的两种：
  1. 服务没起 → systemctl start interactsh，再看 journalctl
  2. 53 没对外 → 云安全组要放行 UDP 53（TCP 53 也要），
     只开 TCP 时纯 DNS 型 OOB 完全测不到，表现是「模板跑了但 0 命中」

安全组是云平台上的，本脚本看不到，必须去控制台确认。
TIP
  exit 1
fi
echo "服务器侧检查通过。回到开发机跑："
echo "  bash scripts/check-oast.sh $DOMAIN $PUBIP '<TOKEN>'"
