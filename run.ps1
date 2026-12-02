Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "  Starting LexiSQL (Backend + Frontend Dev Servers)" -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan

Start-Process cmd -ArgumentList '/k', 'py -3.11 -m uvicorn backend.main:app --port 8000 --reload'
Start-Sleep -Seconds 2
Start-Process cmd -ArgumentList '/k', 'cd frontend && npm run dev'

Write-Host ""
Write-Host "Systems launched:" -ForegroundColor Green
Write-Host " - Backend API:  http://127.0.0.1:8000" -ForegroundColor Yellow
Write-Host " - Frontend Web: http://127.0.0.1:5173" -ForegroundColor Yellow
Write-Host ""
