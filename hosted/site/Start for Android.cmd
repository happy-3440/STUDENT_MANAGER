@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 22 or newer to run Student Manager. & pause & exit /b 1)
node server.mjs --phone
if errorlevel 1 pause
