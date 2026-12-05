# 把 c-clip 裝進 herdr，並把終端機的 Ctrl+V 交給 c-clip。
# 用法：powershell -ExecutionPolicy Bypass -File mods\c-clip\install.ps1
$ErrorActionPreference = 'Stop'

$appHome = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $HOME '.config\herdr-app' }
$target = Join-Path $appHome 'mods\c-clip'
$keysPath = Join-Path $appHome 'keys.json'
$binding = '"ctrl-v": "mod.open:c-clip"'

Write-Host ''
Write-Host 'c-clip：貼上外部截圖' -ForegroundColor Cyan
Write-Host "安裝到：$target"
Write-Host ''

New-Item -ItemType Directory -Force $target | Out-Null
foreach ($file in 'main.js', 'mod.json', 'jsconfig.json') {
    Copy-Item -Force (Join-Path $PSScriptRoot $file) (Join-Path $target $file)
}

$utf8 = New-Object Text.UTF8Encoding $false
if (-not (Test-Path $keysPath)) {
    Write-Host "找不到 $keysPath。請在 keys.json 的 terminal 加上：$binding" -ForegroundColor Yellow
} else {
    $text = [IO.File]::ReadAllText($keysPath, $utf8)
    $before = $text
    # Older versions bound Ctrl+Alt+V instead.
    $text = $text -replace '\r?\n\s*"ctrl-alt-v"\s*:\s*"mod\.open:c-clip"\s*,', ''
    $section = [regex]::Match($text, '"terminal"\s*:\s*\{[^}]*\}')
    if (-not $section.Success) {
        Write-Host "keys.json 沒有 terminal 區段。請自己加上：$binding" -ForegroundColor Yellow
    } elseif ($section.Value -match '"ctrl-v"\s*:\s*"mod\.open:c-clip"') {
        Write-Host 'Ctrl+V 已經設定好了。'
    } elseif ($section.Value -match '"ctrl-v"\s*:\s*"terminal\.paste_image"') {
        $new = $section.Value -replace '"ctrl-v"\s*:\s*"terminal\.paste_image"', $binding
        $text = $text.Remove($section.Index, $section.Length).Insert($section.Index, $new)
        Write-Host '已把終端機的 Ctrl+V 從 terminal.paste_image 改成 c-clip。'
    } elseif ($section.Value -match '"ctrl-v"\s*:') {
        Write-Host '終端機的 Ctrl+V 已經有別的用途，我沒有改。要用的話，請自己改 keys.json。' -ForegroundColor Yellow
    } else {
        $new = ([regex]'"terminal"\s*:\s*\{').Replace($section.Value, "`$0`r`n    $binding,", 1)
        $text = $text.Remove($section.Index, $section.Length).Insert($section.Index, $new)
        Write-Host '已把 Ctrl+V 加進 keys.json 的 terminal。'
    }
    if ($text -ne $before) { [IO.File]::WriteAllText($keysPath, $text, $utf8) }
}

Write-Host ''
Write-Host '完成。' -ForegroundColor Green
Write-Host '截圖並複製後，在 herdr 的 Claude Code 按 Ctrl+V。剪貼簿是文字的話，照常貼上文字。'
