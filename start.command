#!/bin/bash
# CS3D · macOS 联机客户端双击启动（在访达里双击本文件）—— 本机节点 + 桌面窗口
cd "$(dirname "$0")" || exit 1
exec node start.js "$@"
