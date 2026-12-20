#!/usr/bin/env bash
set -u

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVER_ROOT="$PROJECT_ROOT/server"
FRONTEND_URL="http://127.0.0.1:5500/index.html"
ADMIN_URL="http://127.0.0.1:5500/admin.html"
BACKEND_PID=""
FRONTEND_PID=""

stop_servers() {
  [[ -n "$BACKEND_PID" ]] && kill "$BACKEND_PID" 2>/dev/null || true
  [[ -n "$FRONTEND_PID" ]] && kill "$FRONTEND_PID" 2>/dev/null || true
}
trap stop_servers EXIT INT TERM

if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
  if [[ -d "$SERVER_ROOT/node_modules" ]]; then
    if [[ -f "$SERVER_ROOT/.env" ]]; then
      (cd "$SERVER_ROOT" && npm run dev) &
      BACKEND_PID=$!
      echo "Backend starting at http://localhost:3000"
    else
      echo "Backend skipped: copy server/.env.example to server/.env and add your Supabase credentials."
    fi
  else
    echo "Backend skipped: install server dependencies with (cd server && npm install)."
  fi
else
  echo "Backend skipped: Node.js and npm are required."
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 is required to serve the frontend."
  exit 1
fi
(cd "$PROJECT_ROOT" && python3 -m http.server 5500 --bind 127.0.0.1) &
FRONTEND_PID=$!

for _ in {1..20}; do
  if curl -fsS -o /dev/null "$FRONTEND_URL"; then break; fi
  sleep 0.25
done

echo "Storefront: $FRONTEND_URL"
echo "Admin login: $ADMIN_URL"
echo "About page: http://127.0.0.1:5500/aboutUs.html"
open -a "Google Chrome" "$FRONTEND_URL" 2>/dev/null || open "$FRONTEND_URL" 2>/dev/null || true
wait
