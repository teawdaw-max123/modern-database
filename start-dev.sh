#!/bin/bash
# Запускает бэкенд (Flask API :5001) и фронтенд (Vite :5173) вместе.
# Останавливается по Ctrl+C.
set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"
export PATH="$ROOT/tools/node/bin:$PATH"

echo "▶ Бэкенд  → http://127.0.0.1:5001"
( cd "$ROOT/backend" && "$ROOT/.venv/bin/python" app.py ) &
BACK=$!

echo "▶ Фронтенд → http://127.0.0.1:5173"
( cd "$ROOT/design/figma_make" && npm run dev -- --host 127.0.0.1 --port 5173 ) &
FRONT=$!

trap "echo; echo 'Останавливаю…'; kill $BACK $FRONT 2>/dev/null" INT TERM
echo "Оба сервера запущены. Открой http://127.0.0.1:5173  (Ctrl+C — стоп)"
wait
