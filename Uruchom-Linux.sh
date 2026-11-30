#!/bin/bash
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Nie znaleziono Node.js. Zainstaluj wersję LTS ze strony https://nodejs.org i uruchom ten plik ponownie."
  xdg-open "https://nodejs.org" >/dev/null 2>&1
  read -r -p "Naciśnij Enter, aby zamknąć..."
  exit 1
fi
if [ ! -d node_modules ]; then
  echo "Pierwsze uruchomienie: instaluję potrzebne pakiety, to potrwa chwilę..."
  npm install --omit=dev || { read -r -p "Instalacja nie powiodła się. Enter, aby zamknąć..."; exit 1; }
fi
OPEN_BROWSER=1 node server.js
