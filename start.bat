@echo off
chcp 65001 >nul
title CS3D · 局域网 3D 反恐精英
cd /d "%~dp0"

rem ---- Windows 一键启动（CS3D 联机客户端）：检测 Node → 启动本机节点（+ 局域网 UDP 广播）→ 桌面窗口打开 CS3D ----
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [错误] 未检测到 Node.js，请先安装 Node.js 18 或更新版本（LTS）： https://nodejs.org/
  echo 安装完成后重新双击本文件即可。
  echo.
  pause
  exit /b 1
)

echo 正在启动 CS3D 联机客户端（Windows）……会用桌面窗口打开游戏，并自动在局域网广播本机房间；关闭本窗口即停止本机节点。
echo.
node "%~dp0start.js" %*
if errorlevel 1 (
  echo.
  echo 启动器异常退出，改为直接启动服务器……
  node "%~dp0server.js"
)
echo.
echo 本机节点已停止。
pause
