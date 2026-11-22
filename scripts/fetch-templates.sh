#!/usr/bin/env bash
# fetch-templates — 拉 nuclei 模板库到本机，供 build-intel.mjs 解析。
#
# 模板库是 build-intel 的第五个数据源，也是唯一**给出规范产品名**的源：
#   武器源（ExploitDB / PoC-in-GitHub）只有自由文本描述
#   KEV 只覆盖 1,790 条
#   模板的 info.metadata.vendor/product 是 apache / tomcat 这种 CPE 风格写法
# 实测（2026-11-22）：14,160 个模板，6,505 个带 product，能给 685 条无产品名的 CVE 补上。
#
# 用法：
#   bash scripts/fetch-templates.sh              # 默认装到 ~/nuclei-templates
#   bash scripts/fetch-templates.sh /opt/tpl     # 指定目录
#
# 失败判据：
#   - git clone 非 0 退出 → 检查网络或代理
#   - 目录里 *.yaml 数量 < 10000 → 模板不全，重拉
set -euo pipefail

DEST="${1:-$HOME/nuclei-templates}"
REPO="https://github.com/projectdiscovery/nuclei-templates.git"

echo "== nuclei 模板库 =="
echo "目标目录: $DEST"

if [ -d "$DEST/.git" ]; then
  echo "-- 已存在，尝试增量更新"
  if git -C "$DEST" pull --ff-only 2>/dev/null; then
    echo "   已更新到最新"
  else
    echo "   更新失败（可能是浅克隆或本地改动），保留现有版本继续"
  fi
else
  if [ -d "$DEST" ] && [ "$(ls -A "$DEST" 2>/dev/null | head -1)" ]; then
    echo "!! $DEST 非空且不是 git 仓库，拒绝覆盖。换目录或先清理。" >&2
    exit 2
  fi
  echo "-- 克隆（浅克隆，约 200MB）"
  git clone --depth 1 "$REPO" "$DEST"
fi

COUNT=$(find "$DEST" -name '*.yaml' -o -name '*.yml' 2>/dev/null | grep -v '/.git/' | wc -l | tr -d ' ')
echo "   模板数量: $COUNT"

if [ "$COUNT" -lt 10000 ]; then
  echo "!! 模板数量异常偏少（<$COUNT），可能克隆不完整。重试：rm -rf $DEST && bash $0" >&2
  exit 1
fi

echo
echo "完成。构建情报库时指定该目录："
echo "  node scripts/build-intel.mjs --templates $DEST"
echo
echo "（默认会读 ~/nuclei-templates，所以装在默认位置就不用传参）"
