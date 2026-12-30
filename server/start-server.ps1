# =============================================================================
# VICCS Accio RP — Launcher Otimizado do Servidor ArcaneMP (Local & VPS)
# Auto-calibra V8 Heap (NODE_OPTIONS), UV_THREADPOOL_SIZE, rotacao de log,
# prioridade High e reinicio automatico opcional para maxima estabilidade.
# =============================================================================

param(
    [switch]$CheckOnly,
    [switch]$AutoRestart,
    [switch]$NoHighPriority,
    [switch]$AutoTuneMysql,
    [int]$RestartDelaySeconds = 4
)

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$tuningScript = Join-Path $PSScriptRoot 'runtime-tuning.ps1'
if (-not (Test-Path $tuningScript)) {
    throw "Modulo runtime-tuning.ps1 nao encontrado em $PSScriptRoot"
}
. $tuningScript

$hwSpecs = Get-VpsHardwareSpecs
$runtimeProfile = Get-RecommendedRuntimeProfile -HardwareSpecs $hwSpecs
Apply-VpsEnvironmentTuning -Profile $runtimeProfile

if ($AutoTuneMysql) {
    $myIni = 'C:\xampp\mysql\bin\my.ini'
    if (Test-Path $myIni) {
        $tuneRes = Optimize-XamppMyIni -MyIniPath $myIni -Profile $runtimeProfile
        Write-Host "[TUNING] $($tuneRes.Message)" -ForegroundColor DarkCyan
    }
}

if ($CheckOnly) {
    $exeExists = (Test-Path (Join-Path $PSScriptRoot 'ArcaneMPServer.exe')) -or (Test-Path (Join-Path $PSScriptRoot 'HogwartsMPServer.exe'))
    Write-Output "START_SERVER_OK exe=$exeExists ram_mb=$($hwSpecs.TotalRamMb) cpus=$($hwSpecs.LogicalCpus) v8_old_mb=$($runtimeProfile.MaxOldSpaceMb) uv_pool=$($runtimeProfile.UvThreadpoolSize)"
    exit 0
}

$serverExe = $null
foreach ($candidate in @('ArcaneMPServer.exe', 'HogwartsMPServer.exe')) {
    $fullPath = Join-Path $PSScriptRoot $candidate
    if (Test-Path $fullPath) {
        $serverExe = $fullPath
        break
    }
}

if (-not $serverExe) {
    Write-Host ''
    Write-Host '[ERRO] Executavel do servidor ArcaneMP nao encontrado em server/.' -ForegroundColor Red
    Write-Host 'Passos para concluir a instalacao:' -ForegroundColor Yellow
    Write-Host '  1. Baixe o ZIP oficial mais recente no canal #releases do Discord do ArcaneMP (https://discord.gg/C2rNGufVcF).'
    Write-Host '  2. Extraia todo o conteudo da pasta server/ do ZIP para dentro de:'
    Write-Host "     $PSScriptRoot"
    Write-Host '  3. Extraia a pasta client/ do MESMO ZIP para uma pasta separada para abrir o jogo e conectar em 127.0.0.1.'
    Write-Host ''
    exit 1
}

New-Item -ItemType Directory -Force -Path (Join-Path $PSScriptRoot 'logs') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PSScriptRoot 'resources') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PSScriptRoot 'data') | Out-Null

$logFile = Join-Path $PSScriptRoot 'logs\hogwarts-mp.log'
if (Invoke-LogRotationIfLarge -LogPath $logFile -MaxSizeMb 25) {
    Write-Host '[TUNING] Log anterior acima de 25MB movido para logs\hogwarts-mp.prev.log' -ForegroundColor DarkGray
}

$serverJsonPath = Join-Path $PSScriptRoot 'server.json'
if (Test-Path $serverJsonPath) {
    try {
        $sCfg = Get-Content $serverJsonPath -Raw | ConvertFrom-Json
        $srvPort = if ($sCfg.port) { [int]$sCfg.port } else { 27016 }
        $conflicts = Get-NetTCPConnection -LocalPort $srvPort -State Listen -ErrorAction SilentlyContinue
        if ($conflicts) {
            $owner = Get-Process -Id $conflicts[0].OwningProcess -ErrorAction SilentlyContinue
            $ownerName = if ($owner) { "$($owner.ProcessName) (PID $($owner.Id))" } else { "PID $($conflicts[0].OwningProcess)" }
            Write-Host "[ERRO] A porta TCP $srvPort ja esta ocupada por $ownerName." -ForegroundColor Red
            Write-Host 'Altere "port" em server.json (ex: 27016 ou 27020) para o download de arquivos funcionar.' -ForegroundColor Yellow
            exit 1
        }
    } catch {}
}

$hasFoundations = Test-Path (Join-Path $PSScriptRoot 'resources\hmp-mysql\package.json')
if ($hasFoundations) {
    $mysqlCfgPath = Join-Path $PSScriptRoot 'data\hmp-mysql.json'
    if (Test-Path $mysqlCfgPath) {
        $mysqlCfg = Get-Content $mysqlCfgPath -Raw | ConvertFrom-Json
        if ($mysqlCfg.enabled -and $mysqlCfg.password -eq 'CHANGE_ME' -and -not $env:HMP_MYSQL_URL -and -not $env:HMP_MYSQL_PASSWORD) {
            Write-Host '[AVISO] data\hmp-mysql.json ainda esta com "password": "CHANGE_ME".' -ForegroundColor Yellow
            Write-Host 'Configure a senha do banco MySQL 8.x / MariaDB 10.6+ antes de iniciar com o HMP Foundations.' -ForegroundColor Yellow
            exit 1
        }

        if ($mysqlCfg.enabled) {
            $dbHost = if ($env:HMP_MYSQL_HOST) { $env:HMP_MYSQL_HOST } else { $mysqlCfg.host }
            $dbPort = if ($env:HMP_MYSQL_PORT) { [int]$env:HMP_MYSQL_PORT } else { [int]$mysqlCfg.port }
            $tcp = New-Object System.Net.Sockets.TcpClient
            try {
                $iar = $tcp.BeginConnect($dbHost, $dbPort, $null, $null)
                $connected = $iar.AsyncWaitHandle.WaitOne(1500, $false)
                if (-not $connected -or -not $tcp.Connected) {
                    Write-Host "[ERRO] MySQL/MariaDB nao respondeu em ${dbHost}:${dbPort}." -ForegroundColor Red
                    Write-Host 'Inicie o servico MySQL 8.x ou MariaDB 10.6+ antes de rodar o servidor.' -ForegroundColor Yellow
                    exit 1
                }
            } finally {
                $tcp.Dispose()
            }
        }
    }
}

$priorityLabel = if ($NoHighPriority) { 'Normal' } else { $runtimeProfile.ProcessPriority }
Write-Host "[VICCS Accio] Hardware VPS: $($hwSpecs.LogicalCpus) vCPU(s) | RAM Total: $($hwSpecs.TotalRamMb) MB ($($hwSpecs.FreeRamMb) MB livres)" -ForegroundColor DarkCyan
Write-Host "[VICCS Accio] Tuning Ativo: NODE_OPTIONS='$($env:NODE_OPTIONS)' | UV_THREADPOOL_SIZE=$($env:UV_THREADPOOL_SIZE) | Prioridade=$priorityLabel" -ForegroundColor Green

$env:ACCIO_AUTO_RESTART = if ($AutoRestart) { '1' } else { '0' }
$overridesDir = if ($env:ACCIO_OVERRIDES_DIR -and $env:ACCIO_OVERRIDES_DIR.Trim()) { $env:ACCIO_OVERRIDES_DIR.Trim() } else { Join-Path $PSScriptRoot 'data\overrides' }
$controlStatusPath = Join-Path (Join-Path $overridesDir '.control') 'server-status.json'

$lastExitCode = 0
do {
    Invoke-LogRotationIfLarge -LogPath $logFile -MaxSizeMb 25 | Out-Null
    Write-Host "[VICCS Accio] Iniciando $(Split-Path $serverExe -Leaf) a partir de $PSScriptRoot ..." -ForegroundColor Cyan

    $launchTimeUtc = (Get-Date).ToUniversalTime()
    $proc = Start-Process -FilePath $serverExe -WorkingDirectory $PSScriptRoot -NoNewWindow -PassThru
    $null = $proc.Handle # Garante leitura valida de ExitCode no PowerShell 5.1 apos WaitForExit
    if (-not $NoHighPriority) {
        Set-RunningProcessPriority -ServerProcess $proc -ServerPriority $runtimeProfile.ProcessPriority -MysqlPriority $runtimeProfile.MysqlPriority
    }

    if ($AutoRestart) {
        while (-not $proc.HasExited) {
            if ($proc.WaitForExit(2000)) { break }
            if (Test-Path $controlStatusPath) {
                try {
                    $statusJson = Get-Content $controlStatusPath -Raw -ErrorAction Stop | ConvertFrom-Json
                    if ($statusJson -and $statusJson.state -eq 'stopping' -and $statusJson.stopReadyAt) {
                        $stopAtUtc = ([DateTimeOffset]::Parse([string]$statusJson.stopReadyAt)).UtcDateTime
                        if ($stopAtUtc -ge $launchTimeUtc.AddSeconds(-2)) {
                            Write-Host '[AUTO-RESTART] Sinal stopping/stopReadyAt recebido. Aguardando encerramento gracioso...' -ForegroundColor Magenta
                            if (-not $proc.WaitForExit(5000)) {
                                try { $null = $proc.CloseMainWindow() } catch {}
                                if (-not $proc.WaitForExit(3000)) {
                                    Write-Host '[AUTO-RESTART] Forcando encerramento do processo apos persistencia concluida.' -ForegroundColor Yellow
                                    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
                                    $null = $proc.WaitForExit(5000)
                                }
                            }
                            break
                        }
                    }
                } catch {}
            }
        }
    } else {
        $proc.WaitForExit()
    }

    $proc.Refresh()
    $lastExitCode = if ($null -ne $proc.ExitCode) { [int]$proc.ExitCode } else { 0 }

    Write-Host "[VICCS Accio] Servidor encerrado (codigo: $lastExitCode)." -ForegroundColor Yellow
    if (-not $AutoRestart) { break }
    Write-Host "[AUTO-RESTART] Reiniciando em $RestartDelaySeconds segundos (Ctrl+C para encerrar)..." -ForegroundColor Magenta
    Start-Sleep -Seconds ([Math]::Max(1, $RestartDelaySeconds))
} while ($AutoRestart)

exit $lastExitCode
