@echo off
chcp 65001 >nul
title CS3D · 局域网 3D 反恐精英
cd /d "%~dp0"

rem ---- Windows 一键启动：检测 Node → 启动服务器 → 自动打开默认浏览器 ----
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [错误] 未检测到 Node.js，请先安装 Node.js 18 或更新版本（LTS）： https://nodejs.org/
  echo 安装完成后重新双击本文件即可。
  echo.
  pause
  exit /b 1
)

echo 正在启动 CS3D（Windows）……会自动用默认浏览器打开游戏；关闭本窗口即停止服务器。
echo.
node "%~dp0start.js" %*
if errorlevel 1 (
  echo.
  echo 启动器异常退出，改为直接启动服务器……
  node "%~dp0server.js"
)
echo.
echo 服务器已停止。
pause
