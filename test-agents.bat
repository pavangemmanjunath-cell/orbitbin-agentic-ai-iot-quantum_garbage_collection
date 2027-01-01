@echo off
rem OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
rem Checks every agent with a real AI model, in a hidden Chrome window, as a visitor would.
rem   test-agents.bat                 the sites on this computer
rem   test-agents.bat live            the public sites in deploy.vercel.json
rem Your key is read from a file OUTSIDE this folder, typed into a throw-away browser profile,
rem saved there only encrypted, never printed, and deleted with the profile at the end.
rem Set ORBITBIN_KEY_FILE to skip the question. Use a key with a spending limit.
rem Other providers: add  --provider openai --model gpt-4.1-mini  (or openrouter, otari) after the command below.
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js 22 or newer is needed. & pause & exit /b 1)
set "KEYFILE=%ORBITBIN_KEY_FILE%"
if "%KEYFILE%"=="" set /p "KEYFILE=Path to a text file with your AI key (outside this folder): "
if "%KEYFILE%"=="" (echo No key file given. & exit /b 1)
if /i "%~1"=="live" (
  node tools\test_agents.mjs --live --key-file "%KEYFILE%"
  goto done
)
if not exist "frontend\node_modules" call npm ci --prefix frontend || exit /b 1
call node tools\build.mjs || exit /b 1
start "OrbitBin test server" /min node vendor\agentify\scripts\serve_site.mjs dist --port 8080
timeout /t 2 /nobreak >nul
node tools\test_agents.mjs --url http://localhost:8080/ --key-file "%KEYFILE%"
set CODE=%ERRORLEVEL%
taskkill /fi "WINDOWTITLE eq OrbitBin test server*" /t /f >nul 2>nul
exit /b %CODE%
:done
pause
