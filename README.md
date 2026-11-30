# EdEx Up

EdEx Academy o'quv markazi uchun LMS + CRM: o'qitish, davomat, to'lovlar, buxgalteriya, coin tizimi va coin do'kon.

- `apps/api` — backend (Express, Prisma, PostgreSQL)
- `apps/web` — web panel: admin, ustoz, o'quvchi (Next.js, PWA)
- `apps/mentor` — EdEx Up Mentor, ustoz ilovasi (Expo)
- `packages/*` — baza, umumiy sxemalar va sozlamalar

Holat va qolgan ishlar: [HOLAT.md](HOLAT.md). Loyiha qoidalari: [CLAUDE.md](CLAUDE.md).

## Ishga tushirish

```bash
cp .env.example .env
pnpm install
pnpm db:up
pnpm db:migrate
pnpm db:seed
pnpm dev
```
