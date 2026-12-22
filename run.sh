#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PORT="${PORT:-8000}"
HOST="${HOST:-127.0.0.1}"

if ! command -v uv >/dev/null 2>&1; then
  echo "Ошибка: не найден 'uv'. Установите uv: https://docs.astral.sh/uv/getting-started/installation/" >&2
  exit 1
fi

if [ ! -f "$ROOT_DIR/frontend/dist/index.html" ]; then
  echo "Собираем веб-интерфейс (frontend/dist)..."
  if ! command -v npm >/dev/null 2>&1; then
    echo "Ошибка: не найден 'npm' для сборки frontend/dist." >&2
    exit 1
  fi
  (
    cd "$ROOT_DIR/frontend"
    if [ ! -d node_modules ]; then
      npm ci
    fi
    npm run build
  )
fi

echo "Запускаем EXPIM Analytics..."
echo "  Интерфейс: http://${HOST}:${PORT}"
echo "  Swagger:   http://${HOST}:${PORT}/docs"

cd "$ROOT_DIR/backend"
exec uv run uvicorn app.main:app \
  --host "$HOST" \
  --port "$PORT" \
  --timeout-keep-alive 30
