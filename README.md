# Chess Arena — Chess Tournament Platform

A bilingual (Persian/English) chess tournament platform built with Next.js App Router, PostgreSQL and Prisma. The working product name is **میدان شطرنج / Chess Arena**. The app targets a Vercel deployment with managed PostgreSQL; see `DEPLOY_VERCEL.md` and section 16 of `PROJECT_BRIEF.md`.

This repository currently contains **Step 0 (foundation)**, **Step 1 (Vercel deployment variant)** and **Step 2 (accounts and profile)**. Tournament catalog, registration, payments, wallet operations, organizer/admin panels, blog, demo guide and the full demo seed content are planned for later steps.

## Requirements

- Node.js 24 LTS (tested on 24.19.0) and npm 11
- PostgreSQL 16 (local development or managed Neon/Supabase)
- PowerShell on Windows; the commands below also work in bash with `npm`/`npx` and `cp -n` instead of the PowerShell copy command

## Quick start

```powershell
npm.cmd ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
# Fill in the values in .env before continuing.
npx.cmd prisma validate
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev -- --hostname 127.0.0.1 --port 3100
```

Open `http://127.0.0.1:3100` (redirects to `/fa`). The demo banner is controlled by `NEXT_PUBLIC_DEMO`, which is baked in at build time.

### Environment variables

Copy `.env.example` to `.env` and fill in at least `DATABASE_URL`, `DIRECT_URL`, `NATIONAL_ID_KEY` and `SESSION_SECRET`.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Pooled PostgreSQL connection used by the running app. |
| `DIRECT_URL` | Direct PostgreSQL connection used by Prisma Migrate and seeding. |
| `NATIONAL_ID_KEY` | 32-byte AES-256-GCM key for national IDs, as 64 hex characters (preferred) or base64. Generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Never commit or reuse it across environments. |
| `SESSION_SECRET` | Long random secret used to sign the 15-minute sign-up step cookie. Sessions themselves use random tokens stored hashed in the database. |
| `APP_URL` | Public app origin, e.g. `http://127.0.0.1:3100` locally or `https://<project>.vercel.app`. |
| `NEXT_PUBLIC_DEMO` | `true` shows the demo notice. |
| `PAYMENT_PROVIDER`, `ZARINPAL_BASE_URL`, `ZARINPAL_MERCHANT_ID` | Reserved for the Step 7 payment provider. |
| `STORAGE_PROVIDER`, `BLOB_READ_WRITE_TOKEN` | Reserved for the Step 3 storage provider. |
| `DEV_TEST_SECRET` | Optional secret for the temporary Step 1 `GET /api/dev/zarinpal-test` probe. Leave empty to disable; removed in Step 7. |

Never commit `.env` or real credentials. Deployment steps and Vercel settings are in `DEPLOY_VERCEL.md`.

## Database and seed

- `npm.cmd run db:migrate` applies committed migrations (`prisma migrate deploy`).
- `npm.cmd run db:seed` runs `prisma/seed.ts` with `.env` loaded when present.
- The seed is idempotent: it upserts provinces, cities, demo accounts and their profiles. Re-running resets the demo passwords, roles and contact details, and resets `player_demo`'s partly filled profile. Demo accounts with an existing session keep that session until it expires; logging out clears it.

The seed loads **31 Iranian provinces and 137 cities** with approximate latitude/longitude from `prisma/seed-data.json`. The demo profile uses clearly fictional data; the national ID is deliberately empty so it can be entered and tested through the profile form.

### Demo accounts

All three accounts share the password **`ChessDemo2026`** (defined in `prisma/seed.ts`).

| Username | Role | Contact on file | Notes |
| --- | --- | --- | --- |
| `admin_demo` | `ADMIN` | phone `09120000001` | Empty profile; can open the panel area. |
| `organizer_demo` | `ORGANIZER` | phone `09120000002` | Empty profile; can open the panel area. |
| `player_demo` | `PLAYER` | email `player@example.com` | Partly filled profile: Sample Player, birth date, gender, federation code, FIDE ID and ratings, clubs, Tehran province/city. National ID empty. Wallet is not implemented yet (deferred to the wallet step). |

These credentials are for the demo only. Any account can change its profile; the demo password is not meant for production use.

## Scripts

| Command | What it does |
| --- | --- |
| `npm.cmd run dev` | Start the Next.js development server. |
| `npm.cmd run build` | Generate Prisma Client and build the production app. |
| `npm.cmd start` | Start the production server after a build. |
| `npm.cmd run lint` | ESLint with zero warnings allowed. |
| `npm.cmd run typecheck` | Generate Next route types and run TypeScript. |
| `npm.cmd test` | Run Vitest tests. |
| `npm.cmd run db:migrate` | Apply migrations with `prisma migrate deploy`. |
| `npm.cmd run db:seed` | Seed provinces, cities and demo accounts. |

No server process runs migrations or the seed at request time.

## What is implemented

### Accounts and sessions

- **Sign-up** (`/fa/signup`, `/en/signup`): two steps in real `<form>` elements. Step 1 accepts an Iranian mobile number (normalized to `09xxxxxxxxx`, displayed LTR) or an email through the smaller swap link. No verification codes are sent in the demo. The step-1 contact and a 15-minute expiry are stored in a signed `signup_step1` cookie. A valid cookie resumes at `/signup/account`; `?change=1` lets the user change contact details.
- **Account creation** (`/signup/account`): username, password and repeat password. Usernames are lowercased and unique; the form checks `/api/username-available` with a 400 ms debounce. Passwords are at least 8 characters, reject a built-in common-password list, and show an advisory-only strength meter. Passwords are hashed with Argon2id (`@node-rs/argon2`). The account and its session are created only after this step succeeds, then the user lands on their profile with a welcome notice. An expired or tampered cookie returns to step 1.
- **Login** (`/login`): username and password with a generic failure message, `next` redirect restricted to safe relative in-app paths, and database-backed rate limiting of 5 failures per 15 minutes per username and per IP. Logout deletes the session row and clears the cookie.
- **Forgot password** (`/forgot-password`): explains that SMS recovery arrives in the full version. No codes are sent and the `OtpSender` seam in `src/providers/otp.ts` (with a no-op stub) is intentionally unused.
- **Sessions**: a random 32-byte token is stored only as its SHA-256 hash in `Session` with a 30-day expiry. The `session` cookie is `httpOnly`, `SameSite=Lax`, and `Secure` on every host except localhost/loopback. `useSession()` is supplied from the locale layout.
- **Header account menu**: Profile, My registrations (placeholder), Wallet (placeholder) and Log out; Panel appears only for organizers and admins. A player opening `/panel` is rejected on the server and sees a localized access-denied message.

### Profile

- `/profile` requires login. Every field is optional and each section saves independently with success/error toasts:
  - **Identity**: first name, last name, birth date (shared Jalali/Gregorian calendar-aware picker with computed age), gender (male/female, clearable), national ID, federation membership code.
  - **Chess**: FIDE ID, classical/rapid/blitz ratings, free-text clubs.
  - **Location**: province, then cities filtered by that province (31 provinces, 137 cities).
  - **Preferences**: notifications switch stored on the profile only; nothing is sent in this demo.
- Leaving the profile with unsaved changes shows a confirmation dialog for in-app links and the browser's warning for reloads/closing the tab.
- **National ID**: validated with the Iranian checksum, encrypted with AES-256-GCM under `NATIONAL_ID_KEY` using a fresh IV per save, and stored only in `Profile.nationalIdEnc`. It is masked as `123*****45` by default with an owner-only show/hide toggle. It is never returned by public queries or logged. `getProfileForRegistration(userId)` returns owner-scoped prefill values and a `missingFields(requiredFields)` helper for the registration step; only owner reads decrypt the value.
- All new copy is localized in Persian and English with RTL/LTR logical layout, light/dark themes, local Vazirmatn fonts and no external CDN or runtime assets.

### Foundation still in place

Localized routes with `/fa` and `/en`, Jalali/Gregorian calendar preference (cookie `cal`), light/dark/system theme, responsive header/navigation/footer, `/api/health`, and the temporary `GET /api/dev/zarinpal-test` route from Step 1 (kept until Step 7).

## Not in this step

- No tournament data, registration forms, payments, wallet operations, organizer/admin panels, blog, demo guide content or uploads.
- No SMS/email verification or password recovery; `OtpSender` is only an unused interface and no-op stub.
- No push notifications; the profile notification toggle only persists a boolean.
- No Docker, Caddy or VPS configuration; target deployment is Vercel with external PostgreSQL.
- The seed does not yet include tournaments, organizers, files, blog posts, featured items or wallet balances; those arrive with their steps. The current seed creates one organizer account (`organizer_demo`), not the three organizer profiles of the full demo seed.

## Sanity checks

From the repository root:

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Tests cover username normalization and availability rules, password rules and strength scoring, Iranian national ID checksum/masking/encryption, the database rate-limiter contract, session creation/expiry, role guards, safe redirect paths, phone normalization, the signed step-1 cookie, profile date validation, seed-data completeness, and the existing date/money/number helpers.

## Further documentation

- `PROJECT_BRIEF.md` — product scope, data model, rules, security requirements and deployment amendment.
- `PROGRESS.md` — per-step record of what was done, decisions, verification and known issues.
- `DEPLOY_VERCEL.md` — Vercel, managed PostgreSQL and Blob setup guide.
