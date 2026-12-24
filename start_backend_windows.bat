@echo off
setlocal
cd /d "%~dp0backend"
where py >nul 2>nul
if errorlevel 1 (
  echo Python launcher was not found. Install Python 3.11+ and enable Add Python to PATH.
  pause
  exit /b 1
)
if not exist .venv\Scripts\python.exe (
  echo Creating Python virtual environment...
  py -3 -m venv .venv
  if errorlevel 1 (
    echo Could not create the virtual environment.
    pause
    exit /b 1
  )
)
call .venv\Scripts\activate.bat
python -c "import fastapi, pandas, sklearn" >nul 2>nul
if errorlevel 1 (
  echo Installing Python backend requirements for the first run...
  python -m pip install --upgrade pip
  pip install -r requirements.txt
  if errorlevel 1 (
    echo Backend dependency installation failed.
    pause
    exit /b 1
  )
)
echo Starting BizMind AI local processing service on http://127.0.0.1:8000
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
pause
