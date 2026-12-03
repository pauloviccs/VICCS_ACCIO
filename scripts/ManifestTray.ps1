Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

[System.Windows.Forms.Application]::EnableVisualStyles()

# Win32 API para alocar e mostrar/ocultar a janela do console
Add-Type @"
using System;
using System.Runtime.InteropServices;

public class ConsoleWin32 {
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

# Cria um console dedicado ao processo e o inicia oculto
[ConsoleWin32]::AllocConsole() | Out-Null
$Script:ConsoleHwnd = [ConsoleWin32]::GetConsoleWindow()
[Console]::Title = "Manifest Server - Console"

# Desabilita o botao 'X' (Fechar) do console para evitar fechar o tray sem querer
if ($Script:ConsoleHwnd -ne [IntPtr]::Zero) {
    $sysMenu = [ConsoleWin32]::GetSystemMenu($Script:ConsoleHwnd, $false)
    [ConsoleWin32]::DeleteMenu($sysMenu, 0xF060, 0x00000000) | Out-Null
    [ConsoleWin32]::ShowWindow($Script:ConsoleHwnd, 0) | Out-Null # 0 = SW_HIDE
}

$Script:IsConsoleVisible = $false
$Script:NodeCmd = 'node.exe'
$Script:NodeArgs = 'C:\scripts\manifest-server.mjs'
$Script:WorkDir = 'C:\scripts'
$Script:ServerProc = $null

function Set-ConsoleVisibility {
    param([bool]$Visible)

    if ($Script:ConsoleHwnd -eq [IntPtr]::Zero) { return }

    if ($Visible) {
        [ConsoleWin32]::ShowWindow($Script:ConsoleHwnd, 5) | Out-Null # 5 = SW_SHOW
        [ConsoleWin32]::SetForegroundWindow($Script:ConsoleHwnd) | Out-Null
        $Script:IsConsoleVisible = $true
    }
    else {
        [ConsoleWin32]::ShowWindow($Script:ConsoleHwnd, 0) | Out-Null # 0 = SW_HIDE
        $Script:IsConsoleVisible = $false
    }
    Update-TrayUI
}

function Toggle-ConsoleVisibility {
    Set-ConsoleVisibility -Visible (-not $Script:IsConsoleVisible)
}

function Get-ServerStatusText {
    if ($null -ne $Script:ServerProc -and -not $Script:ServerProc.HasExited) {
        return "Rodando (PID: $($Script:ServerProc.Id))"
    }
    return "Parado"
}

function Update-TrayUI {
    $statusText = Get-ServerStatusText
    $isRunning = ($null -ne $Script:ServerProc -and -not $Script:ServerProc.HasExited)

    $notifyIcon.Text = "Manifest Server - $statusText"
    $menuStatus.Text = "Status: $statusText"
    $menuStart.Enabled = -not $isRunning
    $menuStop.Enabled = $isRunning
    $menuRestart.Enabled = $isRunning

    if ($Script:IsConsoleVisible) {
        $menuConsole.Text = "Ocultar Console"
    }
    else {
        $menuConsole.Text = "Mostrar Console"
    }
}

function Start-ManifestServer {
    if ($null -ne $Script:ServerProc -and -not $Script:ServerProc.HasExited) {
        Update-TrayUI
        return
    }

    try {
        [Console]::WriteLine("[$(Get-Date -Format 'HH:mm:ss')] Iniciando node C:\scripts\manifest-server.mjs ...")

        $psi = New-Object System.Diagnostics.ProcessStartInfo
        $psi.FileName = $Script:NodeCmd
        $psi.Arguments = $Script:NodeArgs
        $psi.WorkingDirectory = $Script:WorkDir
        # UseShellExecute = false faz o node escrever direto no console alocado
        $psi.UseShellExecute = $false
        $psi.CreateNoWindow = $false

        $Script:ServerProc = [System.Diagnostics.Process]::Start($psi)
        $Script:ServerProc.EnableRaisingEvents = $true
        $Script:ServerProc.add_Exited({
            [Console]::WriteLine("[$(Get-Date -Format 'HH:mm:ss')] Processo Node encerrado.")
            Update-TrayUI
        })

        Update-TrayUI
        $notifyIcon.ShowBalloonTip(2000, "Manifest Server", "Servidor iniciado.", [System.Windows.Forms.ToolTipIcon]::Info)
    }
    catch {
        [Console]::WriteLine("[ERRO] $($_.Exception.Message)")
        [System.Windows.Forms.MessageBox]::Show("Falha ao iniciar: $($_.Exception.Message)", "Manifest Server", "OK", "Error") | Out-Null
    }
}

function Stop-ManifestServer {
    if ($null -ne $Script:ServerProc -and -not $Script:ServerProc.HasExited) {
        try {
            [Console]::WriteLine("[$(Get-Date -Format 'HH:mm:ss')] Parando servidor (PID: $($Script:ServerProc.Id))...")
            & taskkill.exe /PID $Script:ServerProc.Id /T /F | Out-Null
            $Script:ServerProc.WaitForExit(3000) | Out-Null
        }
        catch {
            try { $Script:ServerProc.Kill() } catch {}
        }
    }
    $Script:ServerProc = $null
    Update-TrayUI
    $notifyIcon.ShowBalloonTip(2000, "Manifest Server", "Servidor parado.", [System.Windows.Forms.ToolTipIcon]::Warning)
}

function Restart-ManifestServer {
    Stop-ManifestServer
    Start-Sleep -Milliseconds 400
    Start-ManifestServer
}

$notifyIcon = New-Object System.Windows.Forms.NotifyIcon
$notifyIcon.Icon = [System.Drawing.SystemIcons]::Application
$notifyIcon.Visible = $true

$contextMenu = New-Object System.Windows.Forms.ContextMenuStrip

$menuStatus = New-Object System.Windows.Forms.ToolStripMenuItem("Status: Parado")
$menuStatus.Enabled = $false

$menuConsole = New-Object System.Windows.Forms.ToolStripMenuItem("Mostrar Console")
$menuConsole.Add_Click({ Toggle-ConsoleVisibility })

$menuStart = New-Object System.Windows.Forms.ToolStripMenuItem("Start")
$menuStart.Add_Click({ Start-ManifestServer })

$menuStop = New-Object System.Windows.Forms.ToolStripMenuItem("Stop")
$menuStop.Add_Click({ Stop-ManifestServer })

$menuRestart = New-Object System.Windows.Forms.ToolStripMenuItem("Restart")
$menuRestart.Add_Click({ Restart-ManifestServer })

$menuSep1 = New-Object System.Windows.Forms.ToolStripSeparator
$menuSep2 = New-Object System.Windows.Forms.ToolStripSeparator

$menuExit = New-Object System.Windows.Forms.ToolStripMenuItem("Sair (e parar servidor)")
$menuExit.Add_Click({
    Stop-ManifestServer
    $notifyIcon.Visible = $false
    $notifyIcon.Dispose()
    [System.Windows.Forms.Application]::Exit()
})

[void]$contextMenu.Items.Add($menuStatus)
[void]$contextMenu.Items.Add($menuConsole)
[void]$contextMenu.Items.Add($menuSep1)
[void]$contextMenu.Items.Add($menuStart)
[void]$contextMenu.Items.Add($menuStop)
[void]$contextMenu.Items.Add($menuRestart)
[void]$contextMenu.Items.Add($menuSep2)
[void]$contextMenu.Items.Add($menuExit)

$notifyIcon.ContextMenuStrip = $contextMenu

# Clique duplo no icone alterna Mostrar/Ocultar Console
$notifyIcon.Add_DoubleClick({
    Toggle-ConsoleVisibility
})

# Inicia oculto na tray e sobe o servidor
Update-TrayUI
Start-ManifestServer

$appContext = New-Object System.Windows.Forms.ApplicationContext
[System.Windows.Forms.Application]::Run($appContext)