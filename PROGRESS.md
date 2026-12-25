# Step 1 — Vercel deployment variant

**2026-12-25 · Implemented locally.** The Step 0 app is prepared for a Vercel deployment from GitHub with an external PostgreSQL database and a temporary server-side ZarinPal sandbox connectivity probe. No Vercel project, managed database, or Iranian-network acceptance test was available in this workspace.

## Implemented

- Prisma uses `DATABASE_URL` for the pooled application connection and `DIRECT_URL` for direct Prisma migration access. `postinstall` runs `prisma generate`; the Vercel build does not run migrations.
- `.env.example` documents every Step 1 variable with a comment: `DATABASE_URL`, `DIRECT_URL`, `APP_URL`, `NEXT_PUBLIC_DEMO`, `NATIONAL_ID_KEY`, `SESSION_SECRET`, `PAYMENT_PROVIDER`, `ZARINPAL_BASE_URL`, `ZARINPAL_MERCHANT_ID`, `STORAGE_PROVIDER`, `BLOB_READ_WRITE_TOKEN`, and `DEV_TEST_SECRET`.
- Added temporary `GET /api/dev/zarinpal-test?secret=<DEV_TEST_SECRET>`. With the correct secret it sends a server-side ZarinPal v4 request using a fresh random UUID as `merchant_id`, amount `10000`, currency `IRR`, a description, and an `APP_URL` callback. Its JSON response contains only `httpStatus`, `code`, and `authorityStartsWithS`; the merchant ID is never returned or logged. Step 7 removes this route.
- `/api/health` uses a dynamic Node.js route and executes `SELECT 1`, returning `200 {"ok":true}` only when the database is reachable and `503 {"ok":false}` otherwise.
- Added `DEPLOY_VERCEL.md`, a numbered copy-paste deployment guide covering GitHub, managed PostgreSQL, Vercel, environment variables, Blob setup, first deployment, local production migration/seed, the test route, smoke testing, and Iranian-network checks.
- Added `scripts/smoke.sh`, which accepts `BASE_URL` as an environment variable or argument and requires HTTP 200 on `/api/health`, `/fa`, and `/en` plus `{"ok":true}` on health. Git keeps the script's LF endings on Windows.

## Intentionally not done

- No later-step features were added. Authentication, tournament data, registrations, payment finalization, wallet operations, Vercel Blob implementation, and demo seed content remain deferred.
- The temporary ZarinPal probe remains by explicit Step 1 instruction and must be removed in Step 7.
- No managed database or Vercel deployment was created from this workspace, so the ZarinPal authority result and access from Iranian networks remain unverified.

## Setup and commands

Use Node 24. Set local values in the ignored `.env` after copying the example. Never commit credentials. For production deployment, follow `DEPLOY_VERCEL.md`, including its separate local migration and seed commands using the production `DIRECT_URL`.

```powershell
npm.cmd ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
# Fill in .env before continuing.
npx.cmd prisma validate
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

The Vercel build runs `npm run build`, which generates Prisma and builds Next.js. Run `npm run db:migrate` (`prisma migrate deploy`) and then `npm run db:seed` only from the developer machine.

For the deployed smoke check:

```bash
export BASE_URL='https://YOUR-PROJECT.vercel.app'
bash scripts/smoke.sh
read -rsp 'DEV_TEST_SECRET: ' DEV_TEST_SECRET; echo
curl -sS --get --data-urlencode "secret=$DEV_TEST_SECRET" "$BASE_URL/api/dev/zarinpal-test"
unset DEV_TEST_SECRET
```

If the deployed probe returns `authorityStartsWithS: false`, stop and report the three response fields to the project owner. Keep the secret and full request URL private.

## Environment variables added/documented

`DATABASE_URL`, `DIRECT_URL`, `APP_URL`, `NEXT_PUBLIC_DEMO`, `NATIONAL_ID_KEY`, `SESSION_SECRET`, `PAYMENT_PROVIDER`, `ZARINPAL_BASE_URL`, `ZARINPAL_MERCHANT_ID`, `STORAGE_PROVIDER`, `BLOB_READ_WRITE_TOKEN`, and `DEV_TEST_SECRET` are all documented in `.env.example` and the deployment guide.

## Verification

- `npm.cmd run lint` passed with zero warnings.
- `npm.cmd run typecheck` passed after `next typegen` generated the current route types.
- `npm.cmd test` passed: 17 tests in 4 files. Mocked gateway tests cover the secret guard, outgoing POST fields, fresh UUIDs, limited response fields, gateway errors, non-JSON responses and network failures.
- `npm.cmd run postinstall` generated Prisma Client and `node --env-file=.env.example node_modules/prisma/build/index.js validate` passed.
- `npm.cmd run build` passed. The first attempt was blocked by a Windows Prisma query-engine file lock held by existing local dev processes; those processes were stopped and the build was rerun successfully.
- On disposable local PostgreSQL 16.16, `npm.cmd run db:migrate` applied the foundation migration with only `DIRECT_URL` reachable. `npm.cmd run db:seed` succeeded. With only `DATABASE_URL` reachable, `BASE_URL=http://127.0.0.1:3311/ bash scripts/smoke.sh` passed against the production build. The probe without a secret returned 401. After PostgreSQL stopped, health returned 503 and the smoke script exited 1 as expected. The temporary cluster was removed.
- Human checks still required: valid HTTPS on `/fa` and `/en`, managed database-backed `{"ok":true}` from `/api/health`, `authorityStartsWithS: true` from the temporary Vercel route, and successful access on Iranian mobile data plus another Iranian network. This checkout has no Git remote configured.

## Known issues and decisions

- Step 1's requested probe uses a newly generated UUID for the gateway request's `merchant_id`, so `ZARINPAL_MERCHANT_ID` is documented for the later normal provider flow but is not used by this temporary probe.
- Leave `DEV_TEST_SECRET` empty to disable the probe. Its URL contains the secret and may appear in access logs. Remove the secret and redeploy after testing. No callback handler or payment flow is included.
- The seed is still intentionally empty from Step 0. The guide tells the operator to run it after migrations so the later seed can be added without changing the deployment procedure.
- No new dependency was added. The existing `zod` dependency validates the probe query and the gateway response.

## Installed versions

Node **24.19.0**, npm **11.17.0**. Existing exact dependency pins remain unchanged: Next.js **16.5.3**, React **19.3.1**, next-intl **4.17.5**, Prisma and `@prisma/client` **6.19.3**, TypeScript **5.9.3**, Vitest **5.1.2**, ESLint **9.39.5**, Tailwind CSS **4.3.5**, and Zod **4.6.7**.

---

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
