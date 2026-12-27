#!/bin/bash
# CS3D · macOS 双击启动（在访达里双击本文件）
cd "$(dirname "$0")" || exit 1
exec node start.js "$@"
