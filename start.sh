#!/usr/bin/env bash
# CS3D · 一键启动（macOS / Linux）
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "未检测到 Node.js，请先安装 Node.js 18+： https://nodejs.org/"
  exit 1
fi
echo "正在启动 CS3D 服务器……（按 Ctrl+C 停止；浏览器打开 http://localhost:8090/）"
exec node server.js
