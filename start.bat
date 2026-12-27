@echo off
chcp 65001 >nul
title CS3D 局域网对战服务器
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [错误] 未检测到 Node.js，请先安装 Node.js 18 或更新版本（LTS）： https://nodejs.org/
  echo 安装完成后重新双击本文件即可。
  echo.
  pause
  exit /b 1
)
echo 正在启动 CS3D 服务器……（关闭本窗口即停止服务器）
echo.
node server.js
echo.
echo 服务器已停止。
pause
