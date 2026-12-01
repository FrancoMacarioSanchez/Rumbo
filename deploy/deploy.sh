#!/usr/bin/env bash
# Actualiza Rumbo en el VPS: bash /opt/rumbo/deploy/deploy.sh
set -euo pipefail
APP=/opt/rumbo
cd "$APP"

echo "→ git pull"
git pull --ff-only

echo "→ dependencias Python"
cd "$APP/backend"
[ -d .venv ] || python3 -m venv .venv
.venv/bin/pip install -q -r requirements.txt

echo "→ compilar la PWA"
cd "$APP/frontend"
npm ci --no-audit --no-fund
npm run build

echo "→ migraciones y estáticos"
cd "$APP/backend"
.venv/bin/python manage.py migrate --noinput
.venv/bin/python manage.py collectstatic --noinput
.venv/bin/python manage.py check --deploy --fail-level ERROR

echo "→ reiniciar"
sudo systemctl restart rumbo
sleep 2
systemctl is-active rumbo
curl -fsS -o /dev/null -w "landing: %{http_code}\n" -H "Host: enrumbo.com.ar" -H "X-Forwarded-Proto: https" --unix-socket /run/rumbo/gunicorn.sock http://localhost/
echo "✓ listo"
