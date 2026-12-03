# c-sys sampler: one hidden PowerShell that writes this computer's CPU and memory use
# to <Dir>\stats.json, so the mod never starts a process per reading.
#   -Detach : start a copy of itself with no window, then return at once
# It ends by itself when <Dir>\heartbeat (which the mod rewrites) goes stale, or when this file changes.
# ASCII only: Windows PowerShell reads a file without a BOM as ANSI.
param(
    [Parameter(Mandatory = $true)][string]$Dir,
    [switch]$Detach
)
$ErrorActionPreference = 'Stop'

if ($Detach) {
    $argv = '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"", '-Dir', "`"$Dir`""
    Start-Process powershell -WindowStyle Hidden -ArgumentList $argv
    exit 0
}

# One sampler per folder, however many copies of the mod ask for one.
$created = $false
$mutex = New-Object Threading.Mutex($true, ('Local\c-sys-' + ($Dir -replace '[^A-Za-z0-9]', '_')), [ref]$created)
if (-not $created) { exit 0 }

$stats = Join-Path $Dir 'stats.json'
$beat = Join-Path $Dir 'heartbeat'
$errorFile = Join-Path $Dir 'sampler.error'
$utf8 = New-Object Text.UTF8Encoding $false
$inv = [Globalization.CultureInfo]::InvariantCulture
$staleSeconds = 30

try {
    # Processor Utility is what Task Manager shows; older Windows only has Processor Time.
    try {
        $cpu = New-Object Diagnostics.PerformanceCounter('Processor Information', '% Processor Utility', '_Total')
        $null = $cpu.NextValue()
    } catch {
        $cpu = New-Object Diagnostics.PerformanceCounter('Processor', '% Processor Time', '_Total')
        $null = $cpu.NextValue()
    }
    $free = New-Object Diagnostics.PerformanceCounter('Memory', 'Available Bytes')
    $total = [double](Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory
    if (Test-Path $errorFile) { Remove-Item -Force $errorFile }

    $self = (Get-Item $PSCommandPath).LastWriteTimeUtc
    $interval = 1000
    $nextCheck = [DateTime]::UtcNow
    while ($true) {
        $now = [DateTime]::UtcNow
        if ($now -ge $nextCheck) {
            $nextCheck = $now.AddSeconds(5)
            if (-not (Test-Path $beat)) { break }
            if (($now - (Get-Item $beat).LastWriteTimeUtc).TotalSeconds -gt $staleSeconds) { break }
            if ((Get-Item $PSCommandPath).LastWriteTimeUtc -ne $self) { break }
            # The heartbeat carries the interval the mod wants, in ms.
            $wanted = 0
            try {
                if ([int]::TryParse([IO.File]::ReadAllText($beat).Trim(), [ref]$wanted)) {
                    $interval = [Math]::Max(250, [Math]::Min(60000, $wanted))
                }
            } catch {}
        }
        Start-Sleep -Milliseconds $interval
        $load = [Math]::Max(0.0, [Math]::Min(100.0, [double]$cpu.NextValue()))
        $used = [Math]::Max(0.0, $total - [double]$free.NextValue())
        $line = '{{"t":{0},"cpu":{1},"used":{2},"total":{3}}}' -f `
            [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(), $load.ToString('0.0', $inv), $used.ToString('0', $inv), $total.ToString('0', $inv)
        # The mod may be reading the file right now; the next reading replaces a missed one.
        try { [IO.File]::WriteAllText($stats, $line, $utf8) } catch {}
    }
} catch {
    try { [IO.File]::WriteAllText($errorFile, [string]$_, $utf8) } catch {}
    exit 1
} finally {
    $mutex.ReleaseMutex()
}
