# c-mods helper. Prints JSON for the mod manager window.
#   -Action list   : every mod in <AppHome>\mods and <Repo>\mods, compared
#   -Action update : copy <Repo>\mods\<Name> into <AppHome>\mods\<Name> (not install.ps1)
param(
    [string]$Action = 'list',
    [string]$AppHome,
    [string]$Repo,
    [string]$Layout,
    [string]$Name
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false

$installedDir = Join-Path $AppHome 'mods'
$repoDir = if ($Repo) { Join-Path $Repo 'mods' } else { $null }
# jsconfig.json is herdr's own once installed; install.ps1 only runs from the repo.
$skip = @('install.ps1', 'jsconfig.json')
$text = @('.js', '.json', '.svg', '.md', '.ps1', '.txt', '')

# Same content, ignoring CRLF vs LF (git on Windows checks text out as CRLF).
function Test-Same($a, $b) {
    if ($text -contains [IO.Path]::GetExtension($a).ToLower()) {
        return ([IO.File]::ReadAllText($a) -replace "`r", '') -eq ([IO.File]::ReadAllText($b) -replace "`r", '')
    }
    return (Get-FileHash $a).Hash -eq (Get-FileHash $b).Hash
}

function Read-Json($path) {
    try { return Get-Content -Raw -Encoding UTF8 $path | ConvertFrom-Json } catch { return $null }
}

# Files a mod ships from the repo, relative to its folder.
function Get-RepoFiles($dir) {
    Get-ChildItem -Recurse -File $dir | Where-Object { $skip -notcontains $_.Name } |
        ForEach-Object { $_.FullName.Substring($dir.Length + 1) }
}

# "same", "changed" or "missing" (not installed yet).
function Compare-Mod($name) {
    $src = Join-Path $repoDir $name
    $dst = Join-Path $installedDir $name
    if (-not (Test-Path $dst)) { return 'missing' }
    foreach ($rel in Get-RepoFiles $src) {
        $to = Join-Path $dst $rel
        if (-not (Test-Path $to)) { return 'changed' }
        if (-not (Test-Same (Join-Path $src $rel) $to)) { return 'changed' }
    }
    return 'same'
}

if ($Action -eq 'update') {
    $src = Join-Path $repoDir $Name
    if (-not $Name -or -not (Test-Path $src)) { throw "no such mod in repo: $Name" }
    $dst = Join-Path $installedDir $Name
    foreach ($rel in Get-RepoFiles $src) {
        $to = Join-Path $dst $rel
        New-Item -ItemType Directory -Force (Split-Path $to) | Out-Null
        Copy-Item -Force (Join-Path $src $rel) $to
    }
    '{"ok":true}'
    return
}

$shipped = Read-Json (Join-Path $AppHome 'installed.json')
$layoutText = ''
if ($Layout) {
    $lp = Join-Path $AppHome "layouts\$Layout.json"
    if (Test-Path $lp) { $layoutText = [IO.File]::ReadAllText($lp) }
}

$names = @()
if (Test-Path $installedDir) { $names += Get-ChildItem -Directory $installedDir | ForEach-Object Name }
if ($repoDir -and (Test-Path $repoDir)) { $names += Get-ChildItem -Directory $repoDir | ForEach-Object Name }
$names = $names | Sort-Object -Unique

$out = foreach ($n in $names) {
    $inst = Join-Path $installedDir $n
    $src = if ($repoDir) { Join-Path $repoDir $n } else { $null }
    $inRepo = $src -and (Test-Path $src)
    $meta = if (Test-Path (Join-Path $inst 'mod.json')) { Read-Json (Join-Path $inst 'mod.json') } elseif ($inRepo) { Read-Json (Join-Path $src 'mod.json') } else { $null }
    [pscustomobject]@{
        name      = $n
        title     = if ($meta -and $meta.title) { [string]$meta.title } else { $null }
        installed = Test-Path $inst
        shipped   = $null -ne $shipped -and $null -ne $shipped.PSObject.Properties[$n]
        inLayout  = $layoutText -match ('"mod"\s*:\s*"' + [regex]::Escape($n) + '"')
        repo      = if ($inRepo) { Compare-Mod $n } else { $null }
        installer = [bool]($inRepo -and (Test-Path (Join-Path $src 'install.ps1')))
    }
}
ConvertTo-Json -Compress -InputObject @($out)
