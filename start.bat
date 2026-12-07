@echo off
title Beeline Billing
cd /d "%~dp0backend"
set "FIND=%SystemRoot%\System32\find.exe"
set "CURL=%SystemRoot%\System32\curl.exe"

where java >nul 2>nul || (echo [!] Java not found. Install Java 21+ and try again. & pause & exit /b 1)

netstat -ano | "%FIND%" ":8080 " | "%FIND%" "LISTENING" >nul && (
  echo [!] Port 8080 is busy. Maybe the server is already running:
  echo     http://localhost:8080
  start "" http://localhost:8080
  pause
  exit /b 0
)

if not exist "target\beeline-billing.jar" (
  echo Building server, first time takes 1-2 minutes...
  call mvnw.cmd -q package -DskipTests
  if errorlevel 1 (echo [!] Build failed & pause & exit /b 1)
)

echo Starting server...
start "Beeline Billing server" /b java -jar "target\beeline-billing.jar"

set /a tries=0
:wait
set /a tries+=1
if %tries% gtr 90 (echo [!] Server did not start in 90 seconds. See messages above. & pause & exit /b 1)
timeout /t 1 /nobreak >nul
"%CURL%" -s http://localhost:8080/api/health | "%FIND%" "ok" >nul
if errorlevel 1 goto wait

echo.
echo  ==============================================
echo   Beeline Billing is running: http://localhost:8080
echo   Demo account: 87001234567 / Ayazhan2026
echo   To stop the server, close this window.
echo  ==============================================
echo.
start "" http://localhost:8080
pause >nul
