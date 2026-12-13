#!/usr/bin/env bash
# 把 public/raz、public/textbooks 链接到本地媒体目录（raz/textbooks 已剥离出 Git）。
#
# 背景：2026-12 起仓库不再跟踪这两个目录（共 ~515MB），生产由 NAS 卷挂载，
# 本地开发需要它们才能跑 pnpm check-media、asset-manifests 的磁盘断言、
# 以及本地打开绘本 PDF / 视频 / 课本 PDF。
#
# 用法：
#   ./scripts/link-media.sh /path/to/media        # 目录里有 raz/ 与 textbooks/
#   ./scripts/link-media.sh                       # 默认找 ../media、~/media
#
# 幂等：已是正确 symlink 则跳过；目标目录不存在则明确报错并退出。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PUBLIC="$ROOT/public"

if [ $# -ge 1 ]; then
  MEDIA="$1"
else
  MEDIA=""
  for cand in "$ROOT/../media" "$HOME/media" "/vol1/1000/Docker/chengcheng-workbench/media"; do
    if [ -d "$cand/raz" ] || [ -d "$cand/textbooks" ]; then MEDIA="$cand"; break; fi
  done
fi

if [ -z "$MEDIA" ]; then
  echo "❌ 没找到媒体目录。请显式指定：" >&2
  echo "   ./scripts/link-media.sh /path/to/media" >&2
  echo "   该目录下应有 raz/ 与 textbooks/（可从 NAS 的 media 目录或历史备份复制）。" >&2
  exit 1
fi

if [ ! -d "$MEDIA" ]; then
  echo "❌ 媒体目录不存在：$MEDIA" >&2
  exit 1
fi

mkdir -p "$PUBLIC"
linked=0
skipped=0

for name in raz textbooks; do
  src="$MEDIA/$name"
  dst="$PUBLIC/$name"
  if [ ! -d "$src" ]; then
    echo "⚠️  跳过 $name：$src 不存在" >&2
    continue
  fi
  if [ -L "$dst" ]; then
    cur="$(readlink "$dst")"
    if [ "$cur" = "$src" ]; then
      echo "✓ $name 已链接 → $cur"
      skipped=$((skipped+1))
      continue
    fi
    echo "↻ 重建 $name 链接：$cur → $src"
    rm "$dst"
  elif [ -d "$dst" ]; then
    echo "⚠️  $dst 已是真实目录（未被剥离的旧 clone？），保持不动。" >&2
    skipped=$((skipped+1))
    continue
  fi
  ln -s "$src" "$dst"
  echo "✓ 链接 $name → $src"
  linked=$((linked+1))
done

echo ""
echo "完成：新建 $linked 个链接，跳过 $skipped 个。媒体根目录：$MEDIA"
echo "验证：pnpm check-media"