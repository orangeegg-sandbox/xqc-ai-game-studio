@echo off
setlocal
cd /d "%~dp0studio-template" || exit /b 1
node -e "const [major,minor]=process.versions.node.split('.').map(Number);process.exit(major>22 || major===22 && minor>=12 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22.12 or newer before starting Studio.
  pause
  exit /b 1
)
if not exist "node_modules\vite\bin\vite.js" (
  echo Studio dependencies are missing. Review README.md for local setup.
  pause
  exit /b 1
)
node -e "fetch('http://127.0.0.1:5173/api/studio/session',{headers:{'X-Studio-Client':'local'},redirect:'error',signal:AbortSignal.timeout(2000)}).then(r=>r.json()).then(v=>process.exit(typeof v.token==='string'?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  if /i "%BROWSER%"=="none" exit /b 0
  start "" "http://127.0.0.1:5173/"
  exit /b 0
)
call npm run dev -- --open
if errorlevel 1 pause
