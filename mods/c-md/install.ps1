# 把 c-md（Markdown 檢視、編輯）裝進 herdr。
# 用法：powershell -ExecutionPolicy Bypass -File mods\c-md\install.ps1
$ErrorActionPreference = 'Stop'

$appHome = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $HOME '.config\herdr-app' }

Write-Host ''
Write-Host 'c-md：Markdown 檢視、編輯' -ForegroundColor Cyan
Write-Host ''

function Get-Layout {
    # The running window knows best; shared.json is saved later and can still name the last one.
    try {
        $status = herdr-app status | Out-String | ConvertFrom-Json
        if ($status.layout) { return [string]$status.layout }
    } catch {}
    try {
        $shared = Get-Content -Raw -Encoding UTF8 (Join-Path $appHome 'shared.json') | ConvertFrom-Json
        if ($shared.layout) { return [string]$shared.layout }
    } catch {}
    return 'main'
}

# herdr 只會把 Ctrl+點的處理加進使用者自己的版面；內建版面每次重開都會還原。
# 所以目前是內建版面時，先換到使用者自己的版面 c-main。
function Use-OwnLayout {
    $own = 'c-main'
    $layout = Get-Layout
    $shipped = $false
    try {
        $installed = Get-Content -Raw -Encoding UTF8 (Join-Path $appHome 'installed.json') | ConvertFrom-Json
        $shipped = $null -ne $installed.PSObject.Properties["layout:$layout"]
    } catch {}
    if (-not $shipped) { return }

    $hint = "目前的版面是 herdr 內建的 $layout，Ctrl+點 .md 不會生效。請先打開 herdr，再跑一次 install.ps1。"
    if (-not (Get-Command herdr-app -ErrorAction SilentlyContinue)) { Write-Host $hint -ForegroundColor Yellow; return }
    if (Test-Path (Join-Path $appHome "layouts\$own.json")) {
        herdr-app do layout.switch --name $own | Out-Null
    } else {
        herdr-app do layout.clone --name $layout --as $own | Out-Null
    }
    if ($LASTEXITCODE -ne 0) { Write-Host $hint -ForegroundColor Yellow; return }
    Write-Host "已切換到你自己的版面 $own（herdr 內建的 $layout 每次重開都會還原）。"
}
Use-OwnLayout

$target = Join-Path $appHome 'mods\c-md'
New-Item -ItemType Directory -Force $target | Out-Null
foreach ($file in 'main.js', 'link.js', 'mod.json', 'jsconfig.json') {
    Copy-Item -Force (Join-Path $PSScriptRoot $file) (Join-Path $target $file)
}
Write-Host "已安裝 c-md 到：$target"

Write-Host ''
Write-Host '完成。' -ForegroundColor Green
Write-Host '在終端機裡 Ctrl+點一個 .md 路徑，右邊就會開出來。'
