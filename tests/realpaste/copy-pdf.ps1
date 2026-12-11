param([string]$Path,[string]$Out)
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System; using System.Runtime.InteropServices;
public class W { [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); }
"@
[System.Windows.Forms.Clipboard]::Clear()
$p=Start-Process msedge -ArgumentList "--new-window","--user-data-dir=$env:TEMP\edge-pdf-test","--no-first-run","`"$Path`"" -PassThru
Start-Sleep 6
$w=Get-Process msedge | ? { $_.MainWindowTitle -match '09-pdf' } | select -First 1
if(-not $w){ Write-Output 'NOWINDOW'; Get-Process msedge | select Id,MainWindowTitle | Out-String; exit 3 }
[W]::SetForegroundWindow($w.MainWindowHandle) | Out-Null
Start-Sleep 1
[System.Windows.Forms.SendKeys]::SendWait('^a'); Start-Sleep 1; [System.Windows.Forms.SendKeys]::SendWait('^c'); Start-Sleep 1
$do=[System.Windows.Forms.Clipboard]::GetDataObject()
@{formats=@($do.GetFormats($false)); text=[string]$do.GetData([System.Windows.Forms.DataFormats]::UnicodeText)} | ConvertTo-Json | Set-Content -Encoding UTF8 $Out
Get-Process msedge | ? { $_.MainWindowTitle -match '09-pdf' } | Stop-Process -Force
'ok'
