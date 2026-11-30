@echo off
chcp 65001 >nul
title Planer Kariery Zdalnej
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Nie znaleziono Node.js. Zainstaluj wersje LTS ze strony https://nodejs.org i uruchom ten plik ponownie.
  start "" "https://nodejs.org"
  pause
  exit /b 1
)
if not exist "node_modules" (
  echo Pierwsze uruchomienie: instaluje potrzebne pakiety, to potrwa chwile...
  call npm install --omit=dev
  if errorlevel 1 ( echo Instalacja nie powiodla sie. & pause & exit /b 1 )
)
set OPEN_BROWSER=1
node server.js
pause
