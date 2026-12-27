#!/usr/bin/env bash
# CS3D · 一键启动（macOS / Linux）—— 自动识别系统并打开默认浏览器
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "未检测到 Node.js，请先安装 Node.js 18+： https://nodejs.org/"
  exit 1
fi
exec node start.js "$@"
