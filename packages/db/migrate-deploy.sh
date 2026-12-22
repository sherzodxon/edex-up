#!/bin/sh
# Neon pooler (pgbouncer) orqali prisma'ning advisory qulfi osilib qoladi (P1002) —
# migratsiya to'g'ridan-to'g'ri ulanadi: host nomidan "-pooler" olinadi. Boshqa bazalarga ta'sir qilmaydi.
DATABASE_URL=$(printf '%s' "$DATABASE_URL" | sed 's/-pooler\././')
export DATABASE_URL
exec prisma migrate deploy
