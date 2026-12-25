# Step 0 — Foundation

**2026-12-25 · Complete locally.** Next.js runs with or without a database for the placeholder pages. A successful health check requires PostgreSQL. No managed database credentials or Vercel deployment were available for verification.

## Implemented

- Strict TypeScript, App Router, Tailwind through Turbopack, local shadcn/ui Card, Lucide icons, ESLint, Vitest and a locked npm dependency tree. Vazirmatn 400/700 WOFF2 files and their OFL license are in `src/app/fonts/`. All browser assets come from the app origin.
- `src/proxy.ts` and next-intl route `/` to `/fa` (RTL) and support `/en` (LTR). Both languages have matching `common`, `nav`, `home`, `auth`, `tournaments`, `registration`, `wallet`, `panel`, and `errors` message files. The language switch preserves the path and query and loads the new document to apply direction and theme together.
- Eight placeholders per locale: home, `/tournaments`, `/login`, `/signup`, `/profile`, `/wallet`, `/demo-guide`, `/blog`. The working name is **میدان شطرنج / Chess Arena**. Home shows today's date in Tehran. The `(site)` group keeps the loading boundary separate from the localized catch-all so unknown pages return HTTP 404. Page errors offer a localized retry action.
- Responsive header, desktop links, fixed mobile navigation with safe-area padding, footer, demo notice, skip link, focus styles and reduced motion. Green is the default; set `palette` in `src/lib/theme.ts` to `"navy"` to change it. A synchronous head script follows the system theme until the user saves `light` or `dark` in local storage (`theme`).
- The calendar defaults to Jalali in Persian and Gregorian in English. A manual selection persists across languages in the `cal` cookie for one year. Native `Intl` formats dates and times in `Asia/Tehran`. Relative dates use Tehran day boundaries and switch to full dates at seven days. The number helpers preserve leading zeros in identifiers. Money helpers reject unsafe integers, fractions and conversions that would require rounding to a whole Toman.
- Prisma client reuse in development, `Role` and four indexed models (`User`, `Session`, `Province`, `City`), timezone-aware timestamps, migration `20261224234119_foundation`, and a deliberately empty seed. `GET /api/health` executes `SELECT 1` with uncached responses: `200 {"ok":true}` or `503 {"ok":false}` without connection details.

## Setup and commands

Section 16 of `PROJECT_BRIEF.md` overrides the Docker Compose request. Target Vercel and managed PostgreSQL 16 (Neon or Supabase). Run migrations and the seed from the developer machine. No Docker, Caddy, VPS, request-time migration or scheduled job is included.

Use Node 24 LTS. In PowerShell, from the project root on a fresh checkout:

```powershell
npm.cmd ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Set these values in the ignored `.env` and configure the corresponding variables in Vercel. Never commit credentials.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Pooled PostgreSQL URL for the application. Use the provider's SSL and pooling parameters; start with `connection_limit=1`. |
| `DIRECT_URL` | Direct PostgreSQL URL for Prisma Migrate, pointing to the same database and schema. |
| `APP_URL` | Local app origin during development, e.g. `http://127.0.0.1:3100`; `https://<project>.vercel.app` in deployment. Reserved for later callbacks. |
| `NEXT_PUBLIC_DEMO` | `true` to show the demo banner. Set before building; rebuild after changes. |

```powershell
npx.cmd prisma generate
npx.cmd prisma validate
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev -- --hostname 127.0.0.1 --port 3100
```

`db:migrate` applies committed migrations with `prisma migrate deploy`. The first migration was authored on a disposable development database with `npx.cmd prisma migrate dev --name foundation --skip-seed`. `db:seed` runs `node prisma/seed.ts`; there are no demo accounts in this step. For a UI-only preview, set `NEXT_PUBLIC_DEMO=true` and skip validation, migration and seed until connection strings are available.

Stop the development server before starting production on the same port. Run these checks from the root:

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd start -- --hostname 127.0.0.1 --port 3100
```

In a second terminal: `curl.exe -i http://127.0.0.1:3100/api/health`. On macOS/Linux use `npm`, `npx`, `curl` and `cp -n .env.example .env`. The npm lifecycle hooks run `next typegen` before typechecking and `prisma generate` before building. They work with Windows PowerShell and keep the generated client current on Vercel.

## Verification

- `npm run lint`, `npm run typecheck`, `npm test` (14 tests in 3 files), `npm run build` and `npx prisma validate` passed. Tests include Tehran midnight, Nowruz, leap dates, locale/calendar combinations, mixed digits, integer conversion and overflow. `npm audit` reported zero vulnerabilities at verification time. The production build also passed without `.env`.
- Applied the migration to an isolated local PostgreSQL 16.16 instance. Reapplying found no pending migrations. After seeding, all four application tables had zero rows. The production health endpoint returned 200 with PostgreSQL running and 503 after shutdown. Temporary database files and credentials were removed after the checks.
- Production HTTP checks: `/` redirected to `/fa` (307), all 16 localized page URLs returned 200, and unknown paths returned 404 in both languages. Browser checks covered calendar changes, system theme on first visit, dark theme after reload and language changes, query preservation, active navigation, localized 404s, the demo notice and both local font weights. No external origin appeared in the app's resource requests.
- At 360, 640, 1024 and 1280 CSS pixels in both languages, the production home page had no horizontal overflow. Visible header, navigation and footer controls measured at least 44 × 44 CSS pixels. Desktop navigation appeared at 1024 px.

### Manual acceptance checklist

1. In a fresh browser profile, open `/`, then `/en`. Check direction, default calendar, digits, demo banner and system theme. Toggle calendar and theme, reload and verify persistence.
2. Switch languages on `/fa/tournaments?sample=1` and confirm `/en/tournaments?sample=1`. Check navigation, active links, keyboard focus, skip link and the localized 404 home link.
3. Check a physical phone's safe area and desktop layout in both themes. Confirm the local fonts and same-origin assets in the Network panel. For a palette review, change the single palette constant and revert it after testing.
4. With managed credentials configured, run the migration and seed once, then verify `/api/health` locally and after Vercel deployment. Test the public link from Iran on the intended devices.

## Installed versions and limits

Verified on Node **24.19.0**, npm **11.17.0**. Exact direct dependency pins are in `package.json`; transitive versions are in `package-lock.json`.

| Group | Versions |
| --- | --- |
| Framework | `next` 16.5.3, `react` 19.3.1, `react-dom` 19.3.1, `next-intl` 4.17.5 |
| UI | `tailwindcss` 4.3.5, `@tailwindcss/turbopack` 4.3.5, `lucide-react` 1.96.0, `vazirmatn` 33.0.3, `cn` 0.5.2; shadcn/ui Card adapted from `new-york-v4` as local source |
| Data and forms | `prisma` 6.19.3, `@prisma/client` 6.19.3, `zod` 4.6.7, `react-hook-form` 7.94.0 |
| Tooling | `typescript` 5.9.3, `vitest` 5.1.2, `eslint` 9.39.5, `eslint-config-next` 16.5.3, `@types/node` 24.19.5, `@types/react` 19.3.4, `@types/react-dom` 19.3.0 |

Prisma 6 supports the required schema-level `directUrl`. Scoped `@prisma/config` overrides pin `deepmerge-ts` 8.0.3 and `effect` 3.22.6 to address audit findings. ESLint 9 is deprecated upstream and retained for plugin compatibility. Recheck these choices on the next dependency upgrade.

Only Step 0 is implemented. Authentication, real forms, profile editing, tournament data, registrations, payments, wallet operations, file storage, PWA installation and demo content are deferred. Managed PostgreSQL pooling, Vercel deployment, access from Iran and physical-device behavior remain unverified.
