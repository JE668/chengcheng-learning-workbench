#!/bin/sh
# 容器启动前置检查：库坏了就别起飞。
#
# 为什么要在起飞前做：migrations 一旦面对一个「integrity 坏 / 迁移记录里有 failed 行 /
# child_id 指向不存在的孩子」的库，会在 ensureSchema 里抛错，于是**每一条路由都 500**，
# 而日志里只有一行表名相关的栈 —— 半夜没人会去读它。宁可现在拒绝启动：
# 容器带着非 0 退出码反复重启，一眼就能看见；备份里的好产物也还在原处。
#
# 逃生舱：DB_HEALTH_SKIP=1 时跳过（正在手工修复库的时候用）。
set -eu

if [ "${DB_HEALTH_SKIP:-0}" = "1" ]; then
  echo "[preflight] DB_HEALTH_SKIP=1，跳过数据库自检" >&2
else
  echo "[preflight] 启动前数据库自检（--preboot：允许迁移尚未执行）" >&2
  if ! node scripts/db-health.mjs --preboot; then
    echo "[preflight] 自检未通过，容器拒绝启动。" >&2
    echo "[preflight] 排查：node scripts/db-health.mjs 看全量报告；恢复：用 backups/ 里最近一份通过自检的产物替换 /data/local.db。" >&2
    exit 1
  fi
fi

exec node server.js
