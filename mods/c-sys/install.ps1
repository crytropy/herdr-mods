# 把 c-sys（CPU、記憶體用量）裝進 herdr，放在最下面狀態列的右邊。
# 用法：powershell -ExecutionPolicy Bypass -File mods\c-sys\install.ps1
$ErrorActionPreference = 'Stop'

$appHome = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $HOME '.config\herdr-app' }
$utf8 = New-Object Text.UTF8Encoding $false
$width = 230

Write-Host ''
Write-Host 'c-sys：CPU、記憶體用量' -ForegroundColor Cyan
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

# herdr 每次啟動都會把自己的版面（main 等）還原成原廠版，改了也留不住。
# 所以目前是內建版面時，先換到使用者自己的版面 c-main。
function Use-OwnLayout {
    $own = 'c-main'
    $layout = Get-Layout
    $shipped = $false
    try {
        $installed = Get-Content -Raw -Encoding UTF8 (Join-Path $appHome 'installed.json') | ConvertFrom-Json
        $shipped = $null -ne $installed.PSObject.Properties["layout:$layout"]
    } catch {}
    if (-not $shipped) { return $layout }

    $hint = "目前的版面是 herdr 內建的 $layout，改了重開就會還原。請先打開 herdr，再跑一次 install.ps1。"
    if (-not (Get-Command herdr-app -ErrorAction SilentlyContinue)) { throw $hint }
    if (Test-Path (Join-Path $appHome "layouts\$own.json")) {
        herdr-app do layout.switch --name $own | Out-Null
    } else {
        herdr-app do layout.clone --name $layout --as $own | Out-Null
    }
    if ($LASTEXITCODE -ne 0) { throw $hint }
    Write-Host "已切換到你自己的版面 $own（herdr 內建的 $layout 每次重開都會還原）。"
    return $own
}

# Copy the mod before the layout points at it, or the layout shows a missing mod.
$target = Join-Path $appHome 'mods\c-sys'
New-Item -ItemType Directory -Force $target | Out-Null
foreach ($file in 'main.js', 'mod.json', 'jsconfig.json', 'sampler.ps1') {
    Copy-Item -Force (Join-Path $PSScriptRoot $file) (Join-Path $target $file)
}
Write-Host "已安裝 c-sys 到：$target"

$layout = Use-OwnLayout
$layoutPath = Join-Path $appHome "layouts\$layout.json"
$text = [IO.File]::ReadAllText($layoutPath, $utf8)
# The status bar block becomes a row: the bar as it was, then c-sys at a fixed width.
# herdr writes content and size in either order.
$content = '"content"\s*:\s*\{\s*"mod"\s*:\s*"workspace-status"\s*\}'
$size = '"size"\s*:\s*\{\s*"px"\s*:\s*(?<px>\d+)\s*\}'
$block = '\{\s*"id"\s*:\s*"status"\s*,\s*"type"\s*:\s*"block"\s*,\s*(?:' + "$content\s*,\s*$size|$size\s*,\s*$content" + ')\s*\}'
$row = '{ "id": "status-row", "type": "row", "children": [' +
    ' { "id": "status", "type": "block", "content": { "mod": "workspace-status" } },' +
    " { `"id`": `"c-sys`", `"type`": `"block`", `"content`": { `"mod`": `"c-sys`" }, `"size`": { `"px`": $width } } ]," +
    ' "size": { "px": ${px} }, "resizable": false }'
if ($text -match '"mod"\s*:\s*"c-sys"') {
    Write-Host "版面 $layout 已經有 c-sys。"
} elseif ($text -match $block) {
    $new = ([regex]$block).Replace($text, $row, 1)
    [IO.File]::WriteAllText($layoutPath, $new, $utf8)
    Write-Host "版面 $layout 的狀態列右邊已加上 c-sys。"
} else {
    Write-Host "版面 $layout 裡找不到狀態列（id 是 status 的 workspace-status 區塊），我沒有改。請照 README 的手動安裝把 c-sys 區塊加進版面。" -ForegroundColor Yellow
}

Write-Host ''
Write-Host '完成。' -ForegroundColor Green
Write-Host '最下面那一列的右邊會顯示 CPU 和 RAM，幾秒內出現。'
