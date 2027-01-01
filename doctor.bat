@echo off
chcp 65001 >nul
title CS3D · 环境自检
cd /d "%~dp0"
rem CS3D v4.34：环境自检（Windows）—— 调用客户端 --doctor，报告保存到 %APPDATA%\CS3D\logs\cs3d-doctor.txt
if exist "%~dp0CS3D.exe" (
  "%~dp0CS3D.exe" --doctor
  pause
  exit /b 0
)
if exist "%~dp0..\CS3D-win32-x64\CS3D.exe" (
  "%~dp0..\CS3D-win32-x64\CS3D.exe" --doctor
  pause
  exit /b 0
)
if exist "%~dp0node_modules\electron\dist\electron.exe" (
  "%~dp0node_modules\electron\dist\electron.exe" "%~dp0." --doctor
  pause
  exit /b 0
)
echo 未找到 CS3D 自研桌面客户端（CS3D.exe 或 node_modules\electron），无法运行自检。
pause
