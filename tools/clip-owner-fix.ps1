# herdr copies text with no clipboard owner, and Remote Desktop does not
# pass such a copy to the remote machine. This watches the clipboard and,
# when plain text arrives with no owner, sets the same text again so it
# has one. It does this only while Remote Desktop is in use, either this
# session is a Remote Desktop one or this machine has a Remote Desktop
# client open (mstsc or msrdc) to reach another one: other remote tools such as RustDesk sync the clipboard themselves, and an
# extra copy gives them one more change to send back over a screenshot.
# Run with: conhost.exe --headless powershell -STA -WindowStyle Hidden -File clip-owner-fix.ps1

$created = $false
$mutex = New-Object Threading.Mutex($true, 'Local\herdr-clip-owner-fix', [ref]$created)
if (-not $created) { exit }

Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class ClipOwnerFix {
  [DllImport("user32.dll")] static extern bool OpenClipboard(IntPtr h);
  [DllImport("user32.dll")] static extern bool CloseClipboard();
  [DllImport("user32.dll")] static extern uint EnumClipboardFormats(uint f);
  [DllImport("user32.dll")] static extern int GetClipboardFormatName(uint f, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern IntPtr GetClipboardOwner();
  [DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();

  // True when the clipboard holds only text (plus what Windows adds on its own).
  public static bool OnlyText() {
    if (!OpenClipboard(IntPtr.Zero)) return false;
    bool hasUnicode = false, other = false;
    try {
      uint f = 0;
      while ((f = EnumClipboardFormats(f)) != 0) {
        if (f == 13) { hasUnicode = true; continue; }
        if (f == 1 || f == 7 || f == 16) continue;
        var sb = new StringBuilder(256);
        GetClipboardFormatName(f, sb, 256);
        string n = sb.ToString();
        if (n == "DataObject" || n == "Ole Private Data") continue;
        other = true;
      }
    } finally { CloseClipboard(); }
    return hasUnicode && !other;
  }
}
"@

$last = [ClipOwnerFix]::GetClipboardSequenceNumber()
while ($true) {
  Start-Sleep -Milliseconds 300
  $seq = [ClipOwnerFix]::GetClipboardSequenceNumber()
  if ($seq -eq $last) { continue }
  $last = $seq
  $rdp = [Windows.Forms.SystemInformation]::TerminalServerSession -or
    (Get-Process mstsc, msrdc -ErrorAction SilentlyContinue)
  if (-not $rdp) { continue }
  try {
    if ([ClipOwnerFix]::GetClipboardOwner() -ne [IntPtr]::Zero) { continue }
    if (-not [ClipOwnerFix]::OnlyText()) { continue }
    $text = [Windows.Forms.Clipboard]::GetText()
    if ([string]::IsNullOrEmpty($text)) { continue }
    [Windows.Forms.Clipboard]::SetDataObject($text, $true, 5, 100)
    $last = [ClipOwnerFix]::GetClipboardSequenceNumber()
  } catch { }
}
