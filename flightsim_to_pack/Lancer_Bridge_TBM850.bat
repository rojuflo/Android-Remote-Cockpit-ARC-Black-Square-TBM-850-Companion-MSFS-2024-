@echo off
title Android Remote Cockpit (TBM 850) - Bridge v3.13 MSFS 2024 (Local App + WSS/WS)
cd /d "%~dp0"

echo Verification du pont precedent sur les ports 8765/8766...
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -like 'python*' -and $_.CommandLine -like '*tbm850_bridge.py*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1

echo Verification du pare-feu Windows (ports 8765, 8766 et python.exe)...
powershell -NoProfile -Command "Get-NetFirewallApplicationFilter -Program '*python*' -ErrorAction SilentlyContinue | Get-NetFirewallRule | Where-Object { $_.Action -eq 'Block' -and $_.Direction -eq 'Inbound' } | Remove-NetFirewallRule -ErrorAction SilentlyContinue" >nul 2>&1

netsh advfirewall firewall show rule name="ARC_TBM850_Bridge_8765" >nul 2>&1
if not errorlevel 1 goto :check8766
netsh advfirewall firewall add rule name="ARC_TBM850_Bridge_8765" dir=in action=allow protocol=TCP localport=8765 profile=any >nul 2>&1
if not errorlevel 1 goto :check8766
powershell -NoProfile -Command "Start-Process netsh -ArgumentList 'advfirewall','firewall','add','rule','name=ARC_TBM850_Bridge_8765','dir=in','action=allow','protocol=TCP','localport=8765','profile=any' -Verb RunAs -Wait" >nul 2>&1

:check8766
netsh advfirewall firewall show rule name="ARC_TBM850_Bridge_8766" >nul 2>&1
if not errorlevel 1 goto :deps
netsh advfirewall firewall add rule name="ARC_TBM850_Bridge_8766" dir=in action=allow protocol=TCP localport=8766 profile=any >nul 2>&1
if not errorlevel 1 goto :deps
powershell -NoProfile -Command "Start-Process netsh -ArgumentList 'advfirewall','firewall','add','rule','name=ARC_TBM850_Bridge_8766','dir=in','action=allow','protocol=TCP','localport=8766','profile=any' -Verb RunAs -Wait" >nul 2>&1

:deps
echo Verification des dependances Python...
python -m pip install -q SimConnect websockets cryptography
echo.
echo Demarrage du pont TBM 850 v3.13 (Application locale + ports 8765/8766)...
python tbm850_bridge.py
echo.
pause
