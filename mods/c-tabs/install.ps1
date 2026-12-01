# 把 c-tabs 和 c-spaces 裝進 herdr，並讓目前的版面改用它們。
# 用法：powershell -ExecutionPolicy Bypass -File mods\c-tabs\install.ps1
$ErrorActionPreference = 'Stop'

$appHome = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $HOME '.config\herdr-app' }
$mods = Join-Path $PSScriptRoot '..'
$utf8 = New-Object Text.UTF8Encoding $false

Write-Host ''
Write-Host 'c-tabs + c-spaces：分頁的 X 改成收起' -ForegroundColor Cyan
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
foreach ($name in 'c-tabs', 'c-spaces', 'c-menu', 'c-git') {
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
$new = $text -replace '"mod"(\s*):(\s*)"tabs"', '"mod"$1:$2"c-tabs"' -replace '"mod"(\s*):(\s*)"spaces"', '"mod"$1:$2"c-spaces"'
if ($new -ne $text) {
    [IO.File]::WriteAllText($layoutPath, $new, $utf8)
    Write-Host "版面 $layout 已改用 c-tabs 和 c-spaces。"
} elseif ($text -match '"c-tabs"' -and $text -match '"c-spaces"') {
    Write-Host "版面 $layout 已經在用 c-tabs 和 c-spaces。"
} else {
    Write-Host "版面 $layout 裡找不到 tabs 或 spaces，我沒有改。請自己把 content.mod 改成 c-tabs、c-spaces。" -ForegroundColor Yellow
}

# The Git button opens a c-git block in the side panel, next to files and changes.
$text = [IO.File]::ReadAllText($layoutPath, $utf8)
if ($text -match '"mod"\s*:\s*"c-git"') {
    Write-Host "版面 $layout 已經有 Git 面板。"
} else {
    $block = ', { "id": "c-git", "type": "block", "content": { "mod": "c-git" } }'
    $new = [regex]::Replace($text, '("id"\s*:\s*"changes"[^{}]*\{[^{}]*\}\s*\})', { param($m) $m.Value + $block }, 1)
    if ($new -ne $text) {
        [IO.File]::WriteAllText($layoutPath, $new, $utf8)
        Write-Host "版面 $layout 已加上 Git 面板。"
    } else {
        Write-Host "版面 $layout 裡找不到 changes 面板，Git 按鈕不會出現。請自己在 panel-body 的 children 加一個 content.mod 是 c-git、id 是 c-git 的 block。" -ForegroundColor Yellow
    }
}

Write-Host ''
Write-Host '完成。' -ForegroundColor Green
Write-Host '按分頁的 X 會收起分頁，左邊那個 space 會出現藍點。點那個 space 就叫回來。'
Write-Host '真的要關掉分頁：在分頁上按右鍵選 Close，或按 Ctrl+Shift+W。'
