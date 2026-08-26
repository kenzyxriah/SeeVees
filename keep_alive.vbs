'The Task Scheduler task itself (SeeVeesKeepAlive) (we use apostrophe to make comments in a vbs file)
Dim h: h = Hour(Now())
If h >= 1 And h < 6 Then WScript.Quit 0
CreateObject("Wscript.Shell").Run "powershell.exe -NoProfile -Command Invoke-RestMethod -Uri https://seevees.onrender.com/health -Method Get", 0, True
