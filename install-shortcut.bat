@echo off
chcp 65001 >nul
title CS3D · 创建桌面快捷方式（Windows）
cd /d "%~dp0"
rem CS3D v4.34：在当前目录有 CS3D.exe 时，为它在桌面创建「CS3D 自研桌面终端」快捷方式
set "TARGET="
if exist "%~dp0CS3D.exe" set "TARGET=%~dp0CS3D.exe"
if not defined TARGET if exist "%~dp0..\CS3D-win32-x64\CS3D.exe" set "TARGET=%~dp0..\CS3D-win32-x64\CS3D.exe"
if not defined TARGET (
  echo 未找到 CS3D.exe，请先把本脚本放到预打包客户端目录（与 CS3D.exe 同目录）再运行。
  pause
  exit /b 1
)
powershell -NoProfile -Command "$ws=New-Object -ComObject WScript.Shell; $lnk=$ws.CreateShortcut([Environment]::GetFolderPath('Desktop') + '\CS3D 自研桌面终端.lnk'); $lnk.TargetPath='%TARGET%'; $lnk.WorkingDirectory=Split-Path '%TARGET%'; $lnk.IconLocation='%TARGET%,0'; $lnk.Description='CS3D · 局域网 3D 反恐精英'; $lnk.Save()"
if errorlevel 1 (
  echo [失败] 创建桌面快捷方式失败。
) else (
  echo [完成] 已在桌面创建「CS3D 自研桌面终端」快捷方式。
)
pause
