#!/usr/bin/env bash
# Backup diario de la base y de los archivos subidos. Guarda 14 días.
set -euo pipefail
DEST=/opt/rumbo/backups
STAMP=$(date +%F)
mkdir -p "$DEST"
set -a; . /opt/rumbo/backend/.env; set +a
pg_dump "$DATABASE_URL" | gzip > "$DEST/db-$STAMP.sql.gz"
tar -czf "$DEST/media-$STAMP.tar.gz" -C /opt/rumbo/backend media 2>/dev/null || true
find "$DEST" -type f -mtime +14 -delete
echo "$(date -Is) backup ok"
