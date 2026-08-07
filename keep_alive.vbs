CreateObject("Wscript.Shell").Run "powershell.exe -NoProfile -Command Invoke-RestMethod -Uri https://seevees.onrender.com/health -Method Get", 0, True
