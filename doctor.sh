#!/usr/bin/env bash
# CS3D v4.34：环境自检（Linux）—— 调用客户端 --doctor，写出报告到用户数据目录 logs/cs3d-doctor.txt
# 用法： ./doctor.sh   （无图形界面时加 CS3D_DOCTOR_QUIET=1 只打印报告不弹窗）
cd "$(dirname "$0")" || exit 1
if [ -x "./CS3D" ]; then
  CS3D_DOCTOR_QUIET="${CS3D_DOCTOR_QUIET:-}" exec ./CS3D --doctor "$@"
elif [ -x "./node_modules/electron/dist/electron" ]; then
  CS3D_DOCTOR_QUIET="${CS3D_DOCTOR_QUIET:-}" exec ./node_modules/electron/dist/electron . --doctor "$@"
elif [ -x "../CS3D-linux-x64/CS3D" ]; then
  CS3D_DOCTOR_QUIET="${CS3D_DOCTOR_QUIET:-}" exec ../CS3D-linux-x64/CS3D --doctor "$@"
else
  echo "未找到 CS3D 客户端（./CS3D 或 node_modules/electron），请先运行 start.sh 或使用预打包客户端。"
  exit 1
fi
