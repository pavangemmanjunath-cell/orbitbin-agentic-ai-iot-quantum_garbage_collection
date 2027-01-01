@echo off
rem OrbitBin. Copyright (c) 2027 Pavan Manjunath. All rights reserved.
rem Publishes the three sites as three Vercel projects (addresses in deploy.vercel.json).
rem Once per computer:  npm install -g vercel   and   vercel login
rem A secret scan runs first. If it finds anything that looks like a key, nothing is published.
rem Optional: set ORBITBIN_KEY_FILE to also make sure that exact key is in no published file.
setlocal
cd /d "%~dp0"
where vercel >nul 2>nul || (echo Install the Vercel tool first: npm install -g vercel, then: vercel login & pause & exit /b 1)
if not exist "frontend\node_modules" call npm ci --prefix frontend || exit /b 1
call npm test || (echo Tests failed. Nothing was published. & pause & exit /b 1)
if "%ORBITBIN_KEY_FILE%"=="" (
  node tools\deploy_vercel.mjs --deploy
) else (
  node tools\deploy_vercel.mjs --deploy --key-file "%ORBITBIN_KEY_FILE%"
)
pause
