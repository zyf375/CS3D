@echo off
chcp 65001 >nul
title CS3D · 自研桌面终端
cd /d "%~dp0"

rem ================= CS3D v4.34 自研桌面终端启动器（Windows） =================
rem 优先使用 Electron 自研客户端（独立桌面窗口，不打开浏览器）：
rem   ① 同目录或上级目录的预打包客户端 CS3D.exe → 直接启动；
rem   ② 本目录已装 Electron 运行时（node_modules\electron）→ 用 electron.exe 启动；
rem   ③ 两者都没有 → 提示获取方式，并降级用旧的桌面 App 窗口启动（需要 Node.js）。
rem 支持参数：--port=8091  --name=客厅台式机  --doctor（环境自检）  --version

if exist "%~dp0CS3D.exe" (
  start "" /D "%~dp0" "%~dp0CS3D.exe" %*
  exit /b 0
)
if exist "%~dp0..\CS3D-win32-x64\CS3D.exe" (
  pushd "%~dp0..\CS3D-win32-x64" || exit /b 1
  start "" "CS3D.exe" %*
  popd
  exit /b 0
)
if exist "%~dp0..\CS3D-win-x64\CS3D.exe" (
  pushd "%~dp0..\CS3D-win-x64" || exit /b 1
  start "" "CS3D.exe" %*
  popd
  exit /b 0
)
if exist "%~dp0node_modules\electron\dist\electron.exe" (
  "%~dp0node_modules\electron\dist\electron.exe" "%~dp0." %*
  exit /b %errorlevel%
)

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [错误] 没有找到 CS3D 自研桌面终端（CS3D.exe），也没有检测到 Node.js。
  echo        请使用预打包的 Windows 客户端（解压后双击 CS3D.exe），
  echo        或安装 Node.js 18+ 后在本目录执行  npm install  再双击 start.bat。
  echo.
  pause
  exit /b 1
)

echo [提示] 未检测到 Electron 运行时（node_modules\electron），本次先用旧的 App 窗口（浏览器内核）启动。
echo        想要自研桌面终端：在本目录执行  npm install  后重新双击 start.bat（或使用预打包的 CS3D.exe 客户端）。
echo.
node "%~dp0start.js" %*
echo.
pause
