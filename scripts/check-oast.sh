#!/usr/bin/env bash
# check-oast — 自建 interactsh 的验收脚本。
#
# 把 docs/OAST-SELFHOST.md 的「验收清单」变成可执行的检查，逐条给结论。
# 每条都只读（除了会发一次 DNS/HTTP 请求），不动服务器配置。
#
# 用法：
#   bash scripts/check-oast.sh oast.example.com <SERVER_IP> [TOKEN]
#
# 失败判据：任一 REQUIRED 项 FAIL 即退出码 1。
set -uo pipefail

DOMAIN="${1:-}"
IP="${2:-}"
TOKEN="${3:-}"

if [ -z "$DOMAIN" ] || [ -z "$IP" ]; then
  echo "用法: bash $0 <oast域名> <服务器IP> [token]" >&2
  echo "例:   bash $0 oast.example.com 1.2.3.4 mytoken" >&2
  exit 2
fi

pass=0; fail=0; skip=0
ok()   { printf '  [OK]   %s\n' "$1"; pass=$((pass+1)); }
bad()  { printf '  [FAIL] %s\n' "$1"; [ -n "${2:-}" ] && printf '         %s\n' "$2"; fail=$((fail+1)); }
warn() { printf '  [SKIP] %s\n' "$1"; [ -n "${2:-}" ] && printf '         %s\n' "$2"; skip=$((skip+1)); }

have() { command -v "$1" >/dev/null 2>&1; }

echo "== 自建 OAST 验收 =="
echo "  域名: $DOMAIN"
echo "  服务器: $IP"
echo "  Token: $([ -n "$TOKEN" ] && echo '已提供' || echo '未提供（实例无认证时正常）')"
echo

# ---------- 1. NS 委派 ----------
echo "[1] NS 委派"
if have dig; then
  ns=$(dig +short NS "$DOMAIN" 2>/dev/null | head -3)
  if [ -n "$ns" ]; then
    ok "NS 记录: $(echo "$ns" | tr '\n' ' ')"
    n=$(echo "$ns" | wc -l | tr -d ' ')
    if [ "$n" -lt 2 ]; then
      warn "只有 $n 条 NS（IANA 要求 ≥2，且不能指向同一 IP）"
    fi
  else
    bad "查不到 NS 记录" "在域名注册商处把 $DOMAIN 委派给 ns1/ns2（见文档 §2）"
  fi
else
  warn "没有 dig，跳过 NS 检查"
fi

# ---------- 2. A 记录（委派后应由 interactsh 自己答） ----------
echo "[2] 泛解析 A 记录"
if have dig; then
  probe="check-$(date +%s).$DOMAIN"
  a=$(dig +short A "$probe" 2>/dev/null | head -2)
  if [ -n "$a" ]; then
    ok "随机子域解析到: $(echo "$a" | tr '\n' ' ')"
    if echo "$a" | grep -qF "$IP"; then
      ok "解析结果与预期服务器 IP 一致"
    else
      case "$a" in
        198.18.*|198.19.*)
          # RFC 2544 基准段：本机走 fake-IP 代理时任何域名都解析到这一带，
          # 此时不一致不代表服务端有问题。
          warn "解析到 $a（RFC 2544 基准段）" "本机 fake-IP 代理，此条不可信；换直连机器复验"
          ;;
        *)
          bad "解析到 $a，与预期 $IP 不一致" "确认 -i 参数与安全组；或 NS 委派尚未生效（等 TTL）"
          ;;
      esac
    fi
  else
    bad "随机子域查不到 A 记录" "服务端是否在跑？NS 是否已委派？"
  fi
else
  warn "没有 dig，跳过"
fi

# ---------- 3. DNS 端口可达 ----------
echo "[3] UDP 53 可达（最容易漏的一条）"
if have dig; then
  # 直接问权威（绕过本机缓存/代理），只看有没有回应
  # 不能只看 +short 非空：本机若走 fake-IP 代理（198.18.x.x 那种），
  # 任何解析请求都会被代理接住，看起来"有响应"但目标机器其实不通。
  # 所以要同时看两件事：状态是 NOERROR，且真的回了 A 记录。
  # 用一个随机子域而不是主域名：递归解析器（8.8.8.8 / 1.1.1.1）对不存在的
  # 子域回 NXDOMAIN，只有真正的 interactsh（权威 + 泛解析）才回 A 记录。
  # 直接问主域名会区分不出「我的服务」和「公共递归」。
  probe="dk-$(date +%s)-$RANDOM.$DOMAIN"
  raw=$(dig +time=5 +tries=1 @"$IP" A "$probe" 2>&1)
  # 第三关：答案不能是 fake-IP 段。本机的透明代理会对任何 @IP 查询都
  # 回 NOERROR + A 记录（198.18.0.0/15 是 RFC 2544 基准段）。
  # 不判这一条时，查一个根本不存在的 IP 也会「通过」，检查等于没做。
  ans=$(echo "$raw" | grep -oE "^$probe\..*IN[[:space:]]+A[[:space:]]+[0-9.]+" | grep -oE "[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$" | head -1)
  if echo "$raw" | grep -q "status: NOERROR" && [ -n "$ans" ]; then
    case "$ans" in
      198.18.*|198.19.*)
        warn "直查 $IP:53 拿到 $ans（RFC 2544 基准段）" "本机 fake-IP 代理截住了查询，此条不可信；换直连机器复验"
        ;;
      *)
        ok "直查 $IP:53 有 NOERROR，A = $ans"
        ;;
    esac
  elif echo "$raw" | grep -qiE 'connection timed out|no servers could be reached'; then
    bad "直查 $IP:53 超时" "安全组要开 UDP 53（只开 TCP 时纯 DNS 型 OOB 完全测不到）"
  else
    warn "直查 $IP:53 应答异常" "$(echo "$raw" | grep -iE 'status:' | head -1) —— fake-IP 代理下不可信"
  fi
else
  warn "没有 dig，跳过"
fi

# ---------- 4. HTTP ----------
echo "[4] HTTP 可达"
code=$(curl -s -o /dev/null -m 10 -w '%{http_code}' "http://$DOMAIN/" 2>/dev/null)
if [ "$code" = "200" ] || [ "$code" = "404" ]; then
  ok "http://$DOMAIN/ -> $code"
else
  bad "http://$DOMAIN/ -> ${code:-无响应}" "安全组开 80；大陆服务器确认备案（见文档 §5）"
fi

# ---------- 5. HTTPS / ACME ----------
echo "[5] HTTPS（ACME 证书）"
code=$(curl -sk -o /dev/null -m 10 -w '%{http_code}' "https://$DOMAIN/" 2>/dev/null)
if [ "$code" = "200" ] || [ "$code" = "404" ]; then
  ok "https://$DOMAIN/ -> $code"
  # 证书主体是否是本域名
  cn=$(echo | timeout 10 openssl s_client -connect "$DOMAIN:443" -servername "$DOMAIN" 2>/dev/null \
       | openssl x509 -noout -subject 2>/dev/null | head -1)
  if [ -n "$cn" ]; then ok "证书: $(echo "$cn" | sed 's/subject=//')"; else warn "读不到证书主体"; fi
else
  bad "https://$DOMAIN/ -> ${code:-无响应}" "80 不可达时 ACME 会失败；也可用 -cert/-privkey 自带证书"
fi

# ---------- 6. nuclei 注册 ----------
echo "[6] nuclei 能否注册到该实例"
if have nuclei; then
  tpl="$HOME/nuclei-templates/dast/vulnerabilities/ssrf/response-ssrf.yaml"
  if [ -f "$tpl" ]; then
    # -v 必须有：「Using Interactsh Server」这行只在 verbose 下打印，
    # 不加 -v 会把「注册成功」误判成「没注册」。
    # 目标必须带参数：DAST 变体的是 URL 里已有的参数，没有参数时模板会被跳过，
    # interactsh 根本不会初始化 —— 表现为「没注册」。
    # 2026-11-22 踩过：用 http://127.0.0.1:1（无参）跑，误判成注册失败。
    args=(-u "https://$DOMAIN/?url=probe" -t "$tpl" -no-color -disable-update-check -dast -v -iserver "https://$DOMAIN")
    [ -n "$TOKEN" ] && args+=(-itoken "$TOKEN")
    out=$(timeout 45 nuclei "${args[@]}" < /dev/null 2>&1 | grep -i 'Using Interactsh Server' | head -1)
    if [ -n "$out" ]; then
      ok "注册成功: $(echo "$out" | sed 's/.*Using/Using/')"
    else
      bad "未见 'Using Interactsh Server'" "检查 token 是否配对；或加 -v 看详细错误"
    fi
  else
    warn "找不到 $tpl" "跑 bash scripts/fetch-templates.sh"
  fi
else
  warn "没有 nuclei，跳过"
fi

echo
echo "== 结果: OK $pass / FAIL $fail / SKIP $skip =="
if [ "$fail" -gt 0 ]; then
  echo "有 FAIL 项。逐条对照 docs/OAST-SELFHOST.md §8 常见失败。"
  exit 1
fi
if [ "$pass" -eq 0 ]; then
  echo "一条都没验成 —— 确认本机有 dig / curl / nuclei。"
  exit 1
fi
echo "全部 REQUIRED 项通过。"
echo
echo "接入本项目："
echo "  export MP_OAST_SERVER=https://$DOMAIN"
[ -n "$TOKEN" ] && echo "  export MP_OAST_TOKEN='<token>'"
echo "  mp intel scan <TARGET> --dast --oast --yes"
