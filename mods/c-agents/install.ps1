# 把 c-agents 和 c-pane 裝進 herdr，並讓目前的版面改用它們。
# 用法：powershell -ExecutionPolicy Bypass -File mods\c-agents\install.ps1
$ErrorActionPreference = 'Stop'

$appHome = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $HOME '.config\herdr-app' }
$mods = Join-Path $PSScriptRoot '..'
$utf8 = New-Object Text.UTF8Encoding $false

Write-Host ''
Write-Host 'c-agents + c-pane：標出 agent 在哪台機器' -ForegroundColor Cyan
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

# Copy the mods before the layout points at them, or the layout shows a missing mod.
foreach ($name in 'c-agents', 'c-pane') {
    $target = Join-Path $appHome "mods\$name"
    New-Item -ItemType Directory -Force $target | Out-Null
    foreach ($file in Get-ChildItem (Join-Path $mods $name) -File | Where-Object { $_.Name -ne 'install.ps1' }) {
        Copy-Item -Force $file.FullName (Join-Path $target $file.Name)
    }
    Write-Host "已安裝 $name 到：$target"
}

$layout = Use-OwnLayout
$layoutPath = Join-Path $appHome "layouts\$layout.json"
$text = [IO.File]::ReadAllText($layoutPath, $utf8)
$new = $text -replace '"mod"(\s*):(\s*)"agents"', '"mod"$1:$2"c-agents"' -replace '"mod"(\s*):(\s*)"pane"', '"mod"$1:$2"c-pane"'
if ($new -ne $text) {
    [IO.File]::WriteAllText($layoutPath, $new, $utf8)
    Write-Host "版面 $layout 已改用 c-agents 和 c-pane。"
} elseif ($text -match '"c-agents"' -and $text -match '"c-pane"') {
    Write-Host "版面 $layout 已經在用 c-agents 和 c-pane。"
} else {
    Write-Host "版面 $layout 裡找不到 agents 或 pane，我沒有改。請自己把 content.mod 改成 c-agents、c-pane。" -ForegroundColor Yellow
}

Write-Host ''
Write-Host '完成。' -ForegroundColor Green
Write-Host '加過別台機器的話，agent 前面和窗格標題會出現機器的牌子。只有一台電腦時，畫面跟原本一樣，只有 agent 名稱會上色。'
