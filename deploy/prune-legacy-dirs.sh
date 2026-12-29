#!/usr/bin/env bash
# =============================================================================
# prune-legacy-dirs.sh · 旧目录式 HTML 产物清理（幂等，默认 dry-run）
#
# CI 用法（默认只报告，不删除生产文件）：
#   ssh -i /root/.ssh/admin.xuyiheng.com_id_ed25519 -o StrictHostKeyChecking=accept-new \
#       root@39.107.225.222 'bash -s' < deploy/prune-legacy-dirs.sh
# 人工确认后实际清理（须先备份或核对 301/200 回退；tar 不同步 deploy/，用 stdin 执行）：
#   PRUNE_APPLY=1 bash -s < deploy/prune-legacy-dirs.sh
#
# 安全约束：
#   1) 只考虑 calculator/*/、calendar/*/、combo/*/ 中含 index.html 的旧目录产物；
#   2) 删除前逐个探测对应旧 URL 必须返回 200/301/302 回退，任一不满足即中止；
#   3) 仅删除 $ROOT 下由 glob 派生的相对路径，拒绝 .. 与绝对路径；
#   4) 不触碰任何 *.html 页面、资源哈希文件或其它目录。
# =============================================================================
set -u

ROOT=/www/wwwroot/uni-web
HOST=https://xuyiheng.com
APPLY=${PRUNE_APPLY:-0}

cd "$ROOT" || { echo "[skip] 站点根目录不存在：$ROOT"; exit 0; }

targets=()
shopt -s nullglob
for dir in calculator/*/ calendar/*/ combo/*/; do
  rel=${dir%/}
  case "$rel" in *..*|/*) continue ;; esac
  [ -f "$rel/index.html" ] || continue
  url="$HOST/$rel/"
  code=$(curl --http1.1 -sS -o /dev/null -w '%{http_code}' --max-time 15 "$url" 2>/dev/null) || code=000
  case "$code" in
    200|301|302) targets+=("$rel") ;;
    *) echo "[abort] $url 返回 $code，缺少 200/301 回退兜底，停止清理"; exit 1 ;;
  esac
done

if [ "${#targets[@]}" -eq 0 ]; then
  echo "[ok] 无旧目录式产物需要清理"
  exit 0
fi

if [ "$APPLY" != "1" ]; then
  printf '[dry-run] 发现 %d 个旧目录式产物（回退探测均通过），设置 PRUNE_APPLY=1 才会删除：\n' "${#targets[@]}"
  printf '  %s\n' "${targets[@]}"
  exit 0
fi

for rel in "${targets[@]}"; do
  rm -rf -- "$ROOT/$rel" || { echo "[error] 删除失败：$rel"; exit 1; }
  echo "[pruned] $rel"
done
echo "[done] 已清理 ${#targets[@]} 个旧目录式产物"
