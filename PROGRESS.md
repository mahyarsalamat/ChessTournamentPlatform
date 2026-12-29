# Progress

## Done

### Earlier steps (kept intact)
- Rebranded the app as **tchess** via a shared `SITE_NAME` across UI, metadata, manifest, and messages.
- Simplified sign-up to phone or email plus username and password with no verification step, guarded by
  `REQUIRE_VERIFICATION`.
- Added `npm run admin:create` using `ADMIN_USERNAME` and `ADMIN_PASSWORD` with Argon2id hashing and the
  `ADMIN` role.
- Removed demo/placeholder copy, the public guide and the old blog placeholders; updated deployment docs.

### Prompt 6 — Featured strip, blog, PWA

#### A. Featured strip
- Prisma models/enums: `FeaturedItem` (`tournamentId`, `kind` `FEATURED|PROMOTED|TOP_LEVEL`, `startsAt`,
  `endsAt`, `sortOrder`, `clicks`), `BlogPost`, `BlogCategory`, `BlogStatus`, `StoredFileKind.BLOG_COVER`;
  migration `20261229000000_featured_blog`.
- Business rules in `src/modules/featured/rules.ts` (pure, unit-tested): inclusive display window,
  eligibility (PUBLISHED, not ended, seats not full), ordered selection capped at 8, IP+item rate-limit
  bucket (30 clicks / 15 min).
- Public strip `getFeaturedStrip()` returns only eligible items whose window includes now, ordered by
  `sortOrder`; shown on Home and Tournaments list only.
- CSS-only slow marquee on fine pointers (LTR/RTL-aware keyframes, paused on hover/focus); horizontal
  scroll-snap row for touch and `prefers-reduced-motion: reduce`.
- Each item shows title, date, city, time-control badge and kind label ("Featured"/"Ad"; glossary
  `Featured` = `ویژه`, Persian `ویژه`/`تبلیغ`/`سطح بالا`).
- `FeaturedClickLink` sends a `navigator.sendBeacon` to `POST /api/featured/[id]/click` (cross-origin
  rejected, IP rate-limited with 429 + `Retry-After`, 404 for unknown ids) before navigating.
- Tournament cards render the "Featured" label slot when a card is featured (`FeaturedKindBadge`).
- Admin page `/panel/admin/featured` (`/api/panel/admin/featured`, `[id]`, `reorder`): add a currently
  eligible tournament, choose kind, display start/end (Tehran local inputs → UTC ISO), reorder, remove,
  and view click counts; statuses `active`, `scheduled`, `ended`, `ineligible`.

#### B. Blog
- `BlogPost` fields: `slug`, `titleFa`, `titleEn?`, `excerpt`, `bodyFa`, `bodyEn?`, `coverFileId?`,
  `category` (NEWS/ANNOUNCEMENTS), `status` (DRAFT/PUBLISHED), `publishedAt`.
- Admin pages `/panel/admin/blog` (list, create, edit, delete) with required Persian and optional English
  Markdown, live preview, cover upload through the shared upload validation (`png/jpg/webp` →
  `BLOG_COVER`), category/status/publish date; future-dated published posts are hidden publicly until
  their time arrives. API: `/api/panel/admin/blog`, `/api/panel/admin/blog/[id]`,
  `/api/panel/admin/blog/upload`.
- Public `/blog` (cards, category filter, 9 per page, empty state) and `/blog/[slug]` (sanitized
  Markdown, per-field English→Persian fallback with a small notice, metadata + Open Graph images);
  `notFound()` for drafts, future posts and missing slugs. Latest 3 published posts on Home.
- **Sanitized Markdown renderer without new dependencies:** `src/modules/blog/markdown.ts` escapes all
  input, renders only a safe subset (headings, paragraphs, line breaks, emphasis/strong, inline code,
  fenced code, blockquotes, ordered/unordered lists, horizontal rules) and only permits `http(s)` /
  relative / `mailto` URLs in links and images. Covered by `markdown.test.ts` (XSS/script/raw HTML,
  `javascript:`/`data:` rejection, attribute escaping, blocks). No new npm package was added.
- `sitemap.xml` includes static pages, published tournaments, organizers and visible published blog
  posts for both locales; `robots.txt` disallows `/panel`, `/api`, `/pay`, `/wallet`, `/profile`,
  `/registrations` (unprefixed and `/fa`/`/en` prefixed) and points to the sitemap.

#### C. PWA
- `src/app/manifest.ts` → `/manifest.webmanifest`: `name`, `short_name`, `id`/`start_url` `/fa`,
  `scope` `/`, `display: standalone`, `lang: fa`, `dir: rtl`, theme `#0f6b4f`, background `#f5f7f5`,
  icons 192/512 (`any`) + 512 (`maskable`).
- Committed icon generator `scripts/generate-icons.mjs` (`npm run icons:generate`) renders the same SVG
  logo geometry as `src/app/icon.svg` with a local Chrome/Edge headless screenshot into
  `public/icons/{icon-192,icon-512,icon-maskable-512,apple-touch-icon}.png`; verified dimensions and
  color types (RGBA for `any`, opaque RGB for maskable/apple). Apple touch icon wired in metadata.
- Hand-written `public/sw.js` (no build plugin): precaches `/offline.html`, manifest, logo and icons;
  cache-first for fonts/icons/`/icons/`/`/_next/static`/image extensions; network-first for anonymous
  public HTML (`/`, `/tournaments`, `/blog`, `/organizers` per locale) with cached copy or offline page
  fallback; never intercepts or caches `/api`, panel, auth, payment, wallet, profile or registration
  routes; never caches HTML when a `session`/`signup_step1` cookie or Authorization header is present;
  versioned cache name (`tchess-static-v1`) with old `tchess-*` cache deletion on activate.
- `public/offline.html`: branded bilingual fa/en offline page with retry and home links and safe-area
  padding. `ServiceWorkerRegister` registers `/sw.js` only when `NODE_ENV === "production"`.
- `InstallPrompt`: uses `beforeinstallprompt` (prevented, deferred, `prompt()`), hidden when standalone
  or dismissed, dismissal persisted in `localStorage` (`tchess:install-prompt-dismissed`); iOS Safari
  gets a Share → Add to Home Screen hint. Uses existing `common.install.*` messages.
- Safe-area insets in standalone CSS (`globals.css`); install prompt sits above the mobile bottom nav.
- No push notifications.

#### Data, seed and docs
- Seed adds 3 deterministic-ID featured items (Tehran Classical `FEATURED`, Tabriz Blitz `PROMOTED`,
  Online Rapid `TOP_LEVEL`) with active windows and upsert that preserves `clicks`, plus 2 published
  sample blog posts (Announcements + News) with covers reused from `seed-assets/` as `BLOG_COVER`.
  Summary logs featured and blog counts.
- `reset-demo.ts` deletes `featuredItem` and `blogPost` rows and keeps blog cover files referenced in
  `pruneUnreferencedFiles`.
- Messages fa/en (`blog.json`, `common.install.*`, `tournaments.featured.*`, `panel.featured.*`,
  `panel.blogAdmin.*`, new error keys) with key parity verified.
- `README.md` updated (public/admin features, scripts, limitations; blog removed from limitations, push
  notifications kept).

### Tests added (Vitest, node environment, no DB)
- `src/modules/featured/rules.test.ts` — window endpoints, eligibility, selection ordering/limit/filtering,
  click bucket and rate-limit behavior.
- `src/modules/featured/schemas.test.ts` — window order, kinds, dates, reorder duplicates/empty.
- `src/modules/blog/rules.test.ts` — visibility for draft/future/published boundaries, locale fallback
  flag.
- `src/modules/blog/schemas.test.ts` — list query parsing, slug/content validation, optional English
  fields, category/status/date.
- `src/modules/blog/markdown.test.ts` — XSS/script escaping, raw HTML as text, unsafe URL rejection,
  safe links/images, blocks and inline formatting.

### Prompt 8 - Daily chess puzzle

#### A. Data model and pure rules
- Prisma models: `Puzzle` (`title?`, `startFen`, `solutionMoves` UCI array, `sortOrder`, `activeFrom`,
  `activeUntil?`), `PuzzleAttempt` (`puzzleId` cascade, anonymous `visitorId`, optional `userId` set-null,
  `currentStep`, `mistakes`, `hints`, `hintStep?`, `solvedAt?`, unique `[puzzleId, visitorId]`),
  `PuzzleSettings` singleton (`defaultDurationValue`, `defaultDurationUnit` `HOURS|DAYS`, default 1 day)
  with `createdAt`/`updatedAt` and indexes on all three. Migration: `20261229010000_puzzles`.
- `src/modules/puzzles/pgn.ts` (self-contained): multi-game PGN splitting, BOM handling, per-game
  `parseError`, FEN validation (`invalidFen`, including `SetUp "1"` without FEN), main-line SAN validation
  via chess.js (`illegalMove`), at least one player move (`noPlayerMove`), comments/variations ignored,
  `Event` then `White` title fallback (200 chars), UCI solution moves; reports accepted and rejected games
  with 1-based game numbers.
- `src/modules/puzzles/schedule.ts` (self-contained): `Asia/Tehran` wall-clock helpers without hard-coded
  offsets, `nextTehranMidnight`, calendar-day and elapsed-hour durations, import windows in file order,
  current-puzzle selection (latest active `activeFrom`, tie by `sortOrder`/id; before first / after last
  loops to the first puzzle), upcoming count (`activeFrom > now`, warning threshold 3), countdown target.
- `src/modules/puzzles/solver.ts`: reconstructs position from `startFen` + solved prefix, identifies the
  player color from the side to move, checks UCI moves server-side, requires explicit promotion suffix,
  auto-applies the stored opponent reply, tracks mistakes/hints/solved state, reveals only the hint's
  `from` square, and produces a safe view without solution moves. Input schemas in `schemas.ts`.

#### B. Service, APIs and visitor identity
- `src/modules/puzzles/service.ts`: public home state, admin preview, move/hint transactions, PGN import
  transaction (only accepted games stored, audit log `PUZZLES_IMPORTED`), admin list with statuses/current
  id/upcoming warning/solved counts, schedule update, delete, reorder (`PUZZLE_UPDATED`,
  `PUZZLE_DELETED`, `PUZZLES_REORDERED` audit logs).
- Public APIs: `POST /api/puzzle/[id]/move` and `POST /api/puzzle/[id]/hint` reject cross-origin requests,
  set the httpOnly `puzzle_visitor` cookie lazily on writes (32-char random ID, `SameSite=Lax`, 1 year,
  `Secure` on secure hosts), and never return the solution. Move responses distinguish 200 wrong
  (`correct: false`, increments mistakes, keeps position), 200 correct (`opponentReply?`, `solved`),
  400 malformed/illegal move (no state change), 404 missing, 409 already solved; hint returns only
  `from` and counts once per step.
- Admin APIs under `/api/panel/admin/puzzles` (`GET`/`POST` multipart `.pgn` up to 2 MB, `[id]`
  `PATCH`/`DELETE`, `reorder` `POST`) with admin authorization and shared errors.
- Visitor helpers in `src/modules/puzzles/visitor.ts`; server components read the cookie without setting it.

#### C. UI and assets
- Home page renders the section inside `#puzzle-slot` as the last element above the footer (hidden when
  no puzzle exists) with title, subtitle, board and status. `PuzzleWidget` (client) uses dynamically
  imported `chessground` with locally computed legal destinations, drag/click moves, promotion choice
  overlay, animated opponent reply, wrong-move try-again state, hint highlight/count, text UCI input
  with validation, solved message with mistakes, solved count, countdown with `router.refresh()` at zero,
  and a preview mode without countdown. Board wrapper is `dir="ltr"` with square responsive cells.
- Self-hosted board CSS copied to `src/app/chessground/`: `chessground.base.css`,
  `chessground.cburnett.css` (cburnett piece SVGs as data URIs), and authored `chessground.theme.css`
  using theme tokens for light/dark; all three imported in `src/app/[locale]/layout.tsx`.
- Admin UI `/panel/admin/puzzles`: PGN upload with accepted/rejected report (game number, reason,
  detail), upcoming warning when fewer than 3 future puzzles remain, list with status/current badges,
  start time (Tehran `datetime-local`) + custom duration in hours/days, move up/down reorder, preview
  link, and delete confirm. Preview page `/panel/admin/puzzles/[id]/preview` reuses the widget.
  Panel nav and admin overview link to puzzles.
- Messages: new `puzzle` namespace (fa/en, 31 keys each) registered in `src/lib/i18n/request.ts`; panel
  `puzzles` keys plus `nav.adminPuzzles` and error keys (`invalidDuration`, `invalidDurationUnit`,
  `invalidMove`, `noGames`) in both locales.

#### D. Seed and docs
- `seed-assets/daily-puzzles-sample.pgn` contains five simple valid puzzles (standard start, custom FEN,
  white and black to move, mate-in-1 and promotion with opponent reply). The seed parses and asserts
  5 accepted / 0 rejected, schedules them on consecutive Tehran days from the next midnight (1-day
  durations), and upserts deterministic IDs `seed-puzzle-1..5`; summary logs the count.
- `reset-demo.ts` deletes `puzzleAttempt` then `puzzle` before users; seed re-creates the five puzzles.
- `README.md` documents the feature, admin flow, seed, limitations, and records chess asset licenses:
  chessground GPL-3.0-or-later, cburnett piece artwork GPL-2.0-or-later / CC BY-SA 3.0, chess.js
  BSD-2-Clause, `@mliebelt/pgn-parser` Apache-2.0. Public demo-guide page remains disabled, so the README
  serves as the demo guide note.

### Tests added (Vitest, node environment, no DB) - Prompt 8
- `src/modules/puzzles/pgn.test.ts` - valid game/UCI/title, title fallback, FEN + side to move, comments
  and variations ignored, multiple games with mixed rejections, malformed chunk, BOM/empty, SetUp without
  FEN.
- `src/modules/puzzles/schedule.test.ts` - Tehran midnight boundaries, calendar days/hours, import
  windows, selection before/between/overlap/after-loop/open-ended/empty, upcoming count, countdown.
- `src/modules/puzzles/solver.test.ts` - correct moves/opponent replies, odd/even solution endings,
  wrong move mistakes, illegal/malformed no-op, white/black promotion and required suffix, castling,
  already solved, hint counting per step, safe view without solution moves.
- `src/modules/puzzles/schemas.test.ts` - move normalization, schedule validation, reorder uniqueness.

## Not done

- **Remote deployment and live smoke test were not run:** the Vercel CLI is not installed in this
  environment and `VERCEL_TOKEN` / `BLOB_READ_WRITE_TOKEN` are unset, so no redeploy or production smoke
  check against Vercel was attempted.
- Admin CRUD flows against PostgreSQL were not driven through a browser; authorization was spot-checked
  via HTTP (unauthenticated page redirects to login, API returns 401).
- Service worker/install prompt/offline behavior were not verified in a real browser during this session.
- No push notifications (intentionally out of scope) and no automatic chess-results reading,
  recommendations or subscriptions (unchanged limitations).
- **Prompt 8 remote deployment and live smoke test were not run:** the Vercel CLI is not installed and
  `VERCEL_TOKEN` / `BLOB_READ_WRITE_TOKEN` are unset, so no redeploy or `scripts/smoke.sh` against Vercel
  was attempted; the production build and local HTTP smoke were run instead.
- Puzzle board interactions (drag/click, promotion overlay, hint pulse, countdown refresh) were verified
  by unit tests, build and API/HTML checks rather than an automated real-browser test; admin puzzle CRUD
  was verified via HTTP against the local production server.

## Local verification performed

- `npm.cmd run db:migrate` applied `20261229000000_featured_blog` to the local `chess_dev` database.
- `npm.cmd run db:seed` ran twice; second run kept counts identical (3 featured items, 2 blog posts,
  52 stored files), confirming idempotent upserts and cover reuse.
- Production server smoke on `127.0.0.1:3100`: `/manifest.webmanifest`, `/robots.txt`, `/sw.js`,
  `/offline.html`, `/sitemap.xml`, `/fa`, `/en/blog`, `/fa/tournaments`, seeded blog post pages in both
  locales all returned 200; sitemap included `/fa/blog` and the seeded post slug; home and tournaments
  rendered the featured strip while the tournament detail page did not; `POST /api/featured/<unknown>/click`
  returned 404 and the seeded item click returned 200 `{ ok: true }`; unauthenticated
  `/api/panel/admin/featured` returned 401.

### Prompt 8 local verification
- `npm.cmd run db:migrate` applied `20261229010000_puzzles`; `prisma migrate status` reports all 9
  migrations applied and the database schema up to date.
- `npm.cmd run db:seed` ran twice; both runs logged the same counts including `5 puzzles`.
- `npm.cmd run check:messages`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run test`
  (39 files / 264 tests) and `npm.cmd run build` all passed.
- Local production server on `127.0.0.1:3100`: `/api/health` 200; `/fa` and `/en` home 200 and render
  the puzzle section/board (also with visitor attempt solved state); HTML contains no `solutionMoves` or
  sample solution move `h5f7`.
- Visitor flow via cookie jar: wrong legal move returned 200 `correct:false, mistakes:1`; hint returned
  `from:"e2", hints:1`; correct moves returned forced opponent replies; illegal/missing-promotion-suffix
  moves returned 400 `illegalMove`; promotion `f7f8q` solved with reply `a8a7`; solved puzzle repeats
  returned 409 `alreadySolved`; solved count updated.
- `scripts/smoke.sh http://127.0.0.1:3100` (Git Bash): `/api/health`, `/fa`, `/en`, `/fa/tournaments`,
  `/en/tournaments` passed; the `/fa/wallet` login-redirect check failed before reaching the later
  steps (pre-existing behavior: `wallet`/`registrations` wrap `requireUser` in a Suspense boundary, so
  Next.js 16 streams HTTP 200 with `<meta http-equiv="refresh" content="1;url=/fa/login?next=...">`
  instead of a 3xx; both pages were untouched by this step). The remaining checks were run manually and
  pass: `/api/payments/callback` 303, tournament detail
  `/fa/tournaments/tehran-classical-championship-sample` 200.
- Admin flow with `admin_demo` session: unauthenticated `/api/panel/admin/puzzles` returned 401;
  `GET` listed 5 seeded puzzles (`currentId: seed-puzzle-1`, `upcomingCount: 5`, no warning); multipart
  upload of a mixed 2-game PGN returned 201 with 1 accepted / 1 rejected (`invalidFen`), stored only the
  accepted puzzle, then `PATCH` schedule and `DELETE` succeeded; wrong extension returned 400
  `UNSUPPORTED_TYPE`; admin page and preview page returned 200 in fa/en (missing preview shows the panel
  not-found UI).

## Commands

```powershell
npm.cmd run lint            # ESLint, zero warnings
npm.cmd run typecheck       # next typegen + tsc --noEmit
npm.cmd run test            # Vitest (39 files, 264 tests)
npm.cmd run db:seed         # idempotent seed (includes 5 sample puzzles)
npm.cmd run check:messages  # fa/en message key parity
npm.cmd run build           # production build
npm.cmd run icons:generate  # regenerate PWA icons (needs local Chrome/Edge), already run
```

## Environment variables

Prompt 8 added no new environment variables. Existing variables used by this feature:
`APP_URL` (sitemap/robots/manifest metadata), `DATABASE_URL` / `DIRECT_URL` (migration, seed, runtime),
and storage variables for seeded blog covers (`STORAGE_PROVIDER`, `UPLOAD_DIR`, `BLOB_READ_WRITE_TOKEN`,
`BLOB_ACCESS`).

## Known issues

- The custom Markdown renderer intentionally supports a small subset (no tables, nested lists, raw HTML,
  or reference-style links/images); raw HTML is displayed as escaped text. This is deliberate to avoid a
  new dependency and sanitizer surface.
- The service worker only caches public HTML paths listed in `PUBLIC_PAGE_PATTERNS`; other pages fall
  back to `/offline.html` while offline. Cached public HTML is stored per exact URL in a single versioned
  static cache; bumping `CACHE_VERSION` drops it.
- Icon generation depends on a locally installed Chromium browser; it is a build-time developer script
  only and the generated PNGs are committed.
- Click tracking is best-effort (`sendBeacon`); browsers may drop the beacon when the tab closes quickly.
- Seed blog covers are sample poster assets; a missing `seed-assets` file would fail the seed as before.
- `/sitemap.xml` is a statically generated route (existing behavior); dynamic tournaments/organizers/blog
  posts are read at build time, so content published after a build appears only after a rebuild/redeploy.
- Puzzle progress is anonymous and cookie-based (`puzzle_visitor`); clearing cookies allows a fresh
  attempt, and the solved count counts solved visitor attempts for that puzzle. Countdown relies on the
  browser clock, refreshes once when it reaches zero, and is hidden for open-ended or looped puzzles.
- The batch default puzzle duration is stored in `PuzzleSettings` (1 day) but has no admin settings UI;
  admins can edit each puzzle's schedule/duration individually. Puzzle creation is PGN import only.
- Chessground is GPL-3.0-or-later and the bundled cburnett piece set is GPL-2.0-or-later / CC BY-SA 3.0;
  redistributing the combined application must respect those licenses (see README).

## Versions

- Node v24.19.0, npm 11.17.0
- Next.js 16.5.3, React 19.3.1, TypeScript 5.9.3, Tailwind CSS 4.3.5, next-intl 4.17.5
- Prisma 6.19.3 (`@prisma/client` 6.19.3), Zod 4.6.7, Vitest 5.1.2, ESLint 9.39.5
- **No dependencies added or removed** for Prompt 6; Markdown rendering and sanitization are in-repo
  (`src/modules/blog/markdown.ts`), the service worker is hand-written (`public/sw.js`), and PWA icons
  come from the committed `scripts/generate-icons.mjs` script.
- Database migration: `20261229000000_featured_blog` (Prompt 6); `20261229010000_puzzles` (Prompt 8)
- Prompt 8 added: `chess.js@1.4.0` (BSD-2-Clause), `@mliebelt/pgn-parser@1.6.0` (Apache-2.0),
  `chessground@9.2.1` (GPL-3.0-or-later; cburnett piece set GPL-2.0-or-later / CC BY-SA 3.0)
