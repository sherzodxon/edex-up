#!/usr/bin/env bash
# Zaxirani tiklash: BO'SH bazaga (yangi Neon branch yoki lokal baza). Mavjud prod bazani ustidan yozmaydi.
# Ishlatish: DATABASE_URL='postgresql://...yangi-baza' scripts/db-restore.sh backups/edexup-....dump
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL kerak — tiklanadigan bo‘sh baza}"
file="${1:?zaxira fayli kerak}"
[ -f "$file" ] || { echo "Fayl topilmadi: $file"; exit 1; }

url="$DATABASE_URL"
durl="${url//localhost/host.docker.internal}"; durl="${durl//127.0.0.1/host.docker.internal}"
# pg_restore versiyasi maqsad server versiyasiga mos bo'lsin (yangisi eski serverda SET xatosini beradi)
if [ -z "${PG_IMAGE:-}" ] && ! command -v pg_restore >/dev/null; then
  major=$(docker run --rm -e PGURL="$durl" postgres:17 sh -c 'psql "$PGURL" -tAc "show server_version_num"' | tr -dc 0-9)
  PG_IMAGE="postgres:${major:0:2}"
fi
img="${PG_IMAGE:-postgres:17}"
# psql/pg_restore lokal bo'lmasa — Docker (manzil env orqali, buyruq qatorida ko'rinmaydi)
count_tables() {
  local q="select count(*) from information_schema.tables where table_schema='public'"
  if command -v psql >/dev/null; then psql "$url" -tAc "$q"
  else docker run --rm -e PGURL="$durl" -e Q="$q" "$img" sh -c 'psql "$PGURL" -tAc "$Q"'; fi
}
restore() {
  if command -v pg_restore >/dev/null; then pg_restore --no-owner --no-privileges --exit-on-error --dbname="$url" <"$file"
  else docker run --rm -i -e PGURL="$durl" "$img" sh -c 'pg_restore --no-owner --no-privileges --exit-on-error --dbname="$PGURL"' <"$file"; fi
}

tables="$(count_tables)"
tables="${tables//[^0-9]/}"
if [ "${tables:-x}" != "0" ]; then
  echo "To'xtatildi: baza bo'sh emas yoki ulanib bo'lmadi (jadvallar: ${tables:-?}). Tiklash faqat bo'sh bazaga."
  exit 1
fi
restore
echo "Tiklandi."
