# [DEBUG-nvda7] Throwaway: what's on the desktop when an NVDA test fails.
# Writes <out>.png and <out>.txt.
param([string]$out)

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class Win {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  public static string Describe(IntPtr h) {
    var s = new StringBuilder(512); GetWindowText(h, s, 512);
    uint pid; GetWindowThreadProcessId(h, out pid);
    string proc = "?";
    try { proc = System.Diagnostics.Process.GetProcessById((int)pid).ProcessName; } catch {}
    return proc + " (" + pid + ")" + (IsIconic(h) ? " [minimized]" : "") + ": \"" + s + "\"";
  }
  public static List<string> Visible() {
    var list = new List<string>();
    EnumWindows((h, l) => {
      if (IsWindowVisible(h)) {
        var s = new StringBuilder(512); GetWindowText(h, s, 512);
        if (s.Length > 0) list.Add(Describe(h));
      }
      return true;
    }, IntPtr.Zero);
    return list;
  }
}
"@

$lines = @()
$lines += "Foreground: " + [Win]::Describe([Win]::GetForegroundWindow())
$lines += ""
$lines += "Visible titled windows, top of the Z-order first:"
$lines += [Win]::Visible() | ForEach-Object { "  $_" }
$lines += ""
$lines += "Processes:"
$lines += Get-Process | Where-Object { $_.ProcessName -match '^(nvda|chrome|WerFault|wscript|cscript)' } |
  ForEach-Object { "  $($_.ProcessName) ($($_.Id)) started $($_.StartTime.ToString('o'))" }
$lines += ""
$lines += "Application log, warnings and errors in the last 5 minutes:"
try {
  $lines += Get-WinEvent -FilterHashtable @{ LogName = 'Application'; StartTime = (Get-Date).AddMinutes(-5); Level = 1, 2, 3 } -ErrorAction Stop |
    ForEach-Object { "  $($_.TimeCreated.ToString('o')) [$($_.ProviderName) $($_.Id)] $(($_.Message -split "`n")[0..3] -join ' | ')" }
} catch { $lines += "  (none)" }
$lines | Out-File -Encoding utf8 "$out.txt"

try {
  $bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen
  $bitmap = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
  $bitmap.Save("$out.png", [System.Drawing.Imaging.ImageFormat]::Png)
} catch { "screenshot failed: $_" | Out-File -Append -Encoding utf8 "$out.txt" }
