@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
 echo Install Node.js from https://nodejs.org/ and run this again.
 pause
 exit /b 1
)
echo Keep this window open for your friends. Use only on trusted Wi-Fi.
node multiplayer.cjs
pause
