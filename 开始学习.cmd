@echo off
setlocal
cd /d "%~dp0"
set "PY=.venv\Scripts\python.exe"
set "PYW=.venv\Scripts\pythonw.exe"
if exist "runtime\python.exe" (
    set "PY=runtime\python.exe"
    set "PYW=runtime\pythonw.exe"
)
if not exist "%PY%" (
    where python.exe >nul 2>&1
    if errorlevel 1 (
        echo Python was not found. See the Markdown guide in this folder.
        pause
        exit /b 1
    )
    set "PY=python.exe"
    set "PYW=pythonw.exe"
)
if /i "%~1"=="--no-open" goto console
if exist "%PYW%" goto window
where "%PYW%" >nul 2>&1
if errorlevel 1 goto console
:window
start "" "%PYW%" -B -X utf8 "app.py" %*
exit /b
:console
"%PY%" -B -X utf8 "app.py" %*
if errorlevel 1 pause
