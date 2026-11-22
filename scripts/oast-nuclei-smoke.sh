#!/usr/bin/env bash
# OAST + nuclei 冒烟：验证 nuclei 自己能不能在我们自建的 interactsh 上
# 注册 -> 拿到 payload 域 -> 收到回调 -> 判定命中。
#
# 为什么单独一层：scripts/oast-selftest.mjs 验证的是**服务器**（协议层，零依赖）；
# 这里验证的是**nuclei 客户端**（interactsh 库 + matcher part: interactsh_protocol）。
# 两者都过，mp intel scan --oast 才真的能收到盲漏洞回调。
#
# 用法: bash scripts/oast-nuclei-smoke.sh [server] [token]
#       不传则读 intel/oast.json / MP_OAST_SERVER / MP_OAST_TOKEN
# 退出码: 0 命中 / 1 未命中

set -uo pipefail

cd "$(dirname "$0")/.." || exit 1

SERVER="${1:-${MP_OAST_SERVER:-}}"
TOKEN="${2:-${MP_OAST_TOKEN:-}}"

if [ -z "$SERVER" ] || [ -z "$TOKEN" ]; then
  CFG="$(node -e 'import("./ops/intel-scan.mjs").then(m=>{const c=m.resolveOast({});process.stdout.write(JSON.stringify(c))})' 2>/dev/null)"
  SERVER="${SERVER:-$(node -e "process.stdout.write(JSON.parse(process.argv[1]).server||'')" "$CFG")}"
  TOKEN="${TOKEN:-$(node -e "process.stdout.write(JSON.parse(process.argv[1]).token||'')" "$CFG")}"
fi

if [ -z "$SERVER" ]; then
  echo "没有 OAST server。先跑: mp intel oast set --server http://<域名>:8080 --token <t>" >&2
  exit 1
fi

command -v nuclei >/dev/null 2>&1 || { echo "找不到 nuclei" >&2; exit 1; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

cat > "$TMP/loop.yaml" <<'YAML'
id: mp-oast-loopback

info:
  name: OAST loopback (self-test)
  author: mp
  severity: info
  tags: mp-oast

http:
  - raw:
      - |
        GET /oast-probe HTTP/1.1
        Host: {{interactsh-url}}

    matchers:
      - type: word
        part: interactsh_protocol
        words:
          - "http"
          - "dns"
YAML

echo "== nuclei <-> 自建 OAST 冒烟 =="
echo "  server: $SERVER"
echo "  token : ${#TOKEN} 字符"
echo ""

# 目标就是 OAST 服务器自己：载荷直接打到它，形成最短闭环。
# 不依赖任何外部目标，也不依赖本机 DNS —— 所以这台机器的 fake-IP 代理不影响它。
OUT="$(timeout 150 nuclei -u "$SERVER" \
  -t "$TMP/loop.yaml" \
  -iserver "$SERVER" -itoken "$TOKEN" \
  -jsonl -silent -no-color -disable-update-check -timeout 10 2>&1)"

if echo "$OUT" | grep -q '"matcher-status":true'; then
  PROTO="$(echo "$OUT" | sed -n 's/.*"interaction":{"protocol":"\([a-z]*\)".*/\1/p' | head -1)"
  echo "  [OK] nuclei 收到回调，protocol=${PROTO:-?}"
  echo "== 结果: 通过 =="
  exit 0
fi

echo "  [FAIL] 没收到 nuclei 侧的命中"
echo ""
echo "  排查顺序："
echo "    1) node scripts/oast-selftest.mjs --server $SERVER --token <t>   # 先确认服务器本身通"
echo "    2) nuclei -u $SERVER -t <loop.yaml> -iserver $SERVER -itoken <t> -v -debug  # 看注册与请求"
echo ""
echo "== 结果: 未命中 =="
exit 1
