@echo off
setlocal
cd /d "%~dp0"
node --version || goto fail
where docker.exe >nul 2>nul
if errorlevel 1 if exist "%ProgramFiles%\Docker\Docker\resources\bin\docker.exe" set "PATH=%ProgramFiles%\Docker\Docker\resources\bin;%PATH%"
where docker.exe >nul 2>nul
if errorlevel 1 (
  echo Docker CLI was not found. Install Docker Desktop, then open a fresh terminal.
  goto fail
)
echo Checking Docker Engine...
docker info --format "{{.OSType}}"
if errorlevel 1 (
  echo Open Docker Desktop and wait for the engine to start, then retry.
  goto fail
)
docker inspect zento-new-db >nul 2>nul
if errorlevel 1 (
  docker run -d --name zento-new-db -e POSTGRES_USER=zento -e POSTGRES_PASSWORD=zento_local_dev_2026 -e POSTGRES_DB=zento_new -p 127.0.0.1:5433:5432 -v zento_new_data:/var/lib/postgresql/data postgres:16-alpine || goto fail
) else (
  docker start zento-new-db || goto fail
)
powershell -NoProfile -Command "for($i=0;$i -lt 60;$i++){docker exec zento-new-db pg_isready -h 127.0.0.1 -U zento -d zento_new 2>$null;if($LASTEXITCODE -eq 0){exit 0};Start-Sleep -Seconds 1};exit 1" || goto fail
if not exist "apps-api\.env" copy "apps-api\.env.example" "apps-api\.env" >nul
powershell -NoProfile -Command "$p='apps-api\.env'; $s=Get-Content $p -Raw; if($s.Contains('REPLACE_WITH_A_RANDOM_SECRET')){$b=New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); $s=$s.Replace('REPLACE_WITH_A_RANDOM_SECRET_AT_LEAST_32_CHARACTERS',[Convert]::ToBase64String($b)); [IO.File]::WriteAllText((Resolve-Path $p),$s)}" || goto fail
cd apps-api
call npm ci --no-audit || goto fail
call npm exec -- prisma generate || goto fail
call npm exec -- prisma db push || goto fail
call npm run build || goto fail
cd ..\apps-web
call npm ci --no-audit || goto fail
call npm run build || goto fail
echo Setup complete. Run START-WINDOWS.bat.
pause
exit /b 0
:fail
echo Setup failed. Check the message above and confirm Node.js and Docker Desktop are running.
pause
exit /b 1
