# Step 2 — Accounts and profile

**2026-12-26 · Implemented locally.** Registration, login, sessions, database-backed rate limiting and the optional profile are implemented in Persian and English. Verification used a disposable local PostgreSQL 16.16 instance and a production build; no Vercel deployment, managed database or real Iranian device/network check was available in this workspace.

## Implemented

- **Schema and migration** (`prisma/schema.prisma`, migration `20261226000000_accounts_and_profiles`): enum `Gender` (`MALE`, `FEMALE`); model `Profile` (one-to-one with `User`; every field optional except `notificationsEnabled`, default `true`; `birthDate` as `DATE`; `nationalIdEnc`; cascade delete with the user; `SetNull` when a province or city is deleted; indexes on `userId`, `provinceId`, `cityId`, `fideId`, `federationCode`, `createdAt`); model `RateLimitEvent` indexed on `(bucket, createdAt)` and `createdAt`. All new tables have `createdAt` and `updatedAt`.
- **Seed** (`prisma/seed.ts`, `prisma/seed-data.json`): idempotent upserts of 31 provinces and 137 cities with approximate coordinates, and three demo accounts sharing the seed-defined password `ChessDemo2026` (hashed with Argon2id): `admin_demo` (ADMIN, phone `09120000001`), `organizer_demo` (ORGANIZER, phone `09120000002`), `player_demo` (PLAYER, email `player@example.com`). Re-running resets the demo accounts' password, role and contact, and overwrites `player_demo`'s profile with clearly fictional sample data (Sample Player, `1996-05-14`, female, federation `DEMO-24816`, FIDE `99990001`, ratings 1780/1755/1710, `Demo Chess Club (sample)`, Tehran province/city, empty national ID). `admin_demo` and `organizer_demo` have empty profiles. `db:seed` now runs with `--env-file-if-exists=.env` and suppresses Node's typeless-package warning. Accounts are documented in `README.md`.
- **Sessions and guards** (`src/lib/auth/session.ts`, `guards.ts`, `client.tsx`): 32 random bytes as a base64url token, only its SHA-256 hex hash stored in `Session`, fixed 30-day expiry, expired rows deleted lazily. The `session` cookie is `httpOnly`, `SameSite=Lax`, `path=/`, and `Secure` on every host except `localhost`, `127.0.0.1` and `::1`. Logout deletes the row and clears the cookie. `getCurrentUser()`, `requireUser(nextPath?)`, `requireRole(role)` with hierarchy PLAYER < ORGANIZER < ADMIN; `useSession()` is supplied to client components by a provider in the locale layout.
- **Sign-up step 1** (`/signup`): Iranian mobile normalisation to `09xxxxxxxxx` (accepts Persian/Arabic digits, spaces/dashes/parentheses, `+98`, `0098`, `98` and bare `9…` prefixes) shown in an LTR tel field, with a smaller link swapping to email and back (email lowercased and validated with zod). No verification code. A signed `signup_step1` cookie (HMAC-SHA256 with `SESSION_SECRET`, payload `{v, method, value, exp}`, 15 minutes) stores the contact. A valid cookie resumes at `/signup/account`; `?change=1` bypasses the resume redirect to change the contact. Missing/expired/tampered cookies return the user to step 1 with a localized notice.
- **Sign-up step 2** (`/signup/account`, `POST /api/auth/signup/complete`): real `<form>` with `autocomplete="username"` and `"new-password"`. Username 3–20 characters `[a-z0-9_.]`, trimmed and lowercased, unique case-insensitively; `GET /api/username-available` is debounced 400 ms while typing, validates format without a database lookup when invalid, and is rate-limited. Password 8–128 characters, rejects a built-in list of 155 common passwords, shows an advisory-only strength meter (1–4) and checks repeat match. Argon2id via `@node-rs/argon2` (algorithm id 2, memory 19,456 KiB, time cost 2, parallelism 1; a dummy hash keeps unknown-username timing similar). The account and its empty `Profile` are created only when this step succeeds; the user is logged in and sent with a full-page navigation to `/<locale>/profile?welcome=1`, and `signup_step1` is cleared. Step-1 cookie missing/expired/tampered → 401 from the API and a redirect from the page to `/<locale>/signup?expired=1`; taken username → 409; validation errors → 400.
- **Login and recovery** (`/login`, `POST /api/auth/login`): real form with `autocomplete="username"` / `"current-password"`; unknown user and wrong password return the same generic error. Login failures are limited to 5 per 15 minutes per normalized username **and** per IP, checked before credential verification and recorded after each failure; once blocked, even the correct password receives 429 until the window passes. Safe `next`: `safeNextPath` accepts only same-origin relative paths (rejects absolute URLs, `//`, backslashes, control characters, anything normalizing to `//host`, `/api/` and `/_next/`); `resolveNextPath` prefixes the locale when missing and falls back to `/<locale>/profile` for unsafe or missing values. `/forgot-password` explains that SMS recovery arrives in the full version. `src/providers/otp.ts` contains the unused `OtpSender` interface and a no-op stub.
- **Rate limiter** (`src/lib/rate-limit.ts`, `src/modules/auth/rate-limits.ts`): database sliding window over `RateLimitEvent` (no in-memory state, no cron). Rules: signup start 20/10 min per IP, signup complete 10/10 min per IP, username check 60/min per IP, login failures 5/15 min per username and per IP. Events older than 24 hours are pruned lazily during checks. Client IP is the first `X-Forwarded-For` entry, else `X-Real-IP`, else `"local"`.
- **Profile** (`/profile`, `PATCH /api/profile`): requires login. Four independently saved sections in real forms, each with its own Save button enabled only while dirty and success/error toasts; all fields optional. Identity: first/last name (≤50), shared Jalali/Gregorian `DatePickerField` with computed age, gender radio pair with a Clear action, national ID, federation code (≤50). Chess: FIDE ID (4–12 digits), classical/rapid/blitz ratings (0–3500), free-text clubs (≤200). Location: province, then city filtered to that province; the server also verifies the province exists and that the city belongs to it. Preferences: notifications switch stored on the profile only. `?welcome=1` shows a dismissible welcome banner. The unsaved-changes guard intercepts in-app link clicks with a focus-trapped, Escape-dismissible confirmation dialog (Stay is focused; Leave performs a full-page navigation) and registers `beforeunload` for reload/close. Unauthenticated profile requests redirect to `/login?next=…`.
- **National ID** (`src/modules/profiles/national-id.ts`, `national-id-crypto.ts`, `service.ts`): Iranian 10-digit checksum after normalizing Persian/Arabic digits and spaces (invalid `0499370898`, valid `0499370899`); encrypted with AES-256-GCM using `NATIONAL_ID_KEY` (fresh 12-byte IV and auth tag per save, v1 AAD) and stored as `v1.<base64url(iv|tag|ciphertext)>` in `Profile.nationalIdEnc`. PATCH semantics: omitted unchanged, empty/null clears, valid value re-encrypted. API responses only report `hasNationalId` and the masked form `123*****45`; plaintext is sent only to the authenticated owner's profile page for the masked-by-default, read-only Show/Hide toggle. Never logged. `getProfileForRegistration(userId)` returns owner-scoped prefill values and `missingFields(requiredFields)` for the registration step. Changing `NATIONAL_ID_KEY` later makes existing ciphertext undecryptable (treated as empty until re-entered).
- **Header, access and placeholders**: the signed-in header menu shows the username, Profile, My registrations, Wallet and Log out, plus Panel only for ORGANIZER/ADMIN (players do not see it). `/panel` calls `requireRole("ORGANIZER")` on the server; a player gets a localized server-rendered access-denied card and no panel content. `/wallet`, `/registrations` and `/panel` require login and redirect to login with `next`. Logout clears the session and returns to `/`.
- **Request protection and validation**: all inputs are validated with zod on the server, including the locale whitelist in profile patches. State-changing API routes reject a present `Origin` header that differs from the forwarded/host-derived origin (`rejectCrossOrigin`, honoring `X-Forwarded-Host`/`X-Forwarded-Proto` because Next's internal URL may use `localhost`); requests without `Origin` are allowed for non-browser clients. 401/403/429 responses use `Cache-Control: no-store`. No passwords, tokens or national IDs are logged; `console` output exists only in the seed for demo credentials.
- **UI and localization**: all new copy is in both Persian and English (new `profile` namespace plus extensions to `auth`, `common`, `errors`, `nav`, `panel`), with Persian digits where appropriate, RTL/LTR logical utilities, light/dark support, matching layout/typography and local styles for the date picker; no external CDN or runtime assets. Pages exist under `/fa` and `/en`.
- **Docs**: added `README.md` (setup, env variables, demo accounts, implemented scope, tests) and updated `.env.example` comments for `NATIONAL_ID_KEY` and `SESSION_SECRET`.

## Intentionally not done

- Later-step features: tournament catalog, registration forms and the UI use of `getProfileForRegistration`, wallet balance/operations, payments and payment-callback rate limiting, organizer/admin panel content, blog, demo-guide content, the full Section 13 seed (organizer profiles, ~12 tournaments, uploads, blog posts, featured items), uploads and push notifications. `/wallet`, `/registrations` and `/panel` remain protected placeholders.
- No SMS/email verification or real password recovery; only the informational page and the unused `OtpSender` interface and no-op stub.
- No Docker, Caddy, VPS, cron or background jobs; target deployment remains Vercel with managed PostgreSQL. No in-memory rate-limit state.
- Demo accounts are documented only in `README.md`; the demo guide page keeps its Step 0 placeholder until the demo-content step.
- No secrets committed, no `.env` created by the repository, and no Vercel project or managed database created from this workspace.

## Setup and commands

Use Node 24 LTS. Set local values in the ignored `.env` after copying the example. `NATIONAL_ID_KEY` must be 32 bytes as 64 hex characters (preferred) or base64; generate it with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Generate a separate long random `SESSION_SECRET` for signing the 15-minute sign-up cookie. Never commit or reuse these values across environments.

```powershell
npm.cmd ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
# Fill in DATABASE_URL, DIRECT_URL, NATIONAL_ID_KEY and SESSION_SECRET in .env.
npx.cmd prisma validate
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev -- --hostname 127.0.0.1 --port 3100
```

For a production-style local check:

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd start -- -H 127.0.0.1 -p 3100
```

For deployment, set `NATIONAL_ID_KEY` and `SESSION_SECRET` in the Vercel project (alongside `DATABASE_URL`, `DIRECT_URL` and the existing variables), run `npm run db:migrate` and `npm run db:seed` from a developer machine against the managed database, and rebuild if `NEXT_PUBLIC_DEMO` changes. See `DEPLOY_VERCEL.md` and `README.md`.

Demo accounts (shared password `ChessDemo2026`): `admin_demo` / ADMIN, `organizer_demo` / ORGANIZER, `player_demo` / PLAYER (partly filled sample profile).

## Environment variables added/documented

No new variable names were introduced beyond Step 1's `.env.example`. `NATIONAL_ID_KEY` and `SESSION_SECRET` are now actually used:

- `NATIONAL_ID_KEY` — 32-byte AES-256-GCM key for `Profile.nationalIdEnc`, as 64 hex characters or base64. Changing it invalidates decryption of previously stored national IDs (reads treat them as empty).
- `SESSION_SECRET` — HMAC-SHA256 key for the 15-minute `signup_step1` cookie only; session tokens are random and stored hashed in the database, not signed. Rotating it only invalidates pending sign-up step-1 cookies.
- The `.env.example` comments for these two variables were updated; `SESSION_SECRET` no longer claims to sign sessions.

## Verification

- `npm.cmd run lint` passed with zero warnings.
- `npm.cmd run typecheck` passed.
- `npm.cmd test` passed: **16 files, 85 tests**. New tests cover username normalization/validation, password rules/strength/common-list, contact schemas, phone normalization, signed step-1 cookie, session creation/expiry/logout and `requireRole`, database rate-limiter contract, safe `next` redirect, profile schemas (birth date/rating/national ID/location), national ID checksum/masking/AES-GCM round-trip and tamper failure, `getProfileForRegistration`/`missingFields`, seed-data completeness (31 provinces, ≥50 cities, coordinates), and `rejectCrossOrigin`.
- `npx.cmd prisma validate` and `npm.cmd run db:migrate` passed on a disposable local PostgreSQL 16.16 instance; migration `20261226000000_accounts_and_profiles` applied. `npm.cmd run db:seed` ran repeatedly with the same counts (31 provinces, 137 cities, 3 users and 3 profiles); demo password hashes start with `$argon2id$v=19$m=19456,t=2,p=1$`.
- `npm.cmd run build` passed with `NEXT_PUBLIC_DEMO=true`; all new routes appear as dynamic server-rendered routes.
- Against the production server on the disposable database, an HTTP API script passed 47 checks: cross-origin rejection, phone/email validation and normalization, signed-cookie flags and 15-minute expiry, missing/tampered cookie 401, duplicate username 409, common-password/mismatch/short-username 400, account creation 200 with `session` cookie (~30-day expiry, `HttpOnly`, `SameSite=Lax`, not `Secure` on loopback) and cleared `signup_step1`, 32-byte token, username-availability case-insensitivity/free/invalid/rate-limit at the 61st request per minute, profile 401/403/400/200 paths, masked-only identity responses, national ID clear/restore, rating range rejection, preferences update, logout clearing the cookie and invalidating the old session, generic login failure, 6th login attempt blocked at 429 for both the username bucket and the IP bucket (even with the correct password), and unsafe `next` values ignored.
- Headless Chrome against the same server passed **86 browser checks** with no console or page errors: unauthenticated redirects with `next`; RTL signup step 1, LTR phone input, swap to email/back, validation, normalized phone shown on step 2, resume with a valid cookie, `?change=1`; step-2 autocomplete attributes, debounced availability requests (`player_demo` taken, `e2e_player` free), common-password rejection, mismatch rejection, real account creation landing on `/fa/profile?welcome=1` with welcome banner, session cookie flags and cleared step-1 cookie, player header menu without Panel; date picker selection in Jalali, computed age, invalid national ID field error + error toast, valid national ID save → masked read-only value, Show reveal, persistence and reveal after reload; chess/rating/location/preferences saves, validation and reload persistence; unsaved-changes dialog (Stay/Escape keeps edits, Leave navigates and discards); logout, `player_demo` login showing seeded profile, player `/fa/panel` access denied, wallet/registrations placeholders; English LTR profile with Gregorian date; `admin_demo` and `organizer_demo` menus with Panel and `/fa/panel` access; safe `next=/fa/wallet` handling for mobile login; 360px and 1280px layouts in fa/en, light/dark with no horizontal overflow.
- Database inspection after the browser run confirmed `nationalIdEnc` is `v1.`-prefixed ciphertext with no plaintext substring, and the `Session` row stores only a 64-hex-character hash. The disposable database, server and temporary files were removed after verification.
- Human checks still needed: deployment on Vercel with managed PostgreSQL over HTTPS (`Secure` cookies), behavior on real iOS/Android keyboards and password managers, screen-reader/keyboard review, and access from Iranian networks. No Vercel deployment was created in this workspace.

## Known issues and decisions

- **Dependencies**: added exactly `@node-rs/argon2@2.2.2` (Argon2id hashing, as prescribed) and `react-multi-date-picker@4.5.2` with its transitive `react-date-object@2.1.9` (calendar-aware Jalali/Gregorian picker). Both are pinned exactly. The native `@node-rs/argon2` binding works on Node 24.19 on Windows and has not been verified in this workspace on Vercel's Linux runtime.
- **Argon2 options**: `algorithm: 2` is passed numerically with a comment because the package exports an ambient const enum that TypeScript cannot reference at runtime (`Algorithm.Argon2id`). `prisma/seed.ts` uses the same parameters.
- **Rate limiting details**: check-then-insert is not atomic, so concurrent requests can slightly overshoot a limit; acceptable for the demo and no in-memory state is kept. Buckets truncate usernames and IPs to 64 characters. Successful logins do not reset failure counters; blocked attempts return 429 until the oldest counted failure leaves the window. Expired events are pruned lazily (24-hour retention), not by a scheduled job. On Vercel, `X-Forwarded-For` is set by the platform; locally it can be absent (`"local"`).
- **Sessions**: fixed 30-day lifetime with no sliding renewal. Expired sessions are removed lazily on lookup and on new session creation. `Secure` is omitted only for `localhost`, `127.0.0.1` and `::1` (local development over HTTP); any deployed domain, including Vercel preview URLs, receives `Secure`.
- **CSRF posture**: SameSite=Lax cookies plus an `Origin` check on all state-changing API routes (`POST`/`PATCH`) and JSON-only request bodies; no separate CSRF token. Non-browser clients without an `Origin` header are allowed. The origin check uses forwarded/host headers because Next's internal `request.nextUrl` may use `localhost` behind a proxy.
- **Panel response**: a player opening `/panel` receives the normal page status with a server-rendered localized access-denied card; no panel content is rendered. A distinct HTTP 403 body was not used because Next page components cannot set status codes without adding experimental auth-interrupt handling.
- **Profile PATCH semantics**: `PATCH /api/profile` takes `{ section, values }` and replaces the fields of that section (each section form sends all its fields). For `nationalId` specifically, omitted/`undefined` leaves the stored value unchanged, `""`/`null` clears it, and a valid value replaces it. Empty strings in all other fields become `null`. Birth dates must be real dates from 1900-01-01 through today's Tehran calendar date, matching the picker.
- **National ID exposure to its owner**: the owner's `/profile` server render passes the decrypted value to the owner-only client component so the Show toggle works without an extra request; the DOM input shows the masked value while hidden. API responses only contain `hasNationalId` and `nationalIdMasked`. The value is never included in public queries or logs. If decryption fails (wrong/rotated key or corrupt payload), the field is treated as empty.
- **Date picker**: uses `react-multi-date-picker` with Jalali/Persian locale in Persian and Gregorian in English, `minDate` 1900-01-01, `maxDate` today in Tehran, `format="YYYY/MM/DD"`, read-only input that opens on click/Enter/Space/ArrowDown, plus a localized Clear action. Hidden filler days rendered by the library for adjacent months are not selectable; only visible enabled days are.
- **Unsaved-changes guard**: intercepts unmodified left-clicks on same-origin links in capture phase and `beforeunload` for reload/close/typed URLs; external links and new-tab/window clicks are not intercepted. Leave performs a full-page navigation via `window.location.assign` after setting a bypass flag. Because the app uses full-page navigations for auth transitions, client state is intentionally not preserved across login/logout.
- **Seed idempotency trade-off**: re-running `db:seed` intentionally resets demo passwords, roles, contacts and `player_demo`'s profile, so manual edits to the seeded player profile are overwritten. `admin_demo` and `organizer_demo` keep any edits to their empty profiles because they are not overwritten (only created when missing). Existing sessions for demo accounts stay valid until logout or expiry.
- **README / PROGRESS**: `README.md` is the canonical setup and demo-account document. The temporary Step 1 `GET /api/dev/zarinpal-test` route and `scripts/smoke.sh` remain untouched until Step 7.

## Installed versions

Verified on Node **24.19.0**, npm **11.17.0**. Added exact pins `@node-rs/argon2` **2.2.2** and `react-multi-date-picker` **4.5.2** (transitive `react-date-object` **2.1.9**). Existing exact pins remain unchanged: Next.js **16.5.3**, React / React DOM **19.3.1**, next-intl **4.17.5**, Prisma and `@prisma/client` **6.19.3**, Zod **4.6.7**, react-hook-form **7.94.0**, Tailwind CSS **4.3.5**, TypeScript **5.9.3**, Vitest **5.1.2**, ESLint **9.39.5**.

## Manual acceptance checklist

1. Start the app with a migrated and seeded database. Open `/fa` and `/en`; confirm the demo banner, header/mobile nav and language/calendar/theme controls still work.
2. Sign up at `/fa/signup`: enter a phone such as `+98 912 345 6789`, confirm it normalises to `09129876543` in an LTR field, and toggle the smaller email link and back. Try invalid phone/email input. After step 1, reload `/fa/signup` → should resume at `/fa/signup/account`; open `/fa/signup?change=1` to change contact. Submit step 2 with username `player_demo` (taken), a common password like `Password123`, a mismatch, then a valid unique username and strong password (watch the 400 ms availability check and advisory strength meter). Confirm landing on `/fa/profile?welcome=1`, the welcome banner and the username in the header.
3. In a browser with password-manager prompts enabled, confirm the forms are recognized (autocomplete hints on username/new-password/current-password). Sign out and try logging in with a wrong password and an unknown username; confirm identical generic errors. Trigger five failures for one username or IP and confirm the next attempt (even with the right password) shows the localized rate-limit message; wait for the window or clear `RateLimitEvent` rows. Try `?next=//evil.example`, `?next=https://evil.example` and `?next=%2Fapi%2Fauth%2Flogout` on `/fa/login` and confirm fallback to profile; try `/fa/login?next=%2Ffa%2Fwallet` and confirm landing on the wallet placeholder. Open `/fa/forgot-password`.
4. Log in as `player_demo` / `ChessDemo2026`: verify the seeded profile values and that the national ID is empty. In Identity, pick a birth date using the calendar (navigate months/years, keyboard only too) and confirm the displayed age; try national ID `0499370898` (should error with a toast and not save) then `0499370899` (should save, show success toast, mask as `049*****99`, become read-only, and Show/Hide should work). Reload and confirm persistence and masking. Edit and save Chess (try rating `4000` for the error), Location (city select updates from province; select Tehran then Tehran), and Preferences. On each section confirm Save is disabled while clean and a toast appears on success/error. Edit a field, click another nav link: the confirmation dialog should focus Stay, Escape and backdrop/Escape should keep edits, Leave should navigate and discard; reload/close the tab should trigger the browser's native prompt.
5. Confirm dates render with the Jalali calendar in Persian and Gregorian in English and follow the manual calendar preference. Switch languages and themes and check RTL/LTR, 360 px and 1280 px widths with no horizontal overflow.
6. With `player_demo`, confirm the header menu has no Panel and `/fa/panel` shows the localized access-denied card; `/fa/wallet` and `/fa/registrations` show protected placeholders. Log out (menu) and confirm the `session` cookie is gone and the `Session` row is deleted; going back to `/fa/profile` or `/fa/panel` redirects to login. Log in as `admin_demo` and `organizer_demo`: the menu includes Panel and `/fa/panel` opens the placeholder panel.
7. In a private window, inspect cookies after signup step 1 and after login: `signup_step1` should be HttpOnly, SameSite=Lax, ~15 minutes; `session` should be HttpOnly, SameSite=Lax, ~30 days, and `Secure` on HTTPS/non-loopback (not on localhost). Check the Network tab has no external requests. Inspect `Profile.nationalIdEnc` in the database to confirm ciphertext (not plaintext) and `Session.tokenHash` to confirm a hash.
8. On deployment (Vercel + managed PostgreSQL over HTTPS), set `NATIONAL_ID_KEY` and `SESSION_SECRET`, run `npm run db:migrate` then `npm run db:seed` from a developer machine, rebuild, and repeat the sign-up/login/profile smoke checks. On a real phone, verify numeric keyboards, LTR phone input, Vazirmatn rendering and that the site works from an Iranian network. Screen-reader checks for labels, toasts/status announcements and dialog semantics remain manual.

---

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
