@echo off
rem Runs MedDesk at one address. Add --public to share it through Tailscale Funnel.
cd /d "%~dp0backend"
if not exist ".venv\Scripts\python.exe" (
  echo The backend is not installed yet. Follow step 4 in README.md.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" -m mediassist.share %*
pause
