@echo off
setlocal
cd /d "%~dp0"
if not exist "apps-api\dist\main.js" goto fail
if not exist "apps-web\dist\index.html" goto fail
if exist "%ProgramFiles%\Docker\Docker\resources\bin\docker.exe" set "PATH=%ProgramFiles%\Docker\Docker\resources\bin;%PATH%"
docker start zento-new-db >nul || goto fail
start "Zento API" /D "%~dp0apps-api" cmd /k node dist/main.js
start "Zento Web" /D "%~dp0apps-web" cmd /k npm run preview -- --host 0.0.0.0 --port 5173
echo Open http://localhost:5173
pause
exit /b 0
:fail
echo Start Docker Desktop and run SETUP-WINDOWS.bat first.
pause
exit /b 1
