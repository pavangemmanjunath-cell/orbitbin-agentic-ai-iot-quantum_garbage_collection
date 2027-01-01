@echo off
rem OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
rem Starts OrbitBin on this computer: the back end (Python server) and the front end (the three agent sites).
rem   start-orbitbin.bat          back end + front end at http://localhost:8080 (Node.js and Python)
rem   start-orbitbin.bat static   front end only, no server: each browser keeps its own demo world (Node.js only)
rem Another port: run "set PORT=8090" first. Set ORBITBIN_NO_BROWSER=1 to not open the browser.
rem No AI key is needed to start. Add your own key, encrypted, under "Your AI key" on the home page.
setlocal
cd /d "%~dp0"
if "%PORT%"=="" set PORT=8080
where node >nul 2>nul || (echo Node.js 22 or newer is needed. Get it from https://nodejs.org & pause & exit /b 1)
if not exist "frontend\node_modules" (
  echo Installing the page libraries, once...
  call npm ci --prefix frontend || goto fail
)
echo Building the front end: the city site, the yards site and the GreenLane site...
call node tools\build.mjs --base http://localhost:%PORT% || goto fail
if /i "%~1"=="static" goto static
where python >nul 2>nul || (echo Python 3.11 or newer was not found, so the front end starts alone. Get Python from https://www.python.org for the server. & goto static)
echo Installing the server libraries, if needed...
python -m pip install -q -r backend\requirements.txt || goto fail
echo.
echo OrbitBin runs at http://localhost:%PORT%
echo   City site:      http://localhost:%PORT%/
echo   Yards site:     http://localhost:%PORT%/energy/
echo   GreenLane site: http://localhost:%PORT%/hauler/
echo   Server API:     http://localhost:%PORT%/api/docs    MCP: http://localhost:%PORT%/mcp
echo The first start prints a password for each demo account below. Write them down: they are shown once.
echo Close this window to stop it.
if not defined ORBITBIN_NO_BROWSER start "" cmd /c "timeout /t 4 /nobreak >nul & start http://localhost:%PORT%/"
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port %PORT%
goto :eof

:static
echo.
echo OrbitBin (front end only) runs at http://localhost:%PORT%   (yards: /energy/   GreenLane: /hauler/)
echo Close this window to stop it.
if not defined ORBITBIN_NO_BROWSER start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%/"
node vendor\agentify\scripts\serve_site.mjs dist --port %PORT%
goto :eof

:fail
echo.
echo Something went wrong. Read the message above.
pause
exit /b 1
