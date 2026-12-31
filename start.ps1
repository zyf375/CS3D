# CS3D · 一键启动（Windows PowerShell）
# 用法：右键「使用 PowerShell 运行」，或在 PowerShell 里执行：  .\start.ps1
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host '[错误] 未检测到 Node.js，请先安装 Node.js 18 或更新版本（LTS）： https://nodejs.org/' -ForegroundColor Red
  Read-Host '按回车退出'
  exit 1
}
Write-Host '正在启动 CS3D 联机客户端（Windows · PowerShell）……会打开桌面窗口并在局域网广播本机房间'
& node "$PSScriptRoot\start.js" @args
