@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node.js 18.18 or newer first.
  echo https://nodejs.org/
  pause
  exit /b 1
)
node --version
echo.
echo Checking Mood to Music files...
npm.cmd run check
if errorlevel 1 (
  echo.
  echo The project check failed. Please keep this window open and share the error.
  pause
  exit /b 1
)
echo.
echo Starting Mood to Music...
echo Open http://localhost:3000 in your browser after the server starts.
echo Press Ctrl+C in this window to stop the server.
echo.
npm.cmd run dev
pause
