#!/usr/bin/env bash
# CS3D v4.34：安装 Linux 桌面快捷方式（GNOME / KDE / XFCE 等遵循 freedesktop 的桌面环境）
# 用法： ./install-desktop.sh        在当前目录或 ../CS3D-linux-x64 找到客户端 → 写入 ~/.local/share/applications/cs3d.desktop
#        uninstall-desktop.sh 可卸载（如果存在）
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
TARGET=""
[ -x "$HERE/CS3D" ] && TARGET="$HERE/CS3D"
[ -z "$TARGET" ] && [ -f "$HERE/../CS3D-linux-x64/CS3D" ] && { chmod +x "$HERE/../CS3D-linux-x64/CS3D" 2>/dev/null; TARGET="$(cd "$HERE/../CS3D-linux-x64" && pwd)/CS3D"; }
if [ -z "$TARGET" ]; then
  echo "未找到 CS3D 客户端可执行文件（./CS3D 或 ../CS3D-linux-x64/CS3D）。"
  echo "请把本脚本放到预打包客户端目录（与 CS3D 同目录）后运行。"
  exit 1
fi
APP_DIR="$(dirname "$TARGET")"
ICON="$APP_DIR/resources/app/electron/assets/icon.png"
[ -f "$ICON" ] || ICON="$APP_DIR/../electron/assets/icon.png"
DESK_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$DESK_DIR"
DESK="$DESK_DIR/cs3d.desktop"
cat > "$DESK" <<DESKTOP
[Desktop Entry]
Type=Application
Version=1.0
Name=CS3D 自研桌面终端
Name[en]=CS3D Desktop Client
Comment=CS3D · 局域网 3D 反恐精英（自研 Electron 桌面客户端）
Exec="$TARGET" --port=8090
Path=$APP_DIR
Icon=$ICON
Terminal=false
Categories=Game;ActionGame;
StartupWMClass=CS3D
StartupNotify=true
DESKTOP
chmod +x "$DESK"
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$DESK_DIR" >/dev/null 2>&1 || true
# 如果存在 ~/Desktop 或 ~/桌面，也复制一份
for d in "$HOME/Desktop" "$HOME/桌面"; do
  if [ -d "$d" ]; then cp -f "$DESK" "$d/cs3d.desktop" 2>/dev/null && chmod +x "$d/cs3d.desktop" 2>/dev/null; echo "已复制到桌面：$d/cs3d.desktop"; fi
done
echo "[完成] 已安装应用菜单快捷方式：$DESK"
echo "       Exec: $TARGET"
