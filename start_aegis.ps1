# AEGIS AI - One-Command Local Development Launcher (Windows PowerShell)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting AEGIS AI Backend (FastAPI on http://127.0.0.1:8000)..." -ForegroundColor Cyan
$backendProc = Start-Process -FilePath "$root\backend\.venv\Scripts\python.exe" `
  -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
  -WorkingDirectory "$root\backend" `
  -PassThru

Write-Host "Starting AEGIS AI Frontend (Vite on http://localhost:5173)..." -ForegroundColor Cyan
$frontendProc = Start-Process -FilePath "npm.cmd" `
  -ArgumentList "run", "dev" `
  -WorkingDirectory "$root\frontend" `
  -PassThru

Write-Host "Both servers started. Open http://localhost:5173 in your browser." -ForegroundColor Green
Write-Host "Press Enter in this window to stop both servers." -ForegroundColor Yellow
Read-Host | Out-Null

if ($backendProc -and -not $backendProc.HasExited) { Stop-Process -Id $backendProc.Id -Force }
if ($frontendProc -and -not $frontendProc.HasExited) { Stop-Process -Id $frontendProc.Id -Force }
