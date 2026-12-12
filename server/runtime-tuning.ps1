# =============================================================================
# VICCS Accio RP — Motor de Tuning de Runtime, Memória V8 & Banco (VPS)
# Detecta CPU/RAM reais (ex: 3 vCPUs @ 4.7GHz, 4424 MB RAM) e aplica teto
# seguro para NODE_OPTIONS, UV_THREADPOOL_SIZE, prioridade e MariaDB InnoDB.
# =============================================================================

function Get-VpsHardwareSpecs {
    param(
        [int]$OverrideTotalRamMb = 0,
        [int]$OverrideCpuCount = 0
    )

    $totalRamMb = $OverrideTotalRamMb
    $freeRamMb = 0
    $cpuCount = $OverrideCpuCount
    $cpuName = 'CPU Desconhecida'

    if ($totalRamMb -le 0) {
        try {
            $cs = Get-CimInstance -ClassName Win32_ComputerSystem -ErrorAction Stop
            if ($cs -and $cs.TotalPhysicalMemory) {
                $totalRamMb = [int][Math]::Round([double]$cs.TotalPhysicalMemory / 1MB)
            }
        } catch {}
    }
    if ($totalRamMb -le 0) {
        try {
            $os = Get-CimInstance -ClassName Win32_OperatingSystem -ErrorAction Stop
            if ($os -and $os.TotalVisibleMemorySize) {
                $totalRamMb = [int][Math]::Round([double]$os.TotalVisibleMemorySize / 1024.0)
            }
            if ($os -and $os.FreePhysicalMemory) {
                $freeRamMb = [int][Math]::Round([double]$os.FreePhysicalMemory / 1024.0)
            }
        } catch {}
    } else {
        $freeRamMb = [int][Math]::Round($totalRamMb * 0.65)
    }

    if ($freeRamMb -le 0) {
        try {
            $os2 = Get-CimInstance -ClassName Win32_OperatingSystem -ErrorAction Stop
            if ($os2 -and $os2.FreePhysicalMemory) {
                $freeRamMb = [int][Math]::Round([double]$os2.FreePhysicalMemory / 1024.0)
            }
        } catch {}
    }

    if ($cpuCount -le 0) {
        $cpuCount = [Math]::Max(1, [Environment]::ProcessorCount)
    }

    try {
        $procInfo = Get-CimInstance -ClassName Win32_Processor -ErrorAction Stop | Select-Object -First 1
        if ($procInfo -and $procInfo.Name) {
            $cpuName = ($procInfo.Name -replace '\s+', ' ').Trim()
        }
    } catch {}

    if ($totalRamMb -le 0) { $totalRamMb = 4096 }

    return [PSCustomObject]@{
        TotalRamMb  = [int]$totalRamMb
        FreeRamMb   = [int]$freeRamMb
        LogicalCpus = [int]$cpuCount
        CpuName     = $cpuName
    }
}

function Get-RecommendedRuntimeProfile {
    param(
        [Parameter(Mandatory = $true)]
        $HardwareSpecs
    )

    $ramMb = [Math]::Max(2048, [int]$HardwareSpecs.TotalRamMb)
    $cpus = [Math]::Max(1, [int]$HardwareSpecs.LogicalCpus)

    # Reserva headroom realista para Windows Server + MariaDB sem gerar pagefile/swap:
    # Em VPS de ~4424 MB (4.32 GB), libera 2524 MB para V8 (~57%) deixando 1900 MB para SO + MariaDB.
    if ($ramMb -le 4800) {
        $maxOldSpaceMb = [Math]::Max(1536, [Math]::Min(2560, $ramMb - 1900))
    } elseif ($ramMb -le 8600) {
        $maxOldSpaceMb = [Math]::Floor($ramMb * 0.62)
    } else {
        $maxOldSpaceMb = [Math]::Min(12288, [Math]::Floor($ramMb * 0.68))
    }

    $maxSemiSpaceMb = if ($ramMb -le 6144) { 16 } elseif ($ramMb -le 12288) { 32 } else { 64 }
    $uvThreadpoolSize = [Math]::Min(16, [Math]::Max(4, $cpus * 2))

    # Cache InnoDB proporcional à VPS (~384 MB para 4424 MB RAM)
    $mysqlBufferPoolMb = if ($ramMb -le 4800) {
        384
    } elseif ($ramMb -le 8600) {
        768
    } else {
        [Math]::Min(4096, [int][Math]::Floor($ramMb * 0.16))
    }

    $mysqlMaxConnections = if ($ramMb -le 4800) { 64 } else { 128 }

    $v8Flags = "--max-old-space-size=$maxOldSpaceMb --max-semi-space-size=$maxSemiSpaceMb"

    return [PSCustomObject]@{
        MaxOldSpaceMb       = [int]$maxOldSpaceMb
        MaxSemiSpaceMb      = [int]$maxSemiSpaceMb
        UvThreadpoolSize    = [int]$uvThreadpoolSize
        MysqlBufferPoolMb   = [int]$mysqlBufferPoolMb
        MysqlMaxConnections = [int]$mysqlMaxConnections
        ProcessPriority     = 'High'
        MysqlPriority       = 'AboveNormal'
        V8Flags             = $v8Flags
    }
}

function Apply-VpsEnvironmentTuning {
    param(
        [Parameter(Mandatory = $true)]
        $Profile
    )

    $existing = if ($env:NODE_OPTIONS) { $env:NODE_OPTIONS } else { '' }
    $cleaned = ($existing -replace '--max-old-space-size=\d+', '' -replace '--max-semi-space-size=\d+', '' -replace '\s+', ' ').Trim()
    $env:NODE_OPTIONS = if ($cleaned) { "$cleaned $($Profile.V8Flags)" } else { $Profile.V8Flags }
    $env:UV_THREADPOOL_SIZE = "$($Profile.UvThreadpoolSize)"

    # Garante plano de energia Alto Desempenho na VPS (ignora silenciosamente se bloqueado por GPO)
    try {
        & powercfg.exe /setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c 2>$null | Out-Null
    } catch {}
}

function Set-RunningProcessPriority {
    param(
        [System.Diagnostics.Process]$ServerProcess = $null,
        [string]$ServerPriority = 'High',
        [string]$MysqlPriority = 'AboveNormal'
    )

    if ($ServerProcess -and -not $ServerProcess.HasExited) {
        try { $ServerProcess.PriorityClass = $ServerPriority } catch {}
    }
    try {
        foreach ($dbProc in (Get-Process -Name 'mysqld' -ErrorAction SilentlyContinue)) {
            if (-not $dbProc.HasExited) {
                try { $dbProc.PriorityClass = $MysqlPriority } catch {}
            }
        }
    } catch {}
}

function Invoke-LogRotationIfLarge {
    param(
        [string]$LogPath,
        [int]$MaxSizeMb = 25
    )

    if (-not $LogPath -or -not (Test-Path $LogPath)) { return $false }
    try {
        $item = Get-Item $LogPath -ErrorAction Stop
        $limitBytes = [int64]$MaxSizeMb * 1MB
        if ($item.Length -gt $limitBytes) {
            $prevPath = "$LogPath.prev"
            if (Test-Path $prevPath) {
                Remove-Item -Path $prevPath -Force -ErrorAction SilentlyContinue
            }
            Move-Item -Path $LogPath -Destination $prevPath -Force
            return $true
        }
    } catch {}
    return $false
}

function Optimize-XamppMyIni {
    param(
        [Parameter(Mandatory = $true)]
        [string]$MyIniPath,
        [Parameter(Mandatory = $true)]
        $Profile
    )

    if (-not (Test-Path $MyIniPath)) {
        return [PSCustomObject]@{ Ok = $false; Changed = $false; Message = "my.ini nao encontrado em $MyIniPath" }
    }

    $raw = Get-Content -Path $MyIniPath -Raw -Encoding UTF8
    $markerStart = '# === VICCS-VPS-TUNING-START ==='
    $markerEnd = '# === VICCS-VPS-TUNING-END ==='

    $block = @"
$markerStart
innodb_buffer_pool_size = $($Profile.MysqlBufferPoolMb)M
innodb_log_file_size = 64M
innodb_flush_log_at_trx_commit = 2
table_open_cache = 400
thread_cache_size = 16
tmp_table_size = 32M
max_heap_table_size = 32M
max_connections = $($Profile.MysqlMaxConnections)
skip-name-resolve = 1
$markerEnd
"@

    $pattern = [regex]::Escape($markerStart) + '[\s\S]*?' + [regex]::Escape($markerEnd)
    if ([regex]::IsMatch($raw, $pattern)) {
        $newRaw = [regex]::Replace($raw, $pattern, $block)
    } elseif ($raw -match '(?m)^\[mysqld\]\s*$') {
        $newRaw = [regex]::Replace($raw, '(?m)^\[mysqld\]\s*$', "[mysqld]`r`n$block", 1)
    } else {
        $newRaw = "$raw`r`n[mysqld]`r`n$block`r`n"
    }

    if ($newRaw -eq $raw) {
        return [PSCustomObject]@{ Ok = $true; Changed = $false; Message = 'my.ini ja esta calibrado para o perfil atual da VPS.' }
    }

    $bakPath = "$MyIniPath.viccs.bak"
    if (-not (Test-Path $bakPath)) {
        Copy-Item -Path $MyIniPath -Destination $bakPath -Force
    }

    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($MyIniPath, $newRaw, $utf8NoBom)
    return [PSCustomObject]@{
        Ok      = $true
        Changed = $true
        Message = "my.ini otimizado (InnoDB Pool=$($Profile.MysqlBufferPoolMb)MB, MaxConn=$($Profile.MysqlMaxConnections)). Backup em $(Split-Path $bakPath -Leaf)."
    }
}

