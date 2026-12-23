@echo off
setlocal
cd /d "%~dp0"
".venv\Scripts\python.exe" -I backend\scripts\uat.py %*
exit /b %errorlevel%
