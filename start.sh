#!/usr/bin/env bash
# CS3D · 联机客户端一键启动（macOS / Linux）—— 启动本机节点（局域网 UDP 广播）+ 桌面窗口打开游戏
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "未检测到 Node.js，请先安装 Node.js 18+： https://nodejs.org/"
  exit 1
fi
exec node start.js "$@"
