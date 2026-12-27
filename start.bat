@echo off
chcp 65001 >nul
title CS3D · 局域网 3D 反恐精英
cd /d "%~dp0"

rem ---- Windows 一键启动：检测 Node → 启动服务器 ----
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [错误] 未检测到 Node.js，请先安装 Node.js 18 或更新版本（LTS）： https://nodejs.org/
  echo 安装完成后重新双击本文件即可。
  echo.
  pause
  exit /b 1
)

echo 正在启动 CS3D 服务器（Windows）……请勿关闭本窗口，关闭即停止服务器。
echo 启动后浏览器打开 http://localhost:8090/ ；同一 Wi-Fi 下的同学用下面打印的「局域网访问」地址。
echo.
node server.js
echo.
echo 服务器已停止。
pause
