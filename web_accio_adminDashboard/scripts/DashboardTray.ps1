Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

[System.Windows.Forms.Application]::EnableVisualStyles()

Add-Type @"
using System;
using System.Runtime.InteropServices;

public class DashboardConsoleWin32 {
    [DllImport("kernel32.dll", SetLastError = true)]
    public static extern bool AllocConsole();

    [DllImport("kernel32.dll")]
    public static extern IntPtr GetConsoleWindow();

    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    public static extern bool SetForegroundWindow(IntPtr hWnd);

    [DllImport("user32.dll")]
    public static extern IntPtr GetSystemMenu(IntPtr hWnd, bool bRevert);

    [DllImport("user32.dll")]
    public static extern bool DeleteMenu(IntPtr hMenu, uint uPosition, uint uFlags);
}
"@

[DashboardConsoleWin32]::AllocConsole() | Out-Null
$Script:ConsoleHwnd = [DashboardConsoleWin32]::GetConsoleWindow()
[Console]::Title = "Accio Admin Dashboard - Console"

if ($Script:ConsoleHwnd -ne [IntPtr]::Zero) {
    $sysMenu = [DashboardConsoleWin32]::GetSystemMenu($Script:ConsoleHwnd, $false)
    [DashboardConsoleWin32]::DeleteMenu($sysMenu, 0xF060, 0x00000000) | Out-Null
    [DashboardConsoleWin32]::ShowWindow($Script:ConsoleHwnd, 0) | Out-Null
}

$Script:ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Script:WorkDir = Split-Path -Parent $Script:ScriptDir
$Script:EntryScript = Join-Path $Script:WorkDir "server\index.mjs"
$Script:Port = if ($env:ACCIO_ADMIN_PORT) { $env:ACCIO_ADMIN_PORT } else { "27090" }
$Script:IsConsoleVisible = $false
$Script:NodeCmd = "node.exe"
$Script:ServerProc = $null

function Set-ConsoleVisibility {
    param([bool]$Visible)
    if ($Script:ConsoleHwnd -eq [IntPtr]::Zero) { return }
    if ($Visible) {
        [DashboardConsoleWin32]::ShowWindow($Script:ConsoleHwnd, 5) | Out-Null
        [DashboardConsoleWin32]::SetForegroundWindow($Script:ConsoleHwnd) | Out-Null
        $Script:IsConsoleVisible = $true
    } else {
        [DashboardConsoleWin32]::ShowWindow($Script:ConsoleHwnd, 0) | Out-Null
        $Script:IsConsoleVisible = $false
    }
    Update-TrayUI
}

function Toggle-ConsoleVisibility {
    Set-ConsoleVisibility -Visible (-not $Script:IsConsoleVisible)
}

function Get-ServerStatusText {
    if ($null -ne $Script:ServerProc -and -not $Script:ServerProc.HasExited) {
        return "Rodando :$($Script:Port) (PID: $($Script:ServerProc.Id))"
    }
    return "Parado"
}

function Update-TrayUI {
    $statusText = Get-ServerStatusText
    $isRunning = ($null -ne $Script:ServerProc -and -not $Script:ServerProc.HasExited)

    $notifyIcon.Text = "Accio Dashboard - $statusText".Substring(0, [Math]::Min(63, ("Accio Dashboard - $statusText").Length))
    $menuStatus.Text = "Status: $statusText"
    $menuStart.Enabled = -not $isRunning
    $menuStop.Enabled = $isRunning
    $menuRestart.Enabled = $isRunning
    $menuOpen.Enabled = $isRunning
    $menuConsole.Text = if ($Script:IsConsoleVisible) { "Ocultar Console" } else { "Mostrar Console" }
}

function Start-DashboardServer {
    if ($null -ne $Script:ServerProc -and -not $Script:ServerProc.HasExited) {
        Update-TrayUI
        return
    }
    if (-not (Test-Path $Script:EntryScript)) {
        [System.Windows.Forms.MessageBox]::Show("Arquivo nao encontrado: $($Script:EntryScript)", "Accio Admin Dashboard", "OK", "Error") | Out-Null
        return
    }

    try {
        [Console]::WriteLine("[$(Get-Date -Format 'HH:mm:ss')] Iniciando node `"$($Script:EntryScript)`" (porta $($Script:Port))...")

        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = $Script:NodeCmd
        $psi.Arguments = "`"$($Script:EntryScript)`""
        $psi.WorkingDirectory = $Script:WorkDir
        $psi.UseShellExecute = $false
        $psi.CreateNoWindow = $false

        $Script:ServerProc = [System.Diagnostics.Process]::Start($psi)
        $Script:ServerProc.EnableRaisingEvents = $true
        $Script:ServerProc.add_Exited({
            [Console]::WriteLine("[$(Get-Date -Format 'HH:mm:ss')] Processo Node encerrado.")
            Update-TrayUI
        })

        Update-TrayUI
        $notifyIcon.ShowBalloonTip(2000, "Accio Admin Dashboard", "Servidor iniciado na porta $($Script:Port).", [System.Windows.Forms.ToolTipIcon]::Info)
    } catch {
        [Console]::WriteLine("[ERRO] $($_.Exception.Message)")
        [System.Windows.Forms.MessageBox]::Show("Falha ao iniciar: $($_.Exception.Message)", "Accio Admin Dashboard", "OK", "Error") | Out-Null
    }
}

function Stop-DashboardServer {
    if ($null -ne $Script:ServerProc -and -not $Script:ServerProc.HasExited) {
        try {
            [Console]::WriteLine("[$(Get-Date -Format 'HH:mm:ss')] Parando servidor (PID: $($Script:ServerProc.Id))...")
            & taskkill.exe /PID $Script:ServerProc.Id /T /F | Out-Null
            $Script:ServerProc.WaitForExit(3000) | Out-Null
        } catch {
            try { $Script:ServerProc.Kill() } catch {}
        }
    }
    $Script:ServerProc = $null
    Update-TrayUI
    $notifyIcon.ShowBalloonTip(2000, "Accio Admin Dashboard", "Servidor parado.", [System.Windows.Forms.ToolTipIcon]::Warning)
}

function Restart-DashboardServer {
    Stop-DashboardServer
    Start-Sleep -Milliseconds 400
    Start-DashboardServer
}

$notifyIcon = New-Object System.Windows.Forms.NotifyIcon
$notifyIcon.Icon = [System.Drawing.SystemIcons]::Shield
$notifyIcon.Visible = $true

$contextMenu = New-Object System.Windows.Forms.ContextMenuStrip

$menuStatus = New-Object System.Windows.Forms.ToolStripMenuItem("Status: Parado")
$menuStatus.Enabled = $false

$menuOpen = New-Object System.Windows.Forms.ToolStripMenuItem("Abrir no Navegador")
$menuOpen.Add_Click({ Start-Process "http://127.0.0.1:$($Script:Port)" })

$menuConsole = New-Object System.Windows.Forms.ToolStripMenuItem("Mostrar Console")
$menuConsole.Add_Click({ Toggle-ConsoleVisibility })

$menuStart = New-Object System.Windows.Forms.ToolStripMenuItem("Start")
$menuStart.Add_Click({ Start-DashboardServer })

$menuStop = New-Object System.Windows.Forms.ToolStripMenuItem("Stop")
$menuStop.Add_Click({ Stop-DashboardServer })

$menuRestart = New-Object System.Windows.Forms.ToolStripMenuItem("Restart")
$menuRestart.Add_Click({ Restart-DashboardServer })

$menuSep1 = New-Object System.Windows.Forms.ToolStripSeparator
$menuSep2 = New-Object System.Windows.Forms.ToolStripSeparator

$menuExit = New-Object System.Windows.Forms.ToolStripMenuItem("Sair (e parar servidor)")
$menuExit.Add_Click({
    Stop-DashboardServer
    $notifyIcon.Visible = $false
    $notifyIcon.Dispose()
    [System.Windows.Forms.Application]::Exit()
})

[void]$contextMenu.Items.Add($menuStatus)
[void]$contextMenu.Items.Add($menuOpen)
[void]$contextMenu.Items.Add($menuConsole)
[void]$contextMenu.Items.Add($menuSep1)
[void]$contextMenu.Items.Add($menuStart)
[void]$contextMenu.Items.Add($menuStop)
[void]$contextMenu.Items.Add($menuRestart)
[void]$contextMenu.Items.Add($menuSep2)
[void]$contextMenu.Items.Add($menuExit)

$notifyIcon.ContextMenuStrip = $contextMenu
$notifyIcon.Add_DoubleClick({ Toggle-ConsoleVisibility })

Update-TrayUI
Start-DashboardServer

$appContext = New-Object System.Windows.Forms.ApplicationContext
[System.Windows.Forms.Application]::Run($appContext)
