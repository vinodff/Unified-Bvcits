@echo off
setlocal
cd /d "%~dp0"
title CampusBridge launcher

rem 1. Docker Desktop runs the local database (Supabase: Postgres, sign-in, API).
docker info >nul 2>&1 && goto docker_ready
echo Starting Docker Desktop. This can take a minute...
if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
set /a tries=0
:wait_docker
timeout /t 5 /nobreak >nul
docker info >nul 2>&1 && goto docker_ready
set /a tries+=1
if %tries% lss 36 goto wait_docker
echo Docker did not start within 3 minutes. Open Docker Desktop, wait for "Engine running", then run this file again.
pause
exit /b 1

:docker_ready
echo Docker is running. Starting the local database...
rem 2. Start the database containers and make sure the demo accounts exist.
call npm run bridge:local -- --setup-only
if errorlevel 1 (
  echo Database setup failed. See the messages above.
  pause
  exit /b 1
)

rem 3. The web app (with Gemini drafts from .env.local) and the worker, each in its own window.
start "CampusBridge web - http://localhost:3011" cmd /k node .data\local-supabase\demo.cjs
start "CampusBridge worker - scheduler, Telegram, email" cmd /k npm run bridge:worker
echo.
echo CampusBridge is starting. Open http://localhost:3011/login in about a minute.
echo Keep the two new windows open. Close them to stop the app.
timeout /t 10 >nul
