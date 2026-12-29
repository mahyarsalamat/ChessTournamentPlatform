# tchess — Chess Tournament Platform

**tchess** is a bilingual (Persian default, English second) web app where chess
players in Iran find national tournaments, register, and pay entry fees online. Organizers publish
tournaments with sections, entry-fee rules, dormitories and uploaded documents; the platform admin
manages users, commission and money reports. Payments use the configured payment provider, SMS/email
verification is disabled by default, and everything is served from the app's own origin so it
works without a VPN (self-hosted Vazirmatn fonts, no CDN). The home page ends with a playable daily
chess puzzle above the footer.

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

Open `http://127.0.0.1:3100` (redirects to `/fa`).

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
| `NEXT_PUBLIC_DEMO` | Legacy flag kept for compatibility; when `true`, allows the data-reset CLI guard. Baked in at build time. |
| `REQUIRE_VERIFICATION` | Set to `true` to require contact verification during sign-up. Defaults to `false`. |
| `PAYMENT_PROVIDER`, `ZARINPAL_BASE_URL`, `ZARINPAL_MERCHANT_ID` | Payment backend provider and ZarinPal credentials. Use `fake` for local verification; keep the ZarinPal host on its test environment until production approval. |
| `STORAGE_PROVIDER` | `local` (default) or `vercel-blob`. |
| `UPLOAD_DIR` | Local upload directory (default `uploads`). |
| `BLOB_READ_WRITE_TOKEN`, `BLOB_ACCESS` | Vercel Blob token and access mode (`public`/`private`). |

## Seeded accounts

All seeded accounts share the password defined in `src/lib/demo-accounts.ts` (also printed by the
seed):

| Username | Role | Notes |
| --- | --- | --- |
| `admin_demo` | ADMIN | Full admin panel. |
| `organizer_demo` | ORGANIZER | Organizer panel; owns the seeded tournaments of the first organizer profile. |
| `organizer_ala`, `organizer_pars` | ORGANIZER | Two more seeded organizer profiles. |
| `player_demo` | PLAYER | Partly filled sample profile and a wallet with 500,000 Toman. |

The seed also loads five simple daily puzzles from `seed-assets/daily-puzzles-sample.pgn`, scheduled
on consecutive days starting at the next 00:00 Asia/Tehran. The public demo-guide page is disabled
(`notFound`); the puzzle is part of the playground home page and the admin flow is at
`/panel/admin/puzzles`.

Create or update a real administrator account with `ADMIN_USERNAME` and `ADMIN_PASSWORD` (at least
10 characters): `npm run admin:create`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Next.js development server. |
| `npm run lint` | ESLint with zero warnings allowed. |
| `npm run typecheck` | Generate Next route types and run TypeScript. |
| `npm test` | Run the Vitest suite. |
| `npm run build` / `npm start` | Production build / server. |
| `npm run db:migrate` | Apply migrations (`prisma migrate deploy`). |
| `npm run db:seed` | Idempotently load provinces, cities, seeded accounts, tournaments, files, registrations, ledger rows, featured items, sample blog posts and five sample daily puzzles. |
| `npm run db:reset-demo` | Clear user-generated data, re-run the seed and prune unreferenced uploads. Requires `NEXT_PUBLIC_DEMO=true`. |
| `npm run admin:create` | Create or update an ADMIN account from `ADMIN_USERNAME` and `ADMIN_PASSWORD` (at least 10 characters). |
| `npm run check:messages` | Compare Persian and English message keys; fails on any missing key. |
| `npm run icons:generate` | Regenerate the PWA icons in `public/icons/` from the app logo SVG (uses a local installed Chrome/Edge). |
| `npm run crawl:links` | Fetch `/sitemap.xml` from `BASE_URL` and report any non-200 URL. |
| `bash scripts/smoke.sh` | HTTP smoke check of health, home, tournaments and one tournament page. |

No server process runs migrations or the seed at request time.

## What's implemented

- **Public pages:** home, tournament list with filters/sorting, tournament details with sections,
  fee rules, dormitories, documents and top finishers, public organizer profiles, and a bilingual
  blog (list with category filter and pagination, post pages with sanitized Markdown).
- **Featured strip:** a slowly scrolling marquee (horizontal snap row on touch/reduced motion) of
  admin-curated featured/promoted/top-level tournaments on the home and tournament list pages,
  with click tracking, plus the "Featured" label on tournament cards.
- **Daily chess puzzle:** a playable puzzle on the home page above the footer inside `#puzzle-slot`
  (hidden when no puzzle exists), with drag/click moves, legal-move dots, promotion choice, animated
  opponent replies, a text UCI move input, hints (highlights the piece to move and counts as a hint),
  try-again feedback, mistakes/hints counters, solved count, and a countdown to the next puzzle.
  Puzzles are PGN games (optional FEN/SetUp); moves are checked on the server and the solution never
  reaches the browser. Anonymous progress is stored per httpOnly visitor cookie. Scheduling is computed
  on read: the latest active puzzle wins, days switch at 00:00 Asia/Tehran, and after the last window
  it loops back to the first puzzle. The board container is always `dir="ltr"` and uses self-hosted
  Chessground CSS and theme tokens in light/dark.
- **PWA:** web app manifest, generated icons, a hand-written service worker that precaches the
  offline page and static assets, caches anonymous public pages network-first and never caches
  auth/payment/wallet/panel/API traffic, plus an install prompt and iOS Safari hint.
- **Accounts:** two-step sign-up (Iranian mobile or email, contact uniqueness check, signed 15-minute
  cookie, no verification codes unless `REQUIRE_VERIFICATION` is enabled), login with database-backed
  rate limiting, optional profile (identity, chess, location, preferences) with the national ID
  checksum-validated, encrypted and masked.
- **Organizer panel:** tournament CRUD with publish validation, section/fee-rule capacity floors,
  file uploads through shared validation, registrations table with totals and BOM CSV export, and
  organizer profile + logo editing.
- **Admin panel:** users and roles (granting organizer creates a profile), commission settings,
  tournament management, featured strip management (kind, display window, order, click counts),
  blog management (draft/published, future scheduling, cover uploads, Markdown with live preview),
  daily puzzle management (`/panel/admin/puzzles`: `.pgn` upload up to 2 MB with accepted/rejected
  report, schedule/duration editing in Tehran time, reorder, preview, delete, and a warning when fewer
  than 3 upcoming puzzles remain), registration cancel/refund to wallet, money report with ledger CSV,
  manual wallet adjustments, and audit log.
- **SEO:** `sitemap.xml` (static pages, published tournaments, organizers and published blog posts
  per locale) and `robots.txt` (private areas disallowed).
- **Money rules:** integer Toman everywhere; commission applies to the entry fee only; refunds and
  adjustments run in transactions with audit entries.

## Puzzle assets and licenses

All board CSS and piece images are self-hosted from the app origin under `src/app/chessground/`:

- **chessground** 9.2.1 — GPL-3.0-or-later (GNU GPL v3). Base CSS (`chessground.base.css`) and the
  **cburnett** piece set (`chessground.cburnett.css`, 12 pieces by Colin M.L. Burnett; piece artwork
  dual-licensed GPL-2.0-or-later / CC BY-SA 3.0) are copied from the package and shipped from our origin.
- **chess.js** 1.4.0 — BSD-2-Clause (move validation and game rules).
- **@mliebelt/pgn-parser** 1.6.0 — Apache-2.0 (multi-game PGN parsing during admin import).

## Current limitations

- SMS/email verification and password recovery are disabled by default; verification interfaces are
  present but not invoked unless `REQUIRE_VERIFICATION` is enabled.
- Production payment gateway credentials require provider approval; local verification uses the
  configured `fake` provider and ZarinPal uses its test host until approved.
- Automatic chess-results reading (top finishers are entered manually), personalized
  recommendations, subscriptions and push notifications.
- Daily puzzles are managed as PGN imports plus per-puzzle schedule edits; there is no puzzle editor
  or admin UI for the batch default duration (defaults to one day, editable in `PuzzleSettings`).

## Further documentation

- `PROJECT_BRIEF.md` — product scope, data model, business rules and the Vercel amendment.
- `PROGRESS.md` — per-step record of what was done, decisions, verification and known issues.
- `DEPLOY_VERCEL.md` — Vercel, managed PostgreSQL and Blob deployment guide.
