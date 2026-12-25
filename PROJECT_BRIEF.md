## Master brief (save as PROJECT\_BRIEF.md)

Everything from here to the end of this section is the content of `PROJECT_BRIEF.md`. It is the single source of truth for every step.

### 1. Product

A bilingual (Persian default, English second) web app and installable PWA where chess players in Iran find national chess tournaments, register, and pay entry fees online. Organizers publish tournaments. The platform admin runs the site and earns a commission on entry fees.

This build is a **demo for university evaluation**. Professors will open a public link on their own devices, in Iran, without a VPN and without anyone guiding them. It must look polished, work on phones, and never show a blank or broken state. Real SMS, email and real payments do not exist in the demo.

### 2. Hard constraints

- Deployed on one cheap foreign VPS (1 to 2 GB RAM) with Docker Compose behind Caddy (automatic HTTPS). Docker images are built on the developer machine, never on the server.
- Must work for visitors inside Iran: no external CDN, fonts, scripts, analytics, maps, icon services or third-party browser SDKs. Everything is served from the app’s own origin. The only outside call is the server-side call to the ZarinPal sandbox.
- No SMS, email or verification codes anywhere in the demo. Keep the provider interfaces so they can be added later.
- Deadline: live within two days. Prefer fewer features that fully work over many half-finished ones.
- No secrets in git. All secrets come from environment variables. Provide `.env.example`.
- Lightweight on RAM: avoid heavy dependencies, avoid server-side image processing libraries, keep database connections low.

### 3. Roles and access

| Role | Can do |
| --- | --- |
| Visitor (not logged in) | Browse every public page: home, tournaments, tournament details, organizer profiles, blog, demo guide |
| Player | Everything a visitor can, plus profile, registration, payments, wallet, own registrations |
| Organizer | Everything a player can, plus manage own tournaments and see registrations of own tournaments only |
| Admin | Everything, plus users, roles, commission, featured items, blog, reports, demo reset |

Rules:

- Login is required only for registering, wallet, profile and panels. After login, return the user to the page they came from (`next` parameter, relative paths only).
- Only an admin grants the organizer role. Users cannot assign roles to themselves.
- Authorization is enforced on the server in every service function and route handler. Hiding buttons is not security.

### 4. Tech stack (fixed, do not substitute)

- **Language:** TypeScript with `strict` on.
- **Framework:** Next.js, App Router, latest stable at project start. Pin exact versions in `package.json` (no `^` or `~`) and write the versions in `PROGRESS.md`. Before using any framework API, check the documentation of the installed version. Do not rely on memory for APIs that change between versions (async `params` and `cookies()`, caching defaults, route handler signatures).
- **UI:** Tailwind CSS and shadcn/ui components copied into the repo, `lucide-react` icons. Use logical utilities (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`) instead of `left`/`right` so Persian RTL and English LTR both work.
- **Database:** PostgreSQL 16 with Prisma ORM and Prisma Migrate.
- **Validation:** zod for every input, shared by client and server. Forms with react-hook-form.
- **i18n:** next-intl with `/fa` (default) and `/en` route prefixes.
- **Dates:** native `Intl` with `Asia/Tehran` time zone and the `persian` or `gregory` calendar. For date picking, use one well-maintained library that supports the Persian calendar and RTL (for example `react-multi-date-picker`), and wrap it in one shared component.
- **Passwords:** Argon2id via `@node-rs/argon2`. If its native binary fails inside the Docker image, fall back to `bcryptjs` and document it.
- **Files:** stored on local disk behind a `StorageProvider` interface.
- **Fonts:** Vazirmatn, installed from the `vazirmatn` npm package and self-hosted.
- **Tests:** Vitest for unit and integration tests.
- **Runtime:** Node LTS. Docker Compose with `app`, `db` (postgres:16-alpine) and `caddy`.

### 4a. What each tool is for (for the human reader)

Prisma lets the code talk to the database through typed functions instead of hand-written SQL, and keeps the database structure in one readable file, `schema.prisma`. zod checks that data entering the app has the right shape. shadcn/ui gives ready, editable components. Caddy is the web server that gets the HTTPS certificate automatically.

### 5. Architecture

- Folders: `src/app/[locale]/...` for pages, `src/modules/<domain>/` for business logic (`service.ts`, `schemas.ts`, `queries.ts`), `src/lib/` for shared helpers (auth, db, dates, money, storage, i18n), `src/providers/` for replaceable integrations, `prisma/` for schema, migrations and seed.
- Domains: `auth`, `profiles`, `tournaments`, `registrations`, `payments`, `wallet`, `ledger`, `featured`, `blog`, `puzzles`, `admin`.
- Pages and route handlers stay thin: parse input with zod, call a service, return the result. No business rules inside React components.
- Every write that touches capacity or money runs inside `prisma.$transaction`, with row locks where needed.
- Services receive the acting user explicitly and check permissions themselves.
- Use typed domain errors (for example `CapacityFullError`) and map them to friendly localized messages.

**Replaceable providers** (an interface plus an implementation chosen by an environment variable):

| Interface | Demo implementation | Later |
| --- | --- | --- |
| `PaymentProvider` | `ZarinpalProvider` (sandbox base URL) and `FakeProvider` (internal test pages, fallback) | ZarinPal production |
| `OtpSender` | Interface and a no-op stub, unused in the demo | SMS and email services |
| `ResultsSource` | Manual entry by the organizer | Reading from chess-results |
| `StorageProvider` | Local disk | Object storage |
| `Recommender` | Not built | Personalized tournament suggestions |

Also create `hasFeature(user, featureKey)` returning `false` for premium keys. It is the single place future paid features will be checked. Build no subscription UI.

### 6. Languages, calendars, direction

- Persian (`fa`) is the default locale and is right-to-left. English (`en`) is left-to-right. Set `lang` and `dir` on `<html>`. Wrap values that must stay left-to-right (phone numbers, emails, URLs, FIDE IDs, ratings) in `dir="ltr"` inline elements.
- Calendar preference is separate from language: `jalali` or `gregorian`, stored in a cookie, default `jalali` for `fa` and `gregorian` for `en`, switchable in the header.
- Store all timestamps in UTC. Show times in `Asia/Tehran`. Tournament dates are date plus time. Never store Jalali dates in the database.
- Persian locale shows Persian digits (use `Intl` with `fa-IR`). Currency label is "تومان" in Persian and “Toman” in English.
- Every user-visible string comes from message files. No hard-coded copy in components. User-generated tournament text has Persian and English fields; show the other language as a fallback when one is missing.
- Write natural, simple Persian, not word-for-word translation. Use the glossary in section 9.

### 7. Money rules

- All money is an integer number of **Toman**. Never use floats for money. The database, services and UI work in Toman.
- Convert to **Rial** (multiply by 10) in exactly one place: inside `ZarinpalProvider`, when talking to the gateway. Always send `currency: "IRR"` with amounts in Rial. If the gateway rejects the `currency` field, omit it and keep amounts in Rial.
- Helpers: `tomanToRial()`, `rialToToman()`, `formatToman(amount, locale)`. Unit-test them.
- Wallet balance and every transaction are Toman integers. Wallet and registration amounts are **demo money**; show a clear notice.

### 8. Visual design

Minimal, calm, modern, lots of white space, rounded corners (12 to 18 px), thin borders, subtle shadows. Mobile first. Chess appears only as a faint checkerboard pattern in the header and as small piece icons, never as a loud theme.

**Design tokens** (CSS variables on `[data-theme]`; default palette is green; a navy palette is selected with `data-palette="navy"` through one config constant):

| Token | Light | Dark |
| --- | --- | --- |
| `--bg` | `#F5F7F5` | `#0F1519` |
| `--surface` | `#FFFFFF` | `#182127` |
| `--text` | `#16211C` | `#E8EEEB` |
| `--muted` | `#53615A` | `#9FADA7` |
| `--line` | `#E0E6E2` | `#28353C` |
| `--primary` | `#0F6B4F` | `#46C598` |
| `--on-primary` | `#FFFFFF` | `#05231A` |
| `--soft` | `#E5F1EC` | `#1B332D` |
| `--accent` | `#F2B441` | `#F2B441` |
| `--on-accent` | `#2A1C00` | `#2A1C00` |

Navy palette: `--primary` `#1F4E8C` (light) and `#85B3F5` (dark), `--on-primary` `#081B33` in dark, `--soft` `#E6EEF8` (light) and `#1C2C42` (dark).

- Accent color is used only for the main registration button, prize and “featured” labels.
- Theme toggle (sun and moon icon) sits in the header. First visit follows the system setting. After the user chooses, store the choice and apply it before first paint (small inline script) to avoid a flash.
- Typography: Vazirmatn, two weights (400 and 700), base size 16 px, line height 1.7 for Persian.
- Layout: header with logo, desktop nav, language switch, calendar switch, theme toggle and login button. On mobile, a fixed bottom navigation with Home, Tournaments, Wallet, Profile. Respect safe-area insets. Content max width 1200 px.
- Touch targets at least 44 px. Visible focus rings. Text contrast at least 4.5:1 in both themes. Respect `prefers-reduced-motion`.
- Tournament list: one column on phones, two on tablets, three on desktop. Filters: left sidebar on desktop, bottom sheet on mobile.
- The registration flow opens as a near full-screen dialog on the same page: truly full-screen on phones, a large modal on desktop.
- A thin banner on every page says: demo version, payments are test only (shown when `NEXT_PUBLIC_DEMO=true`).
- Icons come from `lucide-react` only. No emoji in the UI.

### 9. Glossary (use these Persian terms)

| English | Persian |
| --- | --- |
| Tournament | مسابقه |
| Classical (long time control) | فکری |
| Rapid | رپید |
| Blitz | بلیتز |
| Online / In person | آنلاین / حضوری |
| Section (a separate table of the same event, for example Open, Women, Under 12) | جدول |
| Entry fee | ورودیه |
| Regulations | آیین‌نامه |
| Dormitory | خوابگاه |
| Organizer | برگزارکننده |
| Wallet | کیف پول |
| Women / Seniors | بانوان / پیشکسوتان |
| Host-city players | بازیکنان شهر میزبان (بومی) |
| Age group | رده سنی |
| FIDE ID / FIDE rating | کد فیده / ریتینگ فیده |
| National ID | کد ملی |
| National federation membership code | کد عضویت (سیستم جامع) |
| Province / City | استان / شهر |
| Top finishers | نفرات برتر |
| Featured | ویژه |
| Sign up / Log in | ثبت‌نام / ورود |

### 10. Data model (Prisma, summary)

All ids are `cuid` strings. All tables have `createdAt` and `updatedAt`. Add indexes on every column used for filtering or sorting.

| Entity | Key fields |
| --- | --- |
| `User` | `username` (unique, stored lowercase), `passwordHash`, `phone?`, `email?`, `role` (PLAYER, ORGANIZER, ADMIN) |
| `Session` | `tokenHash`, `userId`, `expiresAt` |
| `Profile` | `userId` (unique), `firstName?`, `lastName?`, `birthDate?`, `gender?` (MALE, FEMALE), `nationalIdEnc?`, `federationCode?`, `fideId?`, `ratingClassical?`, `ratingRapid?`, `ratingBlitz?`, `clubs?` (free text), `provinceId?`, `cityId?`, `notificationsEnabled` |
| `Province`, `City` | Persian and English names, `provinceId`, `lat`, `lng` |
| `Organizer` | `userId`, `slug`, `nameFa`, `nameEn?`, `bio?`, `contactPhone?`, `contactTelegram?`, `logoFileId?`, `defaultCommissionPercent` |
| `Tournament` | `organizerId`, `slug`, `titleFa`, `titleEn?`, `descriptionFa?`, `descriptionEn?`, `mode` (ONLINE, IN\_PERSON), `timeControl` (CLASSICAL, RAPID, BLITZ), `cityId?`, `venueText?`, `startsAt`, `endsAt`, `registrationOpensAt`, `registrationClosesAt`, `status` (DRAFT, PUBLISHED, CANCELED), `chessResultsUrl?`, `commissionPercentOverride?`, `requiredFields` (string array), audience flags and limits, `ratingMin?`, `ratingMax?` |
| `TournamentSection` | `tournamentId`, `nameFa`, `nameEn?`, `capacity`, `womenOnly`, `seniorsMinAge?`, `maxAge?`, `ratingMin?`, `ratingMax?` |
| `FeeRule` | `sectionId`, `labelFa`, `labelEn?`, `amountToman`, `priority`, conditions: `hostCityOnly?`, `gender?`, `maxAge?`, `minAge?`, `isDefault` |
| `DormType` | `tournamentId`, `nameFa`, `nameEn?`, `priceToman`, `capacity`, `descriptionFa?` |
| `StoredFile` | `kind`, `originalName`, `mime`, `size`, `path` |
| `TournamentFile` | `tournamentId`, `fileId`, `role` (REGULATIONS, SCHEDULE, PRIZES, POSTER, OTHER) |
| `TournamentResult` | `tournamentId`, `rank`, `playerName`, `score` (manual top finishers) |
| `Registration` | `userId`, `tournamentId`, `sectionId`, `dormTypeId?`, `status` (PENDING\_PAYMENT, CONFIRMED, CANCELED, EXPIRED), `reservedUntil`, `formSnapshot` (JSON), `feeRuleId`, `entryFeeToman`, `dormFeeToman`, `totalToman`, `nationalIdConsent`, `paymentMethod?` |
| `Payment` | `userId`, `purpose` (REGISTRATION, WALLET\_TOPUP), `registrationId?`, `amountToman`, `provider`, `authority` (unique), `refId?`, `cardPanMasked?`, `status` (PENDING, SUCCESS, FAILED, CANCELED, EXPIRED), `isSandbox`, `rawLog` |
| `Wallet` | `userId` (unique), `balanceToman` |
| `WalletTransaction` | `walletId`, `type` (TOPUP, PAYMENT, REFUND, ADJUSTMENT), `amountToman` (signed), `balanceAfter`, `registrationId?`, `paymentId?`, `note?` |
| `LedgerEntry` | `registrationId` (unique), `grossToman`, `commissionPercent`, `commissionToman`, `organizerShareToman` |
| `FeaturedItem` | `tournamentId`, `kind` (FEATURED, PROMOTED, TOP\_LEVEL), `startsAt`, `endsAt`, `sortOrder`, `clicks` |
| `BlogPost` | `slug`, `titleFa`, `titleEn?`, `excerpt`, `bodyFa`, `bodyEn?`, `coverFileId?`, `category`, `status`, `publishedAt` |
| `AuditLog` | `actorId`, `action`, `entity`, `entityId`, `meta` |

Puzzle tables are defined only in the optional puzzle step.

### 11. Business rules

**Accounts and profile**

- Sign-up: first the phone number (Iranian mobile format, normalized to `09xxxxxxxxx`), with a smaller link to use email instead. Then username, password and repeat password. No verification code in the demo. The account is created only after the second step completes. Hold the first step’s data in a signed cookie for 15 minutes so the user can resume without re-entering.
- Username: 3 to 20 characters, letters, digits, `_` and `.`, unique case-insensitively, with an instant availability check while typing.
- Password: at least 8 characters, reject a built-in list of very common passwords, show a strength hint that never blocks a valid password. Use standard `autocomplete` attributes (`username`, `new-password`, `current-password`) in real `<form>` elements so browsers and password managers can save and suggest passwords.
- Log in with username and password only. Password recovery shows a message that SMS recovery arrives in the full version.
- Profile: every field optional, no forced completion. Age is computed from `birthDate`. Gender is a two-option choice (male, female). Clubs is free text.
- National ID: validated with the Iranian checksum, stored encrypted (AES-256-GCM, key in env), shown only to its owner (masked by default), never returned by any public query, never logged. An organizer receives it only inside a registration snapshot when the tournament requires it **and** the user ticked the consent checkbox.

**Registration**

- The registration form is prefilled from the profile. Missing values stay empty for the user to fill in. Every prefilled value is editable in place. Edits apply only to that registration (stored in `formSnapshot`) and never change the profile.
- If a tournament requires profile data the user lacks, the user fills it inside the form. Never block them or send them away.
- A user may hold only one active (PENDING\_PAYMENT or CONFIRMED) registration per tournament.
- Eligibility is evaluated on the submitted form values against the chosen section: women-only needs gender female; seniors need age at least the section minimum; age group needs age at most the section maximum, computed at the tournament start date; rating range uses the rating matching the tournament time control. If ineligible, explain why and offer the organizer’s contact.

**Fees**

- Each section has ordered fee rules. The first rule whose conditions match applies (conditions: host-city player, gender, age range). Every section must have one default rule with no conditions. Show the matched rule and its label to the user.
- A dormitory is optional. Its price is added to the total.

**Capacity**

- Capacity is set per section and per dorm type. Available seats = capacity minus CONFIRMED minus PENDING\_PAYMENT registrations whose `reservedUntil` is in the future.
- When the user confirms the summary step, reserve seats inside one transaction with a row lock on the section (and dorm type). Reservation lasts 15 minutes. No background jobs: expire stale reservations lazily at read and write time.
- When a section or dorm type is full, show a localized message telling the user to coordinate with the organizer (with the organizer’s phone and Telegram) in case of extra capacity or cancellation.

**Payment and money flow**

- A user pays a registration either entirely from the wallet or entirely through the gateway. No mixed payments in the demo.
- Wallet top-up goes through the gateway, minimum 10,000 Toman.
- Commission applies to the **entry fee only**, not to the dormitory fee. Percent comes from the tournament override, otherwise the organizer default, both set by the admin. On confirmation, write one `LedgerEntry`. Dormitory money goes entirely to the organizer.
- Payment finalization must be idempotent: calling it twice never confirms or credits twice.
- Paying after a reservation expired: if seats are still free, confirm. Otherwise credit the paid amount to the wallet and tell the user.

**Content**

- Organizers publish tournaments by filling structured fields (dates, mode, time control, city, audience, rating range, sections, fee rules, dorm types, capacity) and uploading files (regulations, schedule, prizes, poster) as PDF, image or text. They never type long prose by hand.

### 12. Demo scope

| Status | Features |
| --- | --- |
| In | Public pages, tournament list with filters and sorting, tournament page with files, organizer profiles, sign-up, login, optional profile, registration with fee rules, dormitory and capacity, ZarinPal sandbox payment, wallet, commission ledger, organizer panel, admin panel, Persian and English, Jalali and Gregorian calendars, light and dark themes, responsive layout, demo guide page |
| In if time allows | Featured strip, blog, PWA install |
| Optional separate step | Daily chess puzzle |
| Out (only leave room in the architecture) | SMS and email codes, push notifications, reading chess-results automatically, personalized recommendations, subscriptions, internal ratings, online tournaments on lichess or chess.com, live streaming, shop |

### 13. Seed data and demo accounts

The seed script must be idempotent and runnable inside the production container. Use clearly fictional names and mark sample content with “(نمونه)” in Persian and “(sample)” in English. Do not use real federation names, real organizers or real people.

- All 31 provinces and at least 50 major cities with approximate coordinates.
- Three organizers with profiles, and one admin.
- About 12 tournaments across modes, time controls, provinces and audiences (open, women, seniors, youth age groups, rating-limited), with dates **relative to the seed time** so the demo never looks stale. Include a few past tournaments for organizer history, one full section, one tournament with dormitories, one online blitz, and one multi-section classical event with different fees per group.
- Sample uploaded files per tournament: a regulations PDF, a poster image, a text schedule. Generate small files once, commit them under `seed-assets/`, and copy them to the uploads folder when seeding.
- Top finishers for the past tournaments, two blog posts, three featured items.
- Demo accounts (document them in `README.md` and on the demo guide page): `admin_demo`, `organizer_demo`, `player_demo`, each with a simple password defined in the seed script. The player has a partly filled profile and a wallet balance of 500,000 Toman.

### 14. Security and quality rules

- Sessions: random 32-byte token in an `httpOnly`, `Secure`, `SameSite=Lax` cookie, only its hash stored in the database, 30-day expiry, deleted on logout.
- Rate limit login (5 failures per 15 minutes per username and IP), sign-up, the username check and the payment callback.
- Validate every input with zod on the server. Escape or sanitize all user-generated text. Render blog Markdown through a sanitizer.
- Uploads: maximum 10 MB, allow only `pdf`, `png`, `jpg`, `webp`, `txt`. Check the real file signature, not only the extension. Store under random names. Serve through a route that sets the correct `Content-Type` and `X-Content-Type-Options: nosniff`.
- Never trust client-side prices, amounts or roles. Recompute amounts on the server from the database.
- Do not log passwords, national IDs, merchant IDs, card hashes or session tokens.
- Add the correct indexes. Avoid N+1 queries on list pages. Paginate lists.
- Accessibility: semantic HTML, labels on every input, focus trap and Escape in dialogs, keyboard operable controls.
- Every page has loading, empty and error states, localized.

### 15. Working rules for the agent

1. Read this brief and `PROGRESS.md` completely before writing code. If a step prompt conflicts with the brief, follow the brief and say so.
2. Do only the current step. Do not build features from later steps. Do not refactor unrelated code.
3. Do not change the stack, add heavy dependencies, or introduce any external runtime service. Ask before adding a new dependency and justify it in one sentence.
4. Keep functions small and typed. No `any` unless commented. Write tests for business rules (money, fees, eligibility, capacity, payment finalization).
5. At the end of the step: run lint, typecheck, tests and `next build`. Fix everything. Then list the manual checks the human should run.
6. Update `PROGRESS.md` with: what is done, what is intentionally not done, exact commands to run, environment variables added, known issues, and the installed versions.
7. Make one commit for the step with a clear message.
8. If something is ambiguous, choose the simplest option that satisfies the brief, record the decision in `PROGRESS.md`, and continue. Ask the human only when a decision cannot be undone.

## 16. Deployment amendment: Vercel (overrides sections 2, 4 and 5 where they conflict)

- The app is deployed on Vercel (Hobby plan) from a GitHub repository. No Docker, Caddy or VPS in this build. Do not create Docker files.
- PostgreSQL is an external managed database (Neon or Supabase free tier). Use the pooled connection string in DATABASE_URL and the direct connection string in DIRECT_URL (set directUrl in the Prisma datasource). Run migrations and the seed from the developer machine against that database; never at request time.
- Serverless rules: no in-memory state shared between requests. Rate limiting and any counters must use the database. No background jobs or cron (reservation expiry is already lazy). No long-running work in a request.
- Files: StorageProvider must have two implementations from Step 3 on: local disk (development) and Vercel Blob (production), chosen by STORAGE_PROVIDER. Limit uploads to 4 MB so requests stay under the serverless request-size limit (check the current Vercel limit and adjust).
- The seed must upload its sample files through StorageProvider.
- APP_URL is the https://<project>.vercel.app address. The ZarinPal callback uses it.
- Keep everything served from the app's own origin (no external fonts, CDN or scripts).