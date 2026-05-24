#!/bin/zsh

set -e

PROJECT_DIR="/Users/thomaskuhn/Documents/Spillesiden"
URL="http://127.0.0.1:5173/Spillesiden/"

cd "$PROJECT_DIR"

if ! command -v npm >/dev/null 2>&1; then
  echo "npm blev ikke fundet."
  echo "Installer Node.js først, og prøv igen."
  echo
  read "?Tryk Enter for at lukke..."
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "Installerer projektets afhængigheder første gang..."
  npm install
fi

if /usr/sbin/lsof -ti tcp:5173 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "GameDeck-serveren kører allerede."
  open "$URL"
  echo
  read "?Tryk Enter for at lukke dette vindue..."
  exit 0
fi

echo "Starter GameDeck..."
npm run dev -- --host 127.0.0.1 --strictPort &
SERVER_PID=$!

cleanup() {
  kill "$SERVER_PID" >/dev/null 2>&1 || true
}

trap cleanup EXIT INT TERM

echo "Venter på at serveren bliver klar..."
for attempt in {1..30}; do
  if curl -fsS "$URL" >/dev/null 2>&1; then
    break
  fi

  if ! kill -0 "$SERVER_PID" >/dev/null 2>&1; then
    echo
    echo "Serveren stoppede før den blev klar."
    echo "Se fejlbeskeden ovenfor."
    echo
    read "?Tryk Enter for at lukke..."
    exit 1
  fi

  sleep 1
done

if ! curl -fsS "$URL" >/dev/null 2>&1; then
  echo
  echo "Serveren svarede ikke i tide."
  echo "Prøv at lukke dette vindue og dobbeltklikke på genvejen igen."
  echo
  read "?Tryk Enter for at lukke..."
  exit 1
fi

open "$URL"

echo
echo "GameDeck kører på:"
echo "$URL"
echo
echo "Luk dette vindue eller tryk Ctrl+C for at stoppe serveren."

wait "$SERVER_PID"
