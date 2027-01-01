#!/usr/bin/env bash
# CS3D v4.33 · 自研桌面终端启动（Linux）—— Electron 独立桌面窗口，不打开浏览器
cd "$(dirname "$0")" || exit 1
if [ -x "./CS3D" ]; then exec ./CS3D "$@"; fi
if [ -x "./node_modules/electron/dist/electron" ]; then exec ./node_modules/electron/dist/electron . "$@"; fi
if [ -x "../CS3D-linux-x64/CS3D" ]; then exec ../CS3D-linux-x64/CS3D "$@"; fi
if ! command -v node >/dev/null 2>&1; then
  echo "未找到 CS3D 自研桌面终端（./CS3D 或 node_modules/electron），也未检测到 Node.js。"
  echo "请使用预打包客户端，或安装 Node.js 18+ 后执行 npm install。"
  exit 1
fi
echo "[提示] 未检测到 Electron 运行时，先降级用旧的 App 窗口（浏览器内核）启动；执行 npm install 后即可使用自研桌面终端。"
exec node start.js "$@"
