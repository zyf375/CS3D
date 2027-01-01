#!/bin/bash
# CS3D v4.34 · macOS 自研桌面终端双击启动（访达里双击本文件）—— Electron 独立窗口，不打开浏览器
cd "$(dirname "$0")" || exit 1
if [ -x "./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" ]; then
  exec "./node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" . "$@"
fi
if command -v node >/dev/null 2>&1; then
  echo "[提示] 未检测到 Electron 运行时，先降级用旧的 App 窗口启动；执行 npm install 后即可使用自研桌面终端。"
  exec node start.js "$@"
fi
echo "未找到 Electron 运行时，也未检测到 Node.js。"
exit 1
