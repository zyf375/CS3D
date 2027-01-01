@echo off
chcp 65001 >nul
title CS3D · 防火墙放行（Windows）
rem CS3D v4.34：一键放行 Windows 防火墙（TCP 8090 网页/联机端口 + UDP 45654 局域网发现）
rem 需要管理员权限：没有权限时会自动请求 UAC 提权后重新运行本脚本。
net session >nul 2>&1
if errorlevel 1 (
  echo 正在请求管理员权限……
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
netsh advfirewall firewall delete rule name="CS3D LAN TCP" >nul 2>&1
netsh advfirewall firewall delete rule name="CS3D LAN UDP" >nul 2>&1
netsh advfirewall firewall add rule name="CS3D LAN TCP" dir=in action=allow protocol=TCP localport=8090 profile=any >nul
netsh advfirewall firewall add rule name="CS3D LAN UDP" dir=in action=allow protocol=UDP localport=45654 profile=any >nul
if errorlevel 1 (
  echo [失败] 添加防火墙规则失败，请确认是以管理员身份运行。
) else (
  echo [完成] 已放行 CS3D 端口规则（专用/公用/域网络）：
  echo        TCP 8090   —— 游戏网页 / 联机 / 局域网平台
  echo        UDP 45654  —— 同一 Wi-Fi 自动发现房间
  echo 如改过端口（--port=8091），请再执行：
  echo   netsh advfirewall firewall add rule name="CS3D LAN TCP 8091" dir=in action=allow protocol=TCP localport=8091
)
echo.
pause
