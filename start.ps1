# CS3D v4.34 · 自研桌面终端启动（Windows PowerShell）
# 用法：右键「使用 PowerShell 运行」，或： .\start.ps1 [--port=8091] [--name=客厅台式机] [--doctor]
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (Test-Path (Join-Path $PSScriptRoot 'CS3D.exe')) { Start-Process -FilePath (Join-Path $PSScriptRoot 'CS3D.exe') -ArgumentList $args; exit 0 }
foreach ($d in @('CS3D-win32-x64', 'CS3D-win-x64')) {
  $up = Join-Path (Split-Path $PSScriptRoot -Parent) (Join-Path $d 'CS3D.exe')
  if (Test-Path $up) { Start-Process -FilePath $up -ArgumentList $args; exit 0 }
}
$el = Join-Path $PSScriptRoot 'node_modules\electron\dist\electron.exe'
if (Test-Path $el) { & $el "$PSScriptRoot." @args; exit $LASTEXITCODE }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host '[错误] 未找到 CS3D.exe 自研桌面终端，也未检测到 Node.js。请使用预打包 Windows 客户端（双击 CS3D.exe）。' -ForegroundColor Red
  Read-Host '按回车退出'
  exit 1
}
Write-Host '[提示] 未检测到 Electron 运行时，先降级用旧 App 窗口启动；执行 npm install 后即可使用自研桌面终端。' -ForegroundColor Yellow
& node "$PSScriptRoot\start.js" @args
