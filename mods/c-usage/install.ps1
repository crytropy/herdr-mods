# 把 c-usage（agent 用量面板）裝進 herdr：放進右邊的側邊面板，c-tabs 的分頁列會多一顆「用量」按鈕。
# 用法：powershell -ExecutionPolicy Bypass -File mods\c-usage\install.ps1
# -Bin 可以換 usagebar.exe 要放的位置。
param([string]$Bin = (Join-Path $HOME '.local\bin\usagebar.exe'))
$ErrorActionPreference = 'Stop'

$appHome = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $HOME '.config\herdr-app' }
$utf8 = New-Object Text.UTF8Encoding $false

# 面板的數字都來自 usagebar 這支程式（github.com/senna-lang/herdr-agent-usage 的 release）。
# 版本和檔案的 SHA-256 寫死在這裡，下載後不符就不裝。
$version = 'v0.5.33'
$hashes = @{
    amd64 = '9cfc605456c17ba83e9b8f85451dffdfdeab880c52d73b231ff5c1b506d06a5f'
    arm64 = '0aa777d1173868b221289981b0b9667db328dfd892b3415893c3de86f4d6c5a6'
}

Write-Host ''
Write-Host 'c-usage：agent 用量面板' -ForegroundColor Cyan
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

function Install-Usagebar {
    if (Test-Path $Bin) {
        $have = try { (& $Bin version | Out-String).Trim() } catch { '' }
        if ($have -eq "usagebar $version") { Write-Host "usagebar $version 已經在：$Bin"; return }
    }
    $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'amd64' }
    $url = "https://github.com/senna-lang/herdr-agent-usage/releases/download/$version/usagebar-windows-$arch.exe"
    $tmp = "$Bin.download"
    New-Item -ItemType Directory -Force (Split-Path $Bin) | Out-Null
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $tmp
    $hash = (Get-FileHash -Algorithm SHA256 $tmp).Hash.ToLower()
    if ($hash -ne $hashes[$arch]) {
        Remove-Item -Force $tmp
        throw "下載的 usagebar 和預期的 SHA-256 不符，沒有安裝。"
    }
    Move-Item -Force $tmp $Bin
    Write-Host "已下載 usagebar $version 到：$Bin"
}
Install-Usagebar

# Copy the mod before the layout points at it, or the layout shows a missing mod.
$target = Join-Path $appHome 'mods\c-usage'
New-Item -ItemType Directory -Force $target | Out-Null
foreach ($file in 'main.js', 'model.js', 'agy.js', 'layout-visibility.js', 'mod.json', 'jsconfig.json', 'usage.svg', 'LICENSE') {
    Copy-Item -Force (Join-Path $PSScriptRoot $file) (Join-Path $target $file)
}
Write-Host "已安裝 c-usage 到：$target"

# local.json 告訴面板和 c-tabs：usagebar 在哪、它的設定在哪。已經有就不動。
$localPath = Join-Path $target 'local.json'
if (-not (Test-Path $localPath)) {
    $local = "{`n  `"binary`": `"$($Bin -replace '\\', '/')`",`n  `"configDir`": `"$($target -replace '\\', '/')`"`n}`n"
    [IO.File]::WriteAllText($localPath, $local, $utf8)
}

# config.toml 是 usagebar 的設定。已經有就不動。
$configPath = Join-Path $target 'config.toml'
if (-not (Test-Path $configPath)) {
    $config = @'
# usagebar 的設定，給 c-usage 面板用。

[notify]
# 額度警告交給 c-tabs 跳通知。
delivery = "external"

[ui]
# 要看哪幾家的訂閱額度：claude、codex、opencode、grok、agy、kilo、devin。拿掉這行就是全部。
providers = ["claude", "agy"]
# 數字顯示用掉多少。要顯示剩多少，改成 "remaining"。
limit_percent = "used"
'@
    [IO.File]::WriteAllText($configPath, ($config -replace "`r`n", "`n") + "`n", $utf8)
    Write-Host "已寫好設定：$configPath"
}

$layout = Use-OwnLayout
$layoutPath = Join-Path $appHome "layouts\$layout.json"
$text = [IO.File]::ReadAllText($layoutPath, $utf8)
# An agent-usage block (the original panel) becomes this one.
$new = $text -replace '"mod"(\s*):(\s*)"agent-usage"', '"mod"$1:$2"c-usage"'
if ($new -notmatch '"mod"\s*:\s*"c-usage"') {
    # Next to the other side panels: after c-git, else after changes.
    $block = ', { "id": "usage", "type": "block", "content": { "mod": "c-usage" } }'
    foreach ($id in 'c-git', 'changes') {
        $after = [regex]('("id"\s*:\s*"' + $id + '"[^{}]*\{[^{}]*\}\s*\})')
        if ($after.IsMatch($new)) { $new = $after.Replace($new, ('$1' + $block), 1); break }
    }
}
if ($new -eq $text) {
    if ($text -match '"mod"\s*:\s*"c-usage"') {
        Write-Host "版面 $layout 已經有用量面板。"
    } else {
        Write-Host "版面 $layout 裡找不到側邊面板（c-git 或 changes），我沒有改。請自己在 panel-body 的 children 加一個 content.mod 是 c-usage 的 block。" -ForegroundColor Yellow
    }
} else {
    [IO.File]::WriteAllText($layoutPath, $new, $utf8)
    Write-Host "版面 $layout 已加上用量面板。"
}

Write-Host ''
Write-Host '完成。' -ForegroundColor Green
Write-Host '按分頁列的「用量」打開面板（要有 c-tabs 0.5.0 以上）。'
Write-Host 'Antigravity 的額度要另外接 agy 的狀態列，做法在 README 的 c-usage。'
