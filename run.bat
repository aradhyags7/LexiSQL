@echo off
echo =================================================================
echo   Starting LegalNL2SQL (Backend + Frontend Dev Servers)
echo =================================================================

start "LegalNL2SQL Backend" cmd /k "py -3.11 -m uvicorn backend.main:app --port 8000 --reload"
timeout /t 2 /nobreak >nul
start "LegalNL2SQL Frontend" cmd /k "cd frontend && npm run dev"

echo.
echo Systems launched:
echo  - Backend API:  http://127.0.0.1:8000
echo  - Frontend Web: http://127.0.0.1:5173
echo.
pause
