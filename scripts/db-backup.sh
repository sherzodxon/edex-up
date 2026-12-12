#!/usr/bin/env bash
# Baza zaxirasi: pg_dump (custom format) → backups/edexup-YYYYMMDD-HHMM.dump
# Ishlatish: DATABASE_URL='postgresql://...' scripts/db-backup.sh [papka]
# pg_dump o'rnatilmagan bo'lsa Docker'dagi postgres image (server versiyasiga mos; PG_IMAGE bilan o'zgartiriladi).
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL kerak}"
dir="${1:-backups}"
mkdir -p "$dir"
file="$dir/edexup-$(TZ=Asia/Tashkent date +%Y%m%d-%H%M).dump"

if command -v pg_dump >/dev/null; then
  pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" --file="$file"
else
  url="${DATABASE_URL//localhost/host.docker.internal}"
  url="${url//127.0.0.1/host.docker.internal}"
  # pg_dump versiyasi server versiyasi bilan bir xil (dump formati versiyaga bog'liq)
  if [ -z "${PG_IMAGE:-}" ]; then
    major=$(docker run --rm -e PGURL="$url" postgres:17 sh -c 'psql "$PGURL" -tAc "show server_version_num"' | tr -dc 0-9)
    PG_IMAGE="postgres:${major:0:2}"
  fi
  docker run --rm -e PGURL="$url" "$PG_IMAGE" \
    sh -c 'pg_dump --format=custom --no-owner --no-privileges --dbname="$PGURL"' >"$file"
fi
chmod 600 "$file"
echo "Zaxira: $file ($(du -h "$file" | cut -f1))"
