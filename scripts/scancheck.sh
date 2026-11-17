#!/bin/bash
# scancheck.sh —— 扫描前必跑：确认目标流量没有掉进 Clash TUN
#
# 背景：Clash Verge 的 TUN(198.18.0.0/30) 劫持默认路由，对任何 SYN 先本地回握手，
#       导致 nmap / nc 报「所有端口 open」。解法是 tun.route-exclude-address
#       把目标摘出 TUN（Clash Verge → 订阅 → 全局扩展配置 Merge）。
#
# 注意：只有「经物理网卡可直达」的目标才能加进 exclude。
#       校园内网 10.21.22.0/24 / 222.30.145.0/24 是靠 Clash 代理才通的，
#       加进 exclude 会直接断连 —— 那些机器不要扫端口，用 ssh。
#
# 用法：./scancheck.sh 111.63.183.17

T="${1:?用法: $0 <target-ip>}"
FAIL=0

echo "=== 1. 目标是否绕开了 TUN ==="
DESTS=$(python3 -c "
import struct, ipaddress, sys
t = sys.argv[1]
def h2ip(h): return '.'.join(str(b) for b in struct.pack('<I', int(h,16)))
rows=[]
with open('/proc/net/route') as f:
    next(f)
    for line in f:
        p=line.split()
        rows.append((p[0], h2ip(p[1]), h2ip(p[7]), int(p[6])))
ip=int(ipaddress.IPv4Address(t)); best=None
for iface,dest,mask,metric in rows:
    d=int(ipaddress.IPv4Address(dest)); m=int(ipaddress.IPv4Address(mask))
    if (ip & m)==(d & m):
        plen=m.bit_count()
        if best is None or plen>best[0] or (plen==best[0] and metric<best[1]):
            best=(plen,metric,iface,f'{dest}/{mask}')
print(best[2], best[3], best[1]) if best else print('none')
" "$T" 2>/dev/null)
echo "  -> $DESTS"
IFACE=$(echo "$DESTS" | awk '{print $1}')
if [ "$IFACE" = "eth3" ]; then
  echo "  ✗ 目标走 TUN(eth3) —— 端口扫描结果不可信"
  case "$T" in
    10.21.22.*|222.30.145.*)
      echo "    （这是校园内网，靠 Clash 代理才通；不要扫端口，用 ssh）"
      ;;
    *)
      echo "    修：Clash Verge → 订阅 → 全局扩展配置(Merge) → tun.route-exclude-address 加 $T/32"
      ;;
  esac
  FAIL=1
else
  echo "  ✓ 目标走物理网卡（$IFACE）"
fi

echo
echo "=== 2. 假端口对照（这些端口在目标上一定不存在）==="
for p in 9999 12345 54321; do
  if timeout 3 bash -c "echo > /dev/tcp/$T/$p" 2>/dev/null; then
    echo "  ✗ $p 报 open —— TUN 在合成握手"
    FAIL=1
  else
    echo "  ✓ $p closed"
  fi
done

echo
echo "=== 3. 已知开放端口对照 ==="
FOUND=""
for p in 22 80 443; do
  if timeout 3 bash -c "echo > /dev/tcp/$T/$p" 2>/dev/null; then
    echo "  ✓ $p open"; FOUND=1
  fi
done
[ -z "$FOUND" ] && { echo "  （22/80/443 都不开，可能只开了业务端口，不代表路由错）"; }

echo
if [ "$FAIL" = "0" ]; then
  echo "结论：可以扫描（必须用 nmap -sT，不要用 -sS）"
  exit 0
else
  echo "结论：不要扫描，结果会是假的"
  exit 1
fi
