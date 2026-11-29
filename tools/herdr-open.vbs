Set sh = CreateObject("WScript.Shell")
exe = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\herdr-app\herdr-app.exe")
folder = WScript.Arguments(0)
If Right(folder, 1) = "\" Then folder = folder & "."

' Start herdr if it is not running; wait up to 15 s for the window
Set wmi = GetObject("winmgmts:\\.\root\cimv2")
If wmi.ExecQuery("SELECT * FROM Win32_Process WHERE Name='herdr-app.exe'").Count = 0 Then
  sh.Run """" & exe & """", 1, False
  For i = 1 To 75
    WScript.Sleep 200
    If sh.AppActivate("Herdr") Then Exit For
  Next
  WScript.Sleep 1500
End If

sh.Run """" & exe & """ do space.new --folder """ & folder & """", 0, True
WScript.Sleep 300
sh.AppActivate "Herdr"
