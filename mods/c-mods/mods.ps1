# c-mods helper. Prints JSON for the mod manager window.
#   -Action list   : the mods you added (not Herdr's), running or stopped
#   -Action stop   : move <AppHome>\mods\<Name> to <AppHome>\mods-disabled\<Name>
#   -Action start  : move it back
#   -Action delete : remove it, from either place
#   -Action check  : fetch -Repo, list your mods whose files differ from the repo's default branch
#   -Action update : copy that branch's mods\<Name> over yours; install.ps1 stays out, config.json stays
param(
    [string]$Action = 'list',
    [string]$AppHome,
    [string]$Name,
    [string]$Repo
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false

$on = Join-Path $AppHome 'mods'
$off = Join-Path $AppHome 'mods-disabled'

function Read-Json($path) {
    try { return Get-Content -Raw -Encoding UTF8 $path | ConvertFrom-Json } catch { return $null }
}

# Herdr's own mods are in installed.json; Herdr puts them back on every start anyway.
$shipped = Read-Json (Join-Path $AppHome 'installed.json')
function Test-Shipped($n) { $null -ne $shipped -and $null -ne $shipped.PSObject.Properties[$n] }

# Where your copy of a mod is, running or stopped.
function Get-ModDir($n) {
    foreach ($p in (Join-Path $on $n), (Join-Path $off $n)) { if (Test-Path $p) { return $p } }
    return $null
}

# origin's default branch, e.g. origin/main.
function Get-Upstream {
    $ref = git -C $Repo symbolic-ref -q --short refs/remotes/origin/HEAD
    if ($LASTEXITCODE -ne 0 -or -not $ref) { $ref = 'origin/main' }
    return $ref
}

# The git blob id of a file, after the CRLF to LF git does on add, so a checked-out copy matches.
$sha1 = [Security.Cryptography.SHA1]::Create()
function Get-BlobId($path) {
    $bytes = [IO.File]::ReadAllBytes($path)
    if ([Array]::IndexOf($bytes, [byte]0) -lt 0) {
        $list = New-Object Collections.Generic.List[byte] $bytes.Length
        for ($i = 0; $i -lt $bytes.Length; $i++) {
            if ($bytes[$i] -eq 13 -and $i + 1 -lt $bytes.Length -and $bytes[$i + 1] -eq 10) { continue }
            $list.Add($bytes[$i])
        }
        $bytes = $list.ToArray()
    }
    $head = [Text.Encoding]::ASCII.GetBytes("blob $($bytes.Length)`0")
    return -join ($sha1.ComputeHash([byte[]]($head + $bytes)) | ForEach-Object { $_.ToString('x2') })
}

if ($Action -eq 'check') {
    if (-not $Repo -or -not (Test-Path $Repo)) { throw "no repo: $Repo" }
    # Offline: compare against what was fetched last time.
    git -C $Repo fetch -q origin 2>$null
    $ref = Get-Upstream
    $files = @{}
    foreach ($line in (git -C $Repo ls-tree -r $ref -- mods)) {
        if ($line -notmatch '^\S+ blob (\w+)	"?mods/([^/]+)/(.+?)"?$') { continue }
        if ($Matches[3] -eq 'install.ps1') { continue }
        if (-not $files[$Matches[2]]) { $files[$Matches[2]] = @() }
        $files[$Matches[2]] += , @($Matches[3], $Matches[1])
    }
    $out = foreach ($n in $files.Keys) {
        if (Test-Shipped $n) { continue }
        $dir = Get-ModDir $n
        if (-not $dir) { continue }
        foreach ($f in $files[$n]) {
            $mine = Join-Path $dir $f[0]
            if (-not (Test-Path $mine) -or (Get-BlobId $mine) -ne $f[1]) { $n; break }
        }
    }
    ConvertTo-Json -Compress -InputObject @($out | Sort-Object)
    return
}

if ($Action -eq 'update') {
    if (-not $Name -or $Name -match '[\/:]|^\.' -or (Test-Shipped $Name)) { throw "can't update this mod: $Name" }
    if (-not $Repo -or -not (Test-Path $Repo)) { throw "no repo: $Repo" }
    $dir = Get-ModDir $Name
    if (-not $dir) { throw "$Name is not installed" }
    $ref = Get-Upstream
    $tmp = Join-Path ([IO.Path]::GetTempPath()) "c-mods-$([guid]::NewGuid().ToString('n'))"
    New-Item -ItemType Directory -Force $tmp | Out-Null
    try {
        # archive writes the files the way checkout would (CRLF here), and leaves the repo's working tree alone.
        git -C $Repo archive --format=zip -o (Join-Path $tmp 'mod.zip') $ref -- "mods/$Name"
        if ($LASTEXITCODE -ne 0) { throw "$Name is not in $ref" }
        Expand-Archive (Join-Path $tmp 'mod.zip') (Join-Path $tmp 'x')
        $src = Join-Path $tmp "x\mods\$Name"
        foreach ($f in Get-ChildItem -Recurse -File $src) {
            $rel = $f.FullName.Substring($src.Length + 1)
            if ($rel -eq 'install.ps1') { continue }
            $to = Join-Path $dir $rel
            New-Item -ItemType Directory -Force (Split-Path $to) | Out-Null
            Copy-Item -Force $f.FullName $to
        }
    } finally {
        Remove-Item -Recurse -Force $tmp
    }
    '{"ok":true}'
    return
}

if ($Action -ne 'list') {
    if (-not $Name -or $Name -match '[\\/:]|^\.' -or $Name -eq 'c-mods' -or (Test-Shipped $Name)) { throw "can't change this mod: $Name" }
    $running = Join-Path $on $Name
    $stopped = Join-Path $off $Name
    switch ($Action) {
        'stop' {
            if (Test-Path $stopped) { throw "$Name is already in mods-disabled" }
            New-Item -ItemType Directory -Force $off | Out-Null
            Move-Item $running $stopped
        }
        'start' {
            if (Test-Path $running) { throw "$Name is already in mods" }
            Move-Item $stopped $running
        }
        'delete' {
            foreach ($p in $running, $stopped) { if (Test-Path $p) { Remove-Item -Recurse -Force $p } }
        }
        default { throw "unknown action: $Action" }
    }
    '{"ok":true}'
    return
}

$out = foreach ($dir in @(@{ path = $on; running = $true }, @{ path = $off; running = $false })) {
    if (-not (Test-Path $dir.path)) { continue }
    foreach ($d in Get-ChildItem -Directory $dir.path) {
        if (Test-Shipped $d.Name) { continue }
        $meta = Read-Json (Join-Path $d.FullName 'mod.json')
        [pscustomobject]@{
            name    = $d.Name
            title   = if ($meta -and $meta.title) { [string]$meta.title } else { $null }
            running = $dir.running
            path    = $d.FullName
        }
    }
}
ConvertTo-Json -Compress -InputObject @($out | Sort-Object name)
