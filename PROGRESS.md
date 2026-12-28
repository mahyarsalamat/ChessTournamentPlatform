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

## Not done

- **Remote deployment and live smoke test were not run:** the Vercel CLI is not installed in this
  environment and `VERCEL_TOKEN` / `BLOB_READ_WRITE_TOKEN` are unset, so no redeploy or production smoke
  check against Vercel was attempted.
- Admin CRUD flows against PostgreSQL were not driven through a browser; authorization was spot-checked
  via HTTP (unauthenticated page redirects to login, API returns 401).
- Service worker/install prompt/offline behavior were not verified in a real browser during this session.
- No push notifications (intentionally out of scope) and no automatic chess-results reading,
  recommendations or subscriptions (unchanged limitations).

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

## Commands

```powershell
npm.cmd run lint            # ESLint, zero warnings
npm.cmd run typecheck       # next typegen + tsc --noEmit
npm.cmd run test            # Vitest (35 files, 226 tests)
npm.cmd run check:messages  # fa/en message key parity
npm.cmd run build           # production build
npm.cmd run icons:generate  # regenerate PWA icons (needs local Chrome/Edge), already run
```

## Environment variables

No new environment variables were added. Existing variables used by this feature:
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

## Versions

- Node v24.19.0, npm 11.17.0
- Next.js 16.5.3, React 19.3.1, TypeScript 5.9.3, Tailwind CSS 4.3.5, next-intl 4.17.5
- Prisma 6.19.3 (`@prisma/client` 6.19.3), Zod 4.6.7, Vitest 5.1.2, ESLint 9.39.5
- **No dependencies added or removed** for Prompt 6; Markdown rendering and sanitization are in-repo
  (`src/modules/blog/markdown.ts`), the service worker is hand-written (`public/sw.js`), and PWA icons
  come from the committed `scripts/generate-icons.mjs` script.
- Database migration: `20261229000000_featured_blog`
