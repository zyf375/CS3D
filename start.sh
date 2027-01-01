#!/usr/bin/env bash
# CS3D v4.34 · 自研桌面终端启动（Linux）—— Electron 独立桌面窗口，不打开浏览器
#   ./start.sh                    启动客户端（自动补执行位 / 自动检测沙箱限制 / 缺库提示）
#   ./start.sh --doctor           环境自检（系统 / 显示 / 沙箱 / 网络 / 端口 / GPU）
#   ./start.sh --port=8091        换端口
cd "$(dirname "$0")" || exit 1
if [ ! -f "./electron/main.js" ] && [ ! -f "./resources/app/electron/main.js" ]; then
  echo "[CS3D] 当前目录不是 CS3D 客户端目录：$(pwd)"; exit 1
fi

ELF=""
if [ -f "./CS3D" ]; then ELF="./CS3D"
elif [ -f "../CS3D-linux-x64/CS3D" ]; then ELF="../CS3D-linux-x64/CS3D"
fi
[ -n "$ELF" ] && [ ! -x "$ELF" ] && chmod +x "$ELF" 2>/dev/null

SRC_ELECTRON=""
[ -x "./node_modules/electron/dist/electron" ] && SRC_ELECTRON="./node_modules/electron/dist/electron"

if [ -z "$ELF" ] && [ -z "$SRC_ELECTRON" ]; then
  if command -v node >/dev/null 2>&1; then
    echo "[提示] 未检测到 Electron 运行时（./CS3D 或 node_modules/electron），先降级用旧的 App 窗口（浏览器内核）启动。"
    echo "       要使用自研桌面终端：在该目录执行  npm install  后重新运行，或使用预打包的 Linux 客户端 CS3D。"
    exec node start.js "$@"
  fi
  echo "[错误] 未找到 CS3D 客户端（./CS3D 或 node_modules/electron），也未检测到 Node.js。"
  echo "       请使用预打包的 Linux 客户端（解压后运行 start.sh），或安装 Node.js 18+ 后执行 npm install。"
  exit 1
fi

# ① 图形环境检查（--doctor / --version / --no-open 不需要显示）
NEED_DISPLAY=1
DIAG=0
for a in "$@"; do
  case "$a" in --doctor|--check|--version|-v) NEED_DISPLAY=0; DIAG=1 ;; --no-open) NEED_DISPLAY=0 ;; esac
done
ADD_HEADLESS=""
if [ "$DIAG" = 1 ] && [ -z "${DISPLAY:-}" ] && [ -z "${WAYLAND_DISPLAY:-}" ]; then
  # 纯命令行诊断（--doctor / --version）在无显示器的服务器/SSH 下也能跑
  ADD_HEADLESS="--ozone-platform=headless"
fi
if [ "$NEED_DISPLAY" = 1 ] && [ -z "${DISPLAY:-}" ] && [ -z "${WAYLAND_DISPLAY:-}" ]; then
  echo "[CS3D] 未检测到图形界面（DISPLAY / WAYLAND_DISPLAY 均为空）。"
  echo "       请在桌面环境（X11 / Wayland）的终端里运行；SSH 远程请加 ssh -X，或先执行 export DISPLAY=:0。"
  echo "       只想做环境自检可运行： ./start.sh --doctor"
  exit 1
fi

# ② 运行库检查（ldd 看有没有缺失的 .so，给出对应发行版的安装命令）
if [ -n "$ELF" ]; then
  MISS="$(ldd "$ELF" 2>/dev/null | awk '/not found/{print $1}' | sort -u | tr '\n' ' ')"
  if [ -n "$MISS" ]; then
    echo "[CS3D] 检测到缺少系统运行库：$MISS"
    echo "  Debian/Ubuntu：sudo apt install libgtk-3-0 libnss3 libasound2 libgbm1 libxss1 libxtst6 libxshmfence1 libatk-bridge2.0-0 libcups2 libdrm2 libxcomposite1 libxdamage1 libxrandr2"
    echo "  Fedora/RHEL  ：sudo dnf install gtk3 nss alsa-lib mesa-libgbm libXScrnSaver libXtst libxshmfence at-spi2-atk cups-libs libdrm libXcomposite libXdamage libXrandr"
    echo "  （缺库时客户端可能无法启动；装完再运行 ./start.sh）"
  fi
fi

# ③ Chromium 沙箱：内核禁用 user namespace / AppArmor 限制且 chrome-sandbox 未 setuid root → 自动 --no-sandbox
ADD_NS=""
RESTRICTED=0
[ "$(cat /proc/sys/kernel/unprivileged_userns_clone 2>/dev/null)" = "0" ] && RESTRICTED=1
[ "$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null)" = "1" ] && RESTRICTED=1
if [ "$RESTRICTED" = 1 ]; then
  SB_DIR=""
  [ -n "$ELF" ] && SB_DIR="$(dirname "$ELF")"
  [ -z "$SB_DIR" ] && SB_DIR="./node_modules/electron/dist"
  OWN_MODE="$(stat -c '%u %a' "$SB_DIR/chrome-sandbox" 2>/dev/null || true)"
  if [ "$OWN_MODE" != "0 4755" ]; then
    ADD_NS="--no-sandbox"
    echo "[CS3D] 检测到系统限制了 Chromium 沙箱（userns / AppArmor），自动使用 --no-sandbox 启动（不影响游玩）。"
  fi
fi

# ④ 启动（WSL 无 GPU 时可用 CS3D_GPU_FLAGS="--disable-gpu --use-angle=swiftshader" 之类附加参数）
if [ -n "$ELF" ]; then
  exec "$ELF" "$@" $ADD_NS $ADD_HEADLESS ${CS3D_GPU_FLAGS:-}
else
  exec "$SRC_ELECTRON" . "$@" $ADD_NS $ADD_HEADLESS ${CS3D_GPU_FLAGS:-}
fi
