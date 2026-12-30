@echo off
set "HQ_DIR=%~dp0"
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\HQ.lnk');$s.TargetPath=$env:HQ_DIR+'Start HQ.bat';$s.WorkingDirectory=$env:HQ_DIR;$s.WindowStyle=7;$s.Save()"
echo HQ is on your desktop.
pause
