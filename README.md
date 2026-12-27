# Chess Arena — Chess Tournament Platform

**میدان شطرنج / Chess Arena** is a bilingual (Persian default, English second) web app where chess
players in Iran find national tournaments, register, and pay entry fees online. Organizers publish
tournaments with sections, entry-fee rules, dormitories and uploaded documents; the platform admin
manages users, commission and money reports. This repository is a **university demo**: payments are
simulated, there are no SMS/email codes, and everything is served from the app's own origin so it
works without a VPN (self-hosted Vazirmatn fonts, no CDN).

## Stack

- **Framework:** Next.js (App Router) + React, TypeScript strict
- **UI:** Tailwind CSS, shadcn/ui components copied into the repo, `lucide-react` icons
- **i18n:** next-intl with `/fa` (default, RTL) and `/en` prefixes; Jalali/Gregorian calendar
  preference, dates shown in `Asia/Tehran`, all timestamps stored in UTC
- **Database:** PostgreSQL 16 with Prisma ORM and Prisma Migrate
- **Validation/forms:** zod (shared client/server), react-hook-form
- **Passwords:** Argon2id (`@node-rs/argon2`); sessions are random tokens stored hashed
- **Files:** `StorageProvider` interface — local disk in development, Vercel Blob in production
- **Deployment:** Vercel (Hobby) + managed PostgreSQL (Neon/Supabase free tier). See
  [`DEPLOY_VERCEL.md`](DEPLOY_VERCEL.md).

Exact versions are pinned in `package.json` and recorded in `PROGRESS.md`.

## Run locally

Requirements: Node.js 24 LTS and PostgreSQL 16 (local or a managed instance).

```powershell
npm.cmd ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
# Fill in DATABASE_URL, DIRECT_URL, NATIONAL_ID_KEY and SESSION_SECRET in .env.
npx.cmd prisma validate
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev -- --hostname 127.0.0.1 --port 3100
```

Open `http://127.0.0.1:3100` (redirects to `/fa`). The demo banner is controlled by
`NEXT_PUBLIC_DEMO`, which is baked in at build time — set it before building and rebuild after
changing it.

Production-style check:

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd start -- -H 127.0.0.1 -p 3100
```

## Environment variables

Copy `.env.example` to `.env` and fill in at least the first four. Never commit `.env`.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Pooled PostgreSQL connection used by the running app. |
| `DIRECT_URL` | Direct PostgreSQL connection used by Prisma Migrate (`directUrl`). Migrations and the seed run from a developer machine, never at request time. |
| `NATIONAL_ID_KEY` | 32-byte AES-256-GCM key for national IDs, as 64 hex characters (preferred) or base64. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Never reuse across environments; changing it makes stored national IDs unreadable (treated as empty). |
| `SESSION_SECRET` | Long random secret used to sign the 15-minute sign-up step cookie. Sessions use random tokens stored hashed in the database. |
| `APP_URL` | Public app origin, e.g. `http://127.0.0.1:3100` locally or `https://<project>.vercel.app`. Used for the sitemap. |
| `NEXT_PUBLIC_DEMO` | `true` shows the demo banner and enables the demo-data reset. Baked in at build time. |
| `PAYMENT_PROVIDER`, `ZARINPAL_BASE_URL`, `ZARINPAL_MERCHANT_ID` | Payment backend provider and ZarinPal sandbox credentials. Use `fake` for local/demo verification; keep the ZarinPal host on sandbox until production approval. |
| `STORAGE_PROVIDER` | `local` (default) or `vercel-blob`. |
| `UPLOAD_DIR` | Local upload directory (default `uploads`). |
| `BLOB_READ_WRITE_TOKEN`, `BLOB_ACCESS` | Vercel Blob token and access mode (`public`/`private`). |

## Demo accounts

All accounts share the password defined in `src/lib/demo-accounts.ts` (also printed by the seed and
shown on the public `/demo-guide` page):

| Username | Role | Notes |
| --- | --- | --- |
| `admin_demo` | ADMIN | Full admin panel, including the demo-data reset. |
| `organizer_demo` | ORGANIZER | Organizer panel; owns the seeded tournaments of the first organizer profile. |
| `organizer_ala`, `organizer_pars` | ORGANIZER | Two more seeded organizer profiles. |
| `player_demo` | PLAYER | Partly filled sample profile and a demo wallet with 500,000 Toman. |

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Next.js development server. |
| `npm run lint` | ESLint with zero warnings allowed. |
| `npm run typecheck` | Generate Next route types and run TypeScript. |
| `npm test` | Run the Vitest suite. |
| `npm run build` / `npm start` | Production build / server. |
| `npm run db:migrate` | Apply migrations (`prisma migrate deploy`). |
| `npm run db:seed` | Idempotently load provinces, cities, demo accounts, tournaments, files, registrations and ledger rows. |
| `npm run db:reset-demo` | Clear user-generated data, re-run the seed and prune unreferenced uploads. Requires `NEXT_PUBLIC_DEMO=true`. The admin panel has a button that calls the same function. |
| `npm run check:messages` | Compare Persian and English message keys; fails on any missing key. |
| `npm run crawl:links` | Fetch `/sitemap.xml` from `BASE_URL` and report any non-200 URL. |
| `bash scripts/smoke.sh` | HTTP smoke check of health, home, tournaments, blog, demo guide and one tournament page. |

No server process runs migrations or the seed at request time (except the intentional admin-only
demo reset).

## What's implemented

- **Public pages:** home, tournament list with filters/sorting, tournament details with sections,
  fee rules, dormitories, documents and top finishers, public organizer profiles, demo guide.
- **Accounts:** two-step sign-up (Iranian mobile or email, signed 15-minute cookie, no codes in the
  demo), login with database-backed rate limiting, optional profile (identity, chess, location,
  preferences) with the national ID checksum-validated, encrypted and masked.
- **Organizer panel:** tournament CRUD with publish validation, section/fee-rule capacity floors,
  file uploads through shared validation, registrations table with totals and BOM CSV export, and
  organizer profile + logo editing.
- **Admin panel:** users and roles (granting organizer creates a profile), commission settings,
  tournament management, registration cancel/refund to wallet, money report with ledger CSV, manual
  wallet adjustments, audit log, and demo-data reset.
- **Money rules:** integer Toman everywhere; commission applies to the entry fee only; refunds and
  adjustments run in transactions with audit entries.

## Intentionally not in this demo

- SMS/email codes and password recovery (stub interfaces only).
- Real payments and player-facing wallet top-up/checkout UI; the tournament Register button shows
  an informational notice and seeded registrations demonstrate the organizer/admin flows.
- Automatic chess-results reading (top finishers are entered manually), personalized
  recommendations, subscriptions, push notifications, blog content and PWA install.

## Further documentation

- `PROJECT_BRIEF.md` — product scope, data model, business rules and the Vercel amendment.
- `PROGRESS.md` — per-step record of what was done, decisions, verification and known issues.
- `DEPLOY_VERCEL.md` — Vercel, managed PostgreSQL and Blob deployment guide.
