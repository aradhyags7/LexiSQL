@echo off
setlocal enabledelayedexpansion

cd /d "%~dp0"

echo =================================================================
echo   LexiSQL - Full Stack Launcher (Backend + Frontend)
echo =================================================================
echo.

:: 1. Resolve Python interpreter (venv -> py -3.11 -> python)
set "PYTHON_CMD="
if exist "backend\venv\Scripts\python.exe" (
    set "PYTHON_CMD=backend\venv\Scripts\python.exe"
) else (
    py -3.11 --version >nul 2>&1
    if not errorlevel 1 (
        set "PYTHON_CMD=py -3.11"
    ) else (
        python --version >nul 2>&1
        if not errorlevel 1 (
            set "PYTHON_CMD=python"
        )
    )
)

if "%PYTHON_CMD%"=="" (
    echo [ERROR] Python 3.11+ was not found on PATH.
    echo Please install Python 3.11+ and try again.
    pause
    exit /b 1
)
echo [OK] Using Python: %PYTHON_CMD%

:: 2. Ensure backend dependencies are installed
%PYTHON_CMD% -c "import fastapi, uvicorn, httpx, sqlglot" >nul 2>&1
if errorlevel 1 (
    echo [INFO] Installing backend Python dependencies...
    %PYTHON_CMD% -m pip install -r backend\requirements.txt
    if errorlevel 1 (
        echo [ERROR] Failed to install backend dependencies.
        pause
        exit /b 1
    )
)
echo [OK] Backend dependencies ready.

:: 3. Ensure Node.js & npm are available
where npm >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js / npm was not found on PATH.
    echo Please install a Node.js version supported by Vite and try again.
    pause
    exit /b 1
)

:: 4. Ensure frontend dependencies are installed
if not exist "frontend\node_modules" (
    echo [INFO] Installing frontend npm dependencies...
    pushd frontend
    call npm install
    if errorlevel 1 (
        popd
        echo [ERROR] Failed to install frontend dependencies.
        pause
        exit /b 1
    )
    popd
)
echo [OK] Frontend dependencies ready.

echo.
echo [INFO] Starting Backend (port 8000) and Frontend (port 5173)...

start "LexiSQL Backend" cmd /k "%PYTHON_CMD% -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload"
timeout /t 2 /nobreak >nul
start "LexiSQL Frontend" cmd /k "cd /d frontend && npm run dev -- --host 127.0.0.1 --port 5173"
timeout /t 2 /nobreak >nul

:: Open the web app in the default browser
start "" "http://127.0.0.1:5173"

echo.
echo =================================================================
echo   LexiSQL is running!
echo   - Frontend Web App : http://127.0.0.1:5173
echo   - Backend API      : http://127.0.0.1:8000
echo   - Swagger API Docs : http://127.0.0.1:8000/docs
echo =================================================================
echo   Close the two server windows to stop the application.
echo.
pause
