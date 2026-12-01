# c-mods helper. Prints JSON for the mod manager window.
#   -Action list   : the mods you added (not Herdr's), running or stopped
#   -Action stop   : move <AppHome>\mods\<Name> to <AppHome>\mods-disabled\<Name>
#   -Action start  : move it back
#   -Action delete : remove it, from either place
param(
    [string]$Action = 'list',
    [string]$AppHome,
    [string]$Name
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
