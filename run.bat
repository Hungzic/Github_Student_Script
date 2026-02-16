@echo off
title Simple Application GHS

REM Check if Node.js is installed
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo node js not found
    pause
    exit /b
)

echo Starting Simple Application GHS...
echo Installing dependencies...
call npm i
echo.
node index.js
pause
