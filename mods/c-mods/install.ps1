# 把 c-mods（Mod 管理）裝進 herdr，並在左下角 Settings 上面加一排 Mods。
# 用法：powershell -ExecutionPolicy Bypass -File mods\c-mods\install.ps1
$ErrorActionPreference = 'Stop'

$appHome = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $HOME '.config\herdr-app' }
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$utf8 = New-Object Text.UTF8Encoding $false

Write-Host ''
Write-Host 'c-mods：Mod 管理' -ForegroundColor Cyan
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
$target = Join-Path $appHome 'mods\c-mods'
New-Item -ItemType Directory -Force $target | Out-Null
foreach ($file in Get-ChildItem $PSScriptRoot -File | Where-Object { $_.Name -ne 'install.ps1' }) {
    Copy-Item -Force $file.FullName (Join-Path $target $file.Name)
}
# This repo: the window shows its GitHub page.
$config = @{ repo = $repo } | ConvertTo-Json
[IO.File]::WriteAllText((Join-Path $target 'config.json'), $config, $utf8)
Write-Host "已安裝 c-mods 到：$target"
Write-Host "更新來源（repo）：$repo"

$layout = Use-OwnLayout
$layoutPath = Join-Path $appHome "layouts\$layout.json"
$text = [IO.File]::ReadAllText($layoutPath, $utf8)
# The sidebar footer: workspace-chrome with props.footer becomes c-mods, one row taller.
$new = $text -replace '"mod"(\s*):(\s*)"workspace-chrome"(\s*,\s*"props"\s*:\s*\{\s*"footer"\s*:\s*true)', '"mod"$1:$2"c-mods"$3'
$new = [regex]::Replace($new, '("id"\s*:\s*"sidebar-footer"[^\]]*?"px"\s*:\s*)(\d+)', { param($m) $m.Groups[1].Value + [Math]::Max([int]$m.Groups[2].Value, 97) }, 1)
if ($new -ne $text) {
    [IO.File]::WriteAllText($layoutPath, $new, $utf8)
    Write-Host "版面 $layout 左下角已加上 Mods。"
} elseif ($text -match '"mod"\s*:\s*"c-mods"') {
    Write-Host "版面 $layout 已經有 Mods。"
} else {
    Write-Host "版面 $layout 裡找不到左下角的 Settings（sidebar-footer），我沒有改。命令面板打「Mod 管理」一樣能開。" -ForegroundColor Yellow
}

Write-Host ''
Write-Host '完成。' -ForegroundColor Green
Write-Host '左下角 Settings 上面的 Mods，或命令面板打「Mod 管理」，就會打開。'
