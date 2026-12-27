# CS3D · 一键启动（Windows PowerShell）
# 用法：在 PowerShell 里执行  .\start.ps1  （或右键「使用 PowerShell 运行」）
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host '[错误] 未检测到 Node.js，请先安装 Node.js 18 或更新版本（LTS）： https://nodejs.org/' -ForegroundColor Red
  Read-Host '按回车退出'
  exit 1
}
Write-Host '正在启动 CS3D 服务器（Windows · PowerShell）……浏览器打开 http://localhost:8090/' -ForegroundColor Cyan
& node "$PSScriptRoot\server.js"
