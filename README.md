# meta-budget-flow

Savdo / ERP tizimi (TanStack Start + React 19 + Supabase + Tailwind v4). Loyiha endi Lovable'ga bog'liq emas: oddiy Vite konfiguratsiyasi, o'z auth va xatolik oqimi bilan ishlaydi.

## Development

```sh
bun install        # yoki npm i
cp .env.example .env   # Supabase qiymatlarini kiriting
bun run dev        # http://localhost:8080
bun run test
bun run build
```

## Environment

Brauzer (build vaqtida): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`.

Server (hosting env): `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN` (ixtiyoriy, owner paneldan ham saqlanadi), `APP_URL` (jamoat URL, Telegram webhook uchun), `CRON_SECRET` (`/api/public/telegram/cron` uchun `Authorization: Bearer ...`), `DATABASE_URL` (faqat `drizzle-kit` uchun).

## Deploy

`bun run build` Nitro bilan quriladi. Standart preset — Node server (`node .output/server/index.mjs`). Boshqa platforma uchun: `NITRO_PRESET=cloudflare-module bun run build` (yoki `vercel`, `netlify`).

Cron: har kuni 03:30 UTC (kunlik PDF) va 05:00 UTC (filial vitrinasi) `GET/POST /api/public/telegram/cron` ni `CRON_SECRET` bilan chaqiring (masalan, hosting cron'i yoki GitHub Actions).

## Docs

Arxitektura qoidalari: `AGENTS.md`. Loyiha yo'l xaritasi: `roadmap.md`, `docs/`.
