## [2026-12-13] - Make README screenshots render everywhere
**What changed:** Changed the five README screenshot sources from repository-relative paths to absolute jsDelivr CDN URLs for the same committed files, and noted that the originals live under `docs/screenshots/`.
**Why:** Repository-relative images render on github.com but break in clients and networks that do not resolve relative paths or cannot reach `raw.githubusercontent.com`.
**Impact:** Documentation only; no image content changed and the files remain committed under `docs/screenshots/`.
**Follow-ups:** If the screenshots are replaced, update the `@main` CDN paths or pin them to the new commit.

## [2026-12-13] - Finalize the verified revision
**What changed:** Updated `docs/test-report.md` and the repository TODO to name `cf3dc13` as the final verified code revision and recorded that a second event-seed run left every seeded start time unchanged.
**Why:** The submission report must point at the code that was actually tested, including the non-destructive seed fix.
**Impact:** Documentation only; no source, configuration or test changed.
**Follow-ups:** None.

## [2026-12-13] - Document the deferred optional scope
**What changed:** Added a "Deferred optional enhancements" section to `README.md` and the repository TODO covering interactive maps, admin catalogue extensions and bundle optimization. The existing event-detail map item is now labelled as deferred rather than pending work.
**Why:** Feature development stopped for submission, so the remaining optional items must read as deliberate scope decisions rather than unfinished requirements.
**Impact:** Documentation only; no source, configuration or test changed.
**Follow-ups:** None.

## [2026-12-13] - Record the final verification transcript
**What changed:** Added `prompts/09-object-storage-and-final-verification.md` and indexed it. Updated `docs/test-report.md` to name the verified code revision `196ff49` and its 357 API plus 232 web tests, and updated the repository TODO to record the completed setup, security, transcript and release checks.
**Why:** The assessment requires every AI session to be preserved and the test report and checklist to describe the submitted revision, not an earlier one.
**Impact:** Documentation only; no source, configuration or test changed. The transcript is the generated OpenCode session export with descriptive naming.
**Follow-ups:** None.

## [2026-12-13] - Preserve the final AI transcripts
**What changed:** Exported and indexed the remaining project sessions as renamed Markdown transcripts: `prompts/05-move-design-files-and-transcript-index.md`, `06-booking-unknown-outcome.md`, `07-minio-event-image-uploads.md` and `08-publish-eventra-repository.md`. Updated `prompts/readme.md` with the new session table.
**Why:** The assessment requires every AI session to be preserved, not just the early milestone summaries. The new exports cover Phase 16.1 media uploads, the lost-response booking fix, the design-file move and the final publishing/setup audit.
**Impact:** Documentation only; no source, configuration or test changed. The transcripts are unmodified OpenCode exports apart from descriptive filenames and contain no credentials, tokens or private keys.
**Follow-ups:** Export a fresh transcript if further code changes are made after this revision.

## [2026-12-13] - Submission hardening, verification evidence and larger nav logo
**What changed:** Increased the navigation wordmark from 24px to 36px while leaving the compact footer mark unchanged. Redacted uploaded media keys from request logs (`GET /api/media/<key>` is logged as `/api/media/:key`) and added a logger regression test. Made orphan cleanup recognize app-absolute `https://host/api/media/...` references and both the configured and legacy `/api/media` prefixes, so a cleanup run or a `STORAGE_PUBLIC_PATH` change cannot delete a live image; expanded cleanup tests. Production environment validation now rejects the local `minioadmin` credentials and requires HTTPS for a non-loopback storage endpoint. Moved the design reference exports from `temp/` to `docs/design/` so submission documentation is self-contained. Added the committed test report (`docs/test-report.md`), tracked final screenshots under `docs/screenshots/`, a README screenshots section, repository/test-report links, expanded My AI Usage, current TODO status, and the missing dated CHANGELOG headings/updated test count.
**Why:** Independent final reviews found submission blockers in evidence/packaging and three hardening gaps: media keys could leak through logs, absolute or legacy media URLs could be treated as orphans, and production could boot with the local MinIO credentials over plain HTTP. The larger logo improves navigation legibility at desktop and mobile widths.
**Impact:** API suite: 36 files / 357 tests pass uncached; web suite: 24 files / 232 tests pass; lint, typecheck and production build pass. Playwright MCP verified customer/admin flows, uploads and failures, 1440/390 layouts, keyboard basics and console/network cleanliness against the real API, PostgreSQL and MinIO. The only build warning is the existing 522.60 kB bundle-size advisory.
**Follow-ups:** Booking remains non-idempotent server-side; the client marks lost responses unknown instead of retrying. Cleanup is still an external command. Media reads remain public through opaque keys.

## [2026-12-13] - Keep sample events stable across setup runs
**What changed:** `apps/api/src/seed/run-event-seed.ts` now uses an empty `update` in its upsert, so the seed only creates sample events that are missing. `scripts/lib/summary.mjs` also notes that Vite prints its actual port when 5173 is busy instead of implying the default is guaranteed.
**Why:** `pnpm setup` seeds on every run and `sample-events.ts` derives `startsAt` from the current time. Rewriting existing rows shifted every seeded start time on each setup and reverted a developer's edits to a seeded event, which violates the non-destructive requirement. Capacity, availability and bookings were already untouched.
**Impact:** `apps/api/src/seed/run-event-seed.ts`, `scripts/lib/summary.mjs`. Existing sample events and their dates now survive repeated setup runs; user-created events, bookings and inventory are unaffected. Verified on a scratch database: two consecutive seed runs kept all four `startsAt` values identical and preserved a manually edited event name, with 4 rows and 3 applied migrations.
**Follow-ups:** Editing `sample-events.ts` no longer updates rows that already exist; delete a seeded event deliberately if you want the new sample content.

## [2026-12-13] - One-command local setup
**What changed:** Added `scripts/setup.mjs`, `scripts/dev.mjs` and shared helpers under `scripts/lib/` so `pnpm setup` checks Node/pnpm/Docker prerequisites, installs dependencies, creates `apps/api/.env` and `.env.test` from their examples only when missing, builds `@app/contracts`, starts PostgreSQL and MinIO with Docker Compose, waits for `pg_isready` and `minio-init`, generates the Prisma client, applies pending migrations with `prisma migrate deploy`, seeds the admin and sample events, prints the URLs and local sign-in details, and starts the API and web app in the foreground. Root `dev` now runs `scripts/dev.mjs`, which re-checks Docker, ensures the containers and bucket, then starts Turborepo; `dev:app` keeps the raw `turbo run dev`. Added `db:generate` and `db:migrate:deploy` to `apps/api/package.json`, a Quick Start section to `README.md`, and the final test report with screenshots under `docs/`.
**Why:** Reviewers need one command from a fresh clone to a running application. Re-running setup or `pnpm dev` must be safe: existing env files, credentials, database rows, bookings and Docker volumes are preserved, migrations only move forward, and seeding is idempotent.
**Impact:** `scripts/`, root and API `package.json` scripts, `README.md`, `docs/`. No new dependencies, no application-code changes, no change to booking, inventory or authentication behavior. Destructive commands (`docker compose down`, volume removal, `prisma migrate reset`, `db push --force-reset`) are deliberately absent.
**Follow-ups:** Uploaded objects and `pgdata`/`miniodata` remain on named volumes; `docker compose down -v` is the explicit way to discard local data.

## [2026-12-13] - Stop retrying bookings with an unknown outcome
**What changed:** Changed `EventBookingPanel` so a booking POST whose response is lost (`ApiError` status 0) or unreadable (`INVALID_RESPONSE` on a success status) is treated as an unknown outcome instead of a retryable failure. The panel now says the booking may have gone through, links to `/bookings` ("Check My Bookings"), closes the form for the rest of the visit, and disables the submit and quantity controls with "Booking status unknown". Replaced the old network-retry unit test with `it.each` coverage for a dropped response and an unreadable success body, both asserting one POST and no "Try again"; added a definite 500 test that still offers and completes a retry. Insufficient-seat, started-event, validation, 401 and 404 handling are unchanged. Upload work in the tree was not touched.
**Why:** A lost response cannot distinguish "not committed" from "committed but unacknowledged". The old "Try again" action posted a second booking, which PostgreSQL reproduced as two confirmed bookings and two deducted seats.
**Impact:** `apps/web/src/features/events/components/event-booking-panel.tsx` and its `__tests__/event-booking-panel.test.tsx`. Web suite: 24 files / 232 tests pass; typecheck, lint and production build pass. Playwright MCP against an isolated `tickets_dupe_verify` database intercepted one `POST /api/events/:id/book`, let it reach the API, then failed the browser response: the page showed the unknown-outcome alert, no retry button, a `/bookings` link and disabled controls, while one browser request was sent. Read-only SQL showed exactly one `CONFIRMED` booking with one ticket, `unitPriceMinor`/`totalPriceMinor` 89900, and seats 80 → 79.
**Follow-ups:** This prevents the duplicate from the client but does not make the endpoint idempotent. A server-side idempotency key would allow a safe automated retry and can be considered separately.


## [2026-12-13] - Event media uploads with MinIO
**What changed:** Added S3-compatible object storage to the local stack. `docker-compose.yml` now runs MinIO (pinned Chainguard build, because the upstream `minio/minio`/`minio/mc` repositories were withdrawn in 2026) with a `miniodata` volume, a health check and an idempotent `minio-init` service that creates the `event-media` bucket. Added `StorageAdapter`, an S3 implementation configured by `STORAGE_*` settings, and a `media` module with admin-only `POST /api/media`, public `GET /api/media/:key`, MIME plus magic-byte validation for JPEG/PNG/WebP, a 5 MB limit, and SVG/signature mismatch rejection. Keys are `event-<uuid>.<ext>` and the database stores only `/api/media/...` in the existing cover/gallery columns. Added cover and gallery upload controls with XHR progress, previews, removal, duplicate-filename handling, eight-image limits and specific 413/415/400/401/403/502 copy while keeping the URL inputs. Added `db:cleanup:uploads`, which preserves every key referenced by any event (archived included), ignores non-upload keys and deletes only unreferenced objects older than 24 hours. Updated environment examples, README setup/storage/backup/reset documentation, AGENTS instructions, both TODO files and the planning documents.
**Why:** Organisers need real uploads rather than URL-only metadata, and reviewers need a locally runnable stack with no account or paid service. Storing stable application-relative references keeps MinIO credentials and host details out of PostgreSQL and the browser, while the adapter keeps AWS S3, R2 and other providers a configuration change away.
**Impact:** API suite: 36 files / 354 tests pass uncached; web suite: 24 files / 230 tests pass at this commit; lint, typecheck and production builds pass. Playwright MCP verified against the real API, PostgreSQL and MinIO: PNG cover and WebP gallery uploads (`201`), two files with the same filename producing distinct URLs, previews and detail-page rendering with non-zero image widths, an SVG rejection (`415`), a 5 MB+ rejection (`413`), storage outage (`502`) and recovery, removal and the eight-image limit, and existing `/images/...` seed images still loading. Unauthorized requests verified anonymous `401`, ordinary-user `403`, missing and untrusted `Origin` `403`. A real MinIO restart and a PostgreSQL+MinIO restart kept every uploaded URL at `200`. Temporary users, event, uploads and verification files were removed.
**Follow-ups:** Uploaded bytes are not resized, thumbnails generated, metadata-stripped, virus-scanned or CDN-served; media reads are public through opaque keys. Cleanup is an external command, not a worker.


## [2026-12-13] - Record the design demo's authorship
**What changed:** Added a provenance line to `temp/README.md` stating that the Turnstile demo was first generated with Claude and then fully customized with ChatGPT 6.2 Sol, with `inst.md` as the written brief produced by that pass.
**Why:** The exports are kept for provenance, so who and what produced them belongs next to the files rather than in commit archaeology.
**Impact:** Documentation only; no source, configuration or test changed, and no suite was affected.
**Follow-ups:** None.


## [2026-12-13] - Add the fourth AI transcript
**What changed:** Added `prompts/04-booking-history-and-admin-management.md`, the original OpenCode export covering the frontend booking history and cancellation, the admin dashboard with create/edit, add seats and archive, the Playwright verification against the live API, and the Phase 15 commits. Indexed it in the `prompts/readme.md` session table and switched that table to unpadded pipes so one long scope cell no longer sets the width of every row.
**Why:** `prompts/` is the assessment's chronological record of AI-assisted development, and its index must list every exported session.
**Impact:** Documentation only. Transcript content is unmodified; no source, configuration or test changes.
**Follow-ups:** Export a new transcript at the next major milestone: the assessment wrap-up and documentation pass.


## [2026-12-13] - Design reference exports under temp/
**What changed:** Moved the untracked frontend design exports `even-desin.html`, `frontend-desing.html` and `inst.md` from the repository root into `temp/`, and added `temp/README.md` describing what each file is, that the two HTML files differ only in title and default route, and that nothing there is imported, bundled, linted or served.
**Why:** They are provenance for the implemented frontend, not part of the workspace, and leaving them at the root implied they were build inputs.
**Impact:** Documentation and file layout only; contents are byte-identical, filenames including their spelling are preserved, and no source, configuration or test changed. No suite was affected.
**Follow-ups:** Treat `temp/` as reference material; delete or relocate it if the repository should not keep the prototype exports.


## [2026-12-13] - Admin dashboard and event management
**What changed:** Replaced the `/admin` placeholder with the upcoming-catalogue management dashboard. Added `useAdminEvents` (session/role-aware loading, background refresh), `admin-filters`, a responsive real table plus stacked mobile cards, and three derived metrics (upcoming events, available seats, sold out). Added self-contained create/edit dialogs covering event code, name, venue, category, local start time, ticket price, description, cover and gallery URLs with previews, and paired coordinates. Capacity is create-only; edit shows the read-only inventory and sends no capacity. Metadata is sent explicitly so blanks clear to `null` and an empty gallery to `[]`, while an untouched start sends the stored instant so metadata edits cannot trip rescheduling. Added a dedicated add-seats dialog with live resulting capacity, client overflow protection and server refresh, and an archive confirmation explaining discovery removal, code reservation and booking-history retention. Error mapping covers duplicate codes, confirmed-booking reschedule and archive blocks, started events, capacity overflow, 401/403, 404, validation, network and 5xx. The dashboard states that it reads the upcoming discovery catalogue rather than a historical inventory.
**Why:** Organisers need to create and maintain the live catalogue, but the frontend has no historical event endpoint; presenting the upcoming list as complete or inventing analytics would misstate what the API owns.
**Impact:** Web suite: 23 files / 223 tests pass; API suite remains 33 files / 325 tests; lint, typecheck and production build pass. Playwright MCP verified against the live API: a normal USER saw "Admins only"; an ADMIN created an event with a cover, two gallery URLs, description and coordinates and found it in discovery; editing changed name and price and explicitly cleared the description, coordinates and one gallery URL while preserving the start instant and capacity; a duplicate event code produced the code field error; blank forms and an unsafe `javascript:` cover URL were rejected client-side; adding 3 seats moved capacity and availability from 5 to 8 and updated the metrics; a capacity-at-ceiling event rejected another seat with a field error and now shows no impossible preview; a confirmed booking blocked both rescheduling and archiving with specific messages; after cancelling the booking the archive succeeded and the row and discovery entry disappeared; mobile 390px switched to labelled cards with no overflow, the create dialog fit the viewport, released focus on Escape and trapped Tab. All temporary events were archived through the API, SQL confirmed capacity = availability and zero confirmed bookings, and discovery returned to its four seed events. The only console errors were expected 401/404/409 responses from deliberate checks and stale HMR history; there were no React exceptions.
**Follow-ups:** The dashboard cannot manage past or archived events because `GET /api/events` is upcoming-only; a dedicated admin inventory endpoint would need approval. Uploads, object storage, maps and analytics remain unimplemented. Creating an event with a past start time is possible through the contract but it immediately disappears from this dashboard and discovery.


## [2026-12-13] - Personal booking history and cancellation
**What changed:** Replaced the `/bookings` placeholder with the complete history page. Added `useBookings` (session-scoped `GET /api/bookings/me`, background `refresh`, dedicated expired-session state), pure `booking-filters` views (All, Upcoming, Past, Cancelled with documented overlap), a perforated `BookingCard` using the stored unit price, total, booked date, reference and text status, and a native-dialog `CancelBookingButton` with explicit "all tickets will be cancelled" copy. Cancellation is offered only for confirmed bookings whose event has not started, is guarded by pending state and an in-flight ref, refreshes history after success, and maps `BOOKING_ALREADY_CANCELLED`, `EVENT_ALREADY_STARTED`, 403, 404, 401, network and 5xx failures. Stale-eligibility refreshes are deferred until the dialog closes so the card cannot unmount the explanation; the dialog traps Tab, locks page scroll, closes on Escape/backdrop and returns focus to its trigger. After success the page announces the change, refreshes the list and focuses the heading. Moved the shared clock hook to `src/lib/use-now.ts` and added an optional kicker override to `StatePanel` for the "Session ended" state.
**Why:** The history is the user's record of what they paid, including cancelled and past bookings, and cancellation must never trust stale on-screen eligibility or silently lose the server's response.
**Impact:** Web suite: 18 files / 122 tests pass; API suite remains 33 files / 325 tests; lint, typecheck and production build pass. Playwright MCP verified against the live API: the browser user's history contained 11 records while a second user's single booking stayed invisible; All/Upcoming/Past/Cancelled returned 9/2/1/7 at the time of the check with correct `aria-pressed`; a real cancellation of a 3-ticket booking produced exactly one `POST` from a double click, kept the stored ₹1,950 total, changed the card to Cancelled with no action, announced the release, moved focus to the heading, and restored availability in the database (offset by the other user's confirmed seat); a repeat request returned `409 BOOKING_ALREADY_CANCELLED`; a dialog left open while another session cancelled returned 409, kept the message visible, disabled confirmation, refreshed on close and removed the action; a mid-session logout produced the dedicated "Session ended" state and a full-reload sign-in that restored the page; Tab stayed inside the two dialog actions and Escape returned focus to the trigger; the sticky-free single-column mobile layout at 390px had no overflow. All temporary bookings were cancelled through the API, the four temporary events archived, and SQL confirmed capacity/availability, zero confirmed bookings and the four seed events remaining.
**Follow-ups:** Refunds, payments, QR codes and ticket downloads are deliberately absent. Filters are local because the endpoint returns the whole history. The history necessarily includes cancelled bookings for archived events through the small event summary; those cards do not link to the archived detail route. Admin management remains the next phase.


## [2026-12-13] - Event details and ticket booking
**What changed:** Replaced the `/events/:id` marker with a real detail page and booking flow. Added `useEvent` (id-scoped loading, not-found for missing/archived/malformed ids, background `refresh`), `useNow` (interval, focus and visibility clock) and exact minor-unit formatting for server totals. The page follows the reference: breadcrumb, sand cover card with category/closed badges, oversized heading and wide cover, description, supplied-image gallery, event information, and a ticket pass that is first in the DOM on phones and a sticky right rail on desktop. Added an accessible native-dialog gallery viewer with focus trapping, Escape/arrow keys, scroll lock and focus return. The booking panel provides a labelled quantity stepper bounded by displayed availability, exact BigInt total preview, pending/in-flight duplicate protection, and a receipt showing the server's booking id, event, quantity, unit price and `totalPriceMinor`, with links to `/bookings` and "Book more tickets". Conflicts (`INSUFFICIENT_SEATS`, `EVENT_ALREADY_STARTED`) refresh inventory and clamp quantity; 401 offers a reload-based sign-in, 404 offers the catalogue, validation messages and network retries are mapped, and expired sessions on load get a dedicated sign-in state. Wired the route behind `RequireAuth` and updated the `/bookings` placeholder copy.
**Why:** The assessment's primary visitor journey ends in a booking, so the detail screen must present real organiser metadata and let the API own price, availability and the confirmed reference rather than trusting a stale on-screen seat count.
**Impact:** Web suite: 15 files / 89 tests pass; API suite remains 33 files / 325 tests; lint, typecheck and production build pass. Playwright MCP verified against the live API: quantity totals (3 × ₹1,250.50 = ₹3,751.50), invalid 0/6/blank quantities blocking submission, a double click producing exactly one `201`, the confirmation showing the real booking id and ₹2,501, refreshed availability (5 → 3), and navigation to `/bookings`; a second buyer taking a seat after load produced `409 INSUFFICIENT_SEATS`, the conflict message, refreshed availability (2 → 1) and a clamped quantity, after which the last seat sold out and the page showed the disabled sold-out state; a past event showed "Booking closed"; a random id showed the not-found page; a mid-session logout produced the 401 message and a reload-based sign-in that returned to a working login; the gallery opened as a true modal, stepped with buttons and arrow keys, closed with Escape and returned focus; desktop keyboard order reached the quantity, steppers, booking action and gallery before the body; reduced-motion and 1440/390 layouts had no overflow and the mobile panel appeared above the overview. Read-only SQL confirmed capacity/availability and confirmed-booking counts; all four temporary bookings were then cancelled and the three temporary events archived, restoring the four seed events and their seat counts. Console errors were only the expected 401 probes, the deliberate 409/404/401 cases and the reference-server favicon request.
**Follow-ups:** `/bookings` remains a Phase 14 placeholder, so the receipt links there but history and cancellation UI are not built. The detail page has no map or external directions, no uploads, and no polling: availability refreshes after a booking, a conflict, or a reload, while the clock only re-evaluates the start time. The gallery reflects only `galleryImageUrls`, so an event without organiser photos has no gallery section.


## [2026-12-13] - Event discovery homepage
**What changed:** Added `apps/web/src/features/events`: `event-format.ts` (INR minor-unit formatting, event-date formatting, sold-out check, category artwork fallback), `EventArtwork`, `EventCard` and perforated `TicketCard` components, and `useUpcomingEvents`, which fetches only for an authenticated session and derives loading from the current attempt instead of writing state inside the effect. Built the public homepage with the editorial hero and rotated ticket stub, a pausable category marquee, the "next five" bento with a catalogue link filling spare cells and a plain-card fallback for short catalogues, the manual spotlight scroller, and a category collage linking into discovery. Built `/events` with URL-owned filters (`name`, `venue`, `category`, `from`, `to`, `minPriceMinor`, `maxPriceMinor`), calendar-to-instant and rupee-to-paise conversion, range validation that never reaches the API, category chips, accessible loading/empty/error states with Retry, and `EventCard` results linking to `/events/:id`. Wired `DiscoveryPage` behind `RequireAuth`, added a Phase 13 detail marker, and added the `warning` badge tone. Added reduced-motion-aware entrance and marquee keyframes to `index.css`.
**Why:** Discovery is the assessment's core visitor journey, and it must present real catalogue data, real availability and shareable filters without inventing discounts, ratings or events, or exposing authenticated data to anonymous visitors.
**Impact:** Web suite: 11 files / 59 tests pass; API suite remains 33 files / 325 tests; lint, typecheck and production build pass. Playwright MCP verified against the running API and Vite: name, venue, category, date range, price bounds and combined filters each returned the correct real events and wrote the expected URL; a shared URL restored the chips and fields on reload; Back restored the previous results; chips worked from the keyboard and kept focus; inverted date and price ranges blocked the request with `aria-invalid` and field messages; empty and error states appeared, and Retry recovered after the API was restarted; the five-event spot check showed a genuine sold-out event created through the API (one seat, booked out), with the warning badge and "No seats left"; the same event was cancelled and archived afterwards so the development catalogue returned to its four seed rows; every catalogue image loaded (`naturalWidth` 764) and the spotlight and ticker controls behaved; reduced-motion emulation removed the animations; the homepage showed no protected event names and `/events` redirected anonymous visitors to sign in, returning to the filtered URL after login. Desktop 1440px, tablet 768px and mobile 390px layouts had no horizontal overflow; keyboard order ran skip link, navigation, chips, every field, then Apply and Clear; console errors were limited to expected anonymous `401` probes and the deliberate API-outage `502`s. Read-only `psql` confirmed the archived verification event and restored seats.
**Follow-ups:** `/events/:id` still renders a Phase 13 marker, and booking, admin management, uploads and maps remain unimplemented. Search has no debounce because results load on Apply; there are no faceted counts or pagination because the API returns the full upcoming set. The homepage hero shows the nearest event only after the session check, so a slow `/auth/me` keeps the public artwork until it resolves.


## [2026-12-13] - Authentication UI

**What changed:** Added `apps/web/src/features/auth`: an `AuthProvider`/`useAuth` session layer that restores `/auth/me` on load, login/register/logout actions, `RequireAuth` and `RequireAdmin` guards, an access-denied panel, shared `Field`/`Input` primitives, a dark-surface `inverse` button variant, and public `/login` and `/register` split-panel pages that reuse the shared schemas, show field and generic credential errors, keep the first invalid field focused via an alert summary, and redirect only to same-site paths. The root layout now shows session-aware actions, the admin link only for the current `ADMIN` role, and a working sign-out; `/bookings` and `/admin` are protected. The Vite proxy target is configurable through `API_PROXY_TARGET`, and Playwright MCP artefacts are ignored.
**Why:** The assessment requires registration, login, protected access and role-aware navigation, and the cookie session must be proven in a real browser rather than only in component tests.
**Impact:** Web suite: 8 files / 33 tests pass; lint, typecheck and production build pass. Browser verification with the Playwright MCP against the real API (port 3100) and Vite (5173) confirmed: register `201`, login `200`, `/auth/me` `200` after a full reload (session persistence), logout `204` with `204`-then-anonymous navigation, `/bookings` redirecting to `/login` then returning after login, invalid credentials showing `Email or password is incorrect.`, admin-only navigation and `/admin` access, the mobile menu opening and closing with Escape, skip-link focus moving to `#main`, `aria-current="page"` on the active route, and the login/register/home layouts at 1440px and 390px. `document.cookie` remains empty because the session is HttpOnly. The only console errors were expected `401` session probes, the deliberate wrong-password `401`, and a `403` when the app was first opened at `127.0.0.1` instead of the allowlisted `localhost` origin; there were no page exceptions or `5xx` responses. Read-only SQL confirmed the new `USER` row and a revoked session.
**Follow-ups:** Discovery, booking and admin screens remain placeholders. A session that expires while a page is already open is only noticed on the next protected request; there is no background refresh. Expect harmless `401` console noise from the anonymous session probe (and duplicate probes under React StrictMode development).

## [2026-12-13] - Frontend foundation

**What changed:** Replaced the Vite scaffold with the Eventra foundation. `index.css` registers the reference token sheet in Tailwind `@theme` (ink, cream, paper, orange, burnt, olive, line, muted, sand, focus; display/sans/mono fonts; card, pill and stub radii) plus base typography, a 3px focus ring, reduced-motion reset, `.shell` gutters and skip-link support. Added reusable `components/ui` primitives (Button/`buttonClasses`, Badge, Card, Container, BrandMark/Logo, StatePanel, SkipLink, SectionHeading, barrel export). Added a typed `/api` client (`apiFetch`, `apiSend`, `ApiError`) and endpoint tree for auth, events and bookings that always sends cookies, serializes only plain JSON bodies, maps `{ error: { code, message } }` to `ApiError`, normalizes network failures, and parses responses through `@app/contracts`. Added React Router 7 routes (`/`, `/events`, `/bookings`, `/admin`, `*`) inside a root layout with a skip link, dark header using the supplied light SVG wordmark, desktop and mobile navigation with `aria-current` and an Escape-aware disclosure, honest placeholders, a footer, a home hero on the real concert asset, and the Eventra title, description, WebP favicon and theme colour. Deleted the scaffold `App.tsx`.
**Why:** Phase 10 needs one visual language, one typed network boundary and one accessible layout before feature screens can be built, so later phases do not re-invent tokens, fetch handling, focus behaviour or navigation.
**Impact:** Web suite: 6 files / 23 tests pass; lint, typecheck and production build pass. API suite remains 325 tests and no backend code changed. All 10 unique seeded image URLs resolve to tracked files under `apps/web/public`, and the supplied brand SVGs, WebP favicon and catalogue images are committed. No dependencies or path aliases were added.
**Follow-ups:** Replace the placeholder routes with their feature pages, wire session restoration into the disabled sign-in control, add protected-route gating, and introduce feature folders when the auth, discovery, booking and admin screens land.


## [2026-12-13] - Organize public image assets
**What changed:** Grouped `apps/web/public` into `brand/` (Eventra logos and social icon), `images/catalog/` (event cover art) and `images/galleries/theatre/` (theatre gallery), kept `/favicon.svg` at the root for `index.html`, and removed 12 byte-identical duplicate WebP files from the public root. Updated the sample-event seed paths, the contract comment, the metadata tests, and the README examples, and tracked the assets in git.
**Why:** Flat mixed image and brand files are hard to consume from the frontend and invited duplicate copies; a stable, typed directory layout makes the asset paths predictable and lets the development seed reference real tracked files.
**Impact:** Sample-event URLs now resolve under `/images/...` and `/images/galleries/theatre/...`; no API behavior changed and the suite remains 325 API tests plus 3 web tests. `db:seed:events` re-run updated the four development rows to the new paths.
**Follow-ups:** Point `index.html` at the Eventra favicon when the frontend replaces the scaffold, and keep uploads out of `public/` when object storage lands.


## [2026-12-13] - Event metadata and detail lookup
**What changed:** Added optional `description` (max 2000), `coverImageUrl`, `galleryImageUrls` (`String[]`, max 8, database default empty), and paired `latitude`/`longitude` to `Event`, with additive migrations and SQL checks for description length and trimming, cover URL length, gallery cardinality, coordinate bounds and both-or-neither coordinates. Extended the shared create, update and response contracts: image URLs must be an absolute `http`/`https` URL with an authority or a local `/path`, rejecting other schemes, credentials, backslashes, control characters and traversal; coordinates must arrive together; `PUT` preserves omitted metadata and clears on `null`/`[]`. Added authenticated `GET /api/events/:id`, returning one non-archived event (past events included) through the existing `{ event }` wrapper, and a `db:seed:events` development catalogue using the frontend's WebP assets. Added 39 tests across metadata creation, update preservation and clearing, URL escapes and limits, coordinate pairing and bounds, collection propagation, detail lookup, and anonymous access.
**Why:** The Eventra detail and map screens need a description, gallery, cover and coordinates, and a direct-link detail page needs single-event lookup beyond the upcoming list. Storing URLs and numbers keeps the API free of file storage and geocoding while the frontend is built.
**Impact:** API suite: 325 tests across 33 files pass uncached; typecheck, web lint and production build pass. Event responses gain five fields, so exact-shape consumers must accept them; `PUT` still requires the full editable field set, and inventory, locking, booking and cancellation semantics are unchanged. A fresh-database check proved an existing event row survives the migration with null/empty defaults, and each metadata constraint rejects invalid raw writes. This is an extension beyond the original assessment's 11 endpoints and event table.
**Follow-ups:** Keep the URL-only contract until uploads land, then move to S3-compatible storage with an `EventMedia` model; the `db:seed:events` script expects the untracked frontend assets to be present. Revisit coordinates when a tile provider or geocoding is added.


## [2026-12-13] - Add the third AI transcript
**What changed:** Added `prompts/03-booking-engine-and-backend-verification.md`, the original OpenCode export spanning the admin seed race fix through the Phase 09 backend audit, and indexed it in `prompts/readme.md`.
**Why:** `prompts/` is the assessment's chronological record of AI-assisted development, and its index must list every exported session.
**Impact:** Documentation only. Transcript content is unmodified; no source, configuration, or test changes.
**Follow-ups:** Export a new transcript at the next major milestone, which is the frontend build.


## [2026-12-13] - Backend completion audit
**What changed:** Audited the backend against the assessment with four independent read-only reviews covering endpoints, authentication and security, transactions and concurrency, and contracts and documentation. Fixed two defects with TDD: logout now revokes with `updateMany` so a session removed by the expiry cleanup cannot turn `204` into `404`, and event updates plus seat additions decide "started" with `clock_timestamp()` after the row lock instead of the process clock. Hardened the two add-seats concurrency tests to queue behind the event lock before releasing. Corrected the README database-helper path, documented the missing API lint script, and added a known-limitations section. Verified the migration on a fresh `tickets_verify_*` database (4 tables, 13 checks, partial index), ran a full HTTP smoke test against it, and re-ran the suite uncached, coverage, lint, typecheck and build.
**Why:** The final backend gate must be evidence-based: every required endpoint exercised, the locking and clock guarantees consistent, and the docs matching the code.
**Impact:** API suite: 286 tests across 31 files pass uncached; `src` statement coverage 87.5% with 83.8% branches; web lint, typecheck and build pass; smoke test covered register, login, me, logout, admin event create/update/add-seats/delete, list, search, book, history and cancel on a migrated empty database.
**Follow-ups:** Recorded deviations: opaque cookie auth instead of bearer JWT, soft archive instead of hard delete, app-clock discovery, in-process rate limiting (configure trusted proxy handling), no API lint script, and one commit (`e218dad`) without the AI trailer.


## [2026-12-13] - Booking cancellation
**What changed:** Added `POST /api/bookings/:id/cancel` behind authentication. The service runs one READ COMMITTED transaction over a composed event-and-booking query facade: it resolves the immutable event id from the booking, locks the event through `findLockedActiveEvent`, locks the booking, re-reads both, checks ownership, status and `clock_timestamp()` eligibility (`startsAt <= now` closed), conditionally updates exactly one `CONFIRMED` row to `CANCELLED` with `cancelledAt`, and restores the stored ticket count to `seatsAvailable`. Capacity and stored prices stay untouched. Errors: `404 Booking not found.`, `403` for a foreign booking, `409 BOOKING_ALREADY_CANCELLED`, `409 EVENT_ALREADY_STARTED`. Added 14 tests including two deterministic races (simultaneous cancels, and a cancel queued past the start instant), a restore-failure rollback that leaves the booking confirmed, a headroom case where a double restoration would not trip a constraint, malformed ids, and ownership-before-status precedence.
**Why:** Cancelling must return exactly the seats that were sold, exactly once, even when two requests or an admin mutation run concurrently.
**Impact:** API suite: 282 tests across 30 files pass uncached; typecheck and build pass. Booking creation remains event-owned; the bookings module composes the event query facade instead of duplicating the lock.
**Follow-ups:** Reconcile the composed-transaction seam if booking creation later moves into the bookings module.


## [2026-12-13] - Personal booking history
**What changed:** Added `GET /api/bookings/me` with a layered `bookings` module (repository, service, controller, routes) wired through the existing authentication middleware. The query filters only by the session user and returns every status, including bookings for past and archived events, ordered by `bookedAt` descending then `id` ascending to match the existing index. Rows expose the stored `unitPriceMinor` and `totalPriceMinor` (decimal string) plus a current event summary so archived and past purchases stay readable. Extracted `toPublicBooking` into a shared presenter used by booking creation and history. Added 9 tests: ownership isolation on a shared event, empty history, both statuses, past and archived events absent from discovery, snapshot after a price edit, a total beyond `Number.MAX_SAFE_INTEGER`, ordering with a timestamp tie, query-parameter escalation, and anonymous access.
**Why:** Users need their own purchase record even after an event leaves discovery, and the amount shown must be what they paid rather than the current price.
**Impact:** API suite: 268 tests across 29 files pass uncached; typecheck and build pass. Booking creation deliberately stays in the events module for now because its transaction is event-owned; only the read path is unlocked. Cancellation remains unimplemented.
**Follow-ups:** Cancellation must move booking writes and a shared event-lock primitive into the module, restoring seats transactionally.


## [2026-12-13] - Phase 07 concurrency verification
**What changed:** Added `events.book.race.test.ts` with four races on independent Prisma clients: two buyers for the final seat (one `201`, one `409 INSUFFICIENT_SEATS`), a booking queued on the event row lock until the start instant (rejected by the post-lock `clock_timestamp()`), a concurrent booking and seat addition (`15 = 13 + 2`), and a concurrent booking and archival (either `201`+`409 EVENT_HAS_CONFIRMED_BOOKINGS` or `204`+`404`). Each race holds the row lock, waits until the expected requests appear in PostgreSQL's blocking graph behind that holder, then releases; `apps/api/tests/concurrency.ts` centralizes the lock holder, blocked-request wait, database clock, and connection checks. Converted the update and archive lock tests to the same deterministic wait, replacing their fixed 250 ms sleeps, and added a regression test that the legacy `ticketCount` body is rejected.
**Why:** `Promise.all` alone does not prove overlap, and a fixed delay neither proves the wait nor shortens the suite.
**Impact:** No production code changed; the existing lock, clock, and transaction implementation satisfies all four races. API suite: 259 tests across 28 files pass uncached; `src` statement coverage 86.64%; typecheck and build pass.
**Follow-ups:** Add a held-lock test that mutates `startsAt` to prove the post-lock re-read independently of the wall clock, and move booking queries into the `bookings` module when history and cancellation land.


## [2026-12-13] - Assessment booking payload
**What changed:** `POST /api/events/:id/book` now accepts and returns `tickets` instead of `ticketCount`, matching the assessment's `{ "tickets": 2 }` example. The service signature, repository data, `Booking.ticketCount` column, and inventory invariant keep the internal name; the controller maps at the boundary. Updated the booking tests, README, `AGENTS.md`, and the planning checklist.
**Why:** The assessment fixes the request body shape, so the wire contract must match even though the column name predates it.
**Impact:** Booking requests using `ticketCount` now return `400 VALIDATION_ERROR`, and the booking response exposes `tickets`. All other endpoint contracts are unchanged.
**Follow-ups:** Cancellation and history responses should use `tickets` on the wire for consistency. This entry supersedes the earlier booking follow-up that treated the assessment's `{"tickets":2}` example as out of date.


## [2026-12-13] - Ticket booking
**What changed:** Added `POST /api/events/:id/book` behind authentication with `bookTicketsSchema` (`{ ticketCount }`, positive integer) and a `bookingSchema` response whose `totalPriceMinor` is a decimal string. The service runs one READ COMMITTED transaction: lock and re-read the event through `findLockedActiveEvent`, read `clock_timestamp()` after the lock, treat `startsAt <= now` as closed, reject insufficient seats, snapshot the unit price, compute the total with BigInt, decrement availability, and insert the `CONFIRMED` booking with the session user and the decision time. `201` is returned only after commit. Added 20 tests covering the happy path, last seat, invalid quantities, client-supplied actor/status, insufficient and sold-out cases, anonymous access, missing/archived/started events, price snapshots across a later edit, a total beyond `Number.MAX_SAFE_INTEGER`, malformed ids, the inventory invariant, and rollback when the booking insert fails.
**Why:** Selling the last seat must serialize with admin changes and other sales, and the amount charged must be the price at the moment of sale, not the current one.
**Impact:** API suite: 254 tests across 27 files pass uncached; `src` statement coverage is 86.64% with 84.01% branches; typecheck and build pass. Cancellation, history, and the dedicated race scenarios remain unimplemented.
**Follow-ups:** Add the held-lock "waited past start", two-buyer last-seat, add-seats, and delete/booking race fixtures; move booking queries into the `bookings` module when history and cancellation land. The planning documents' `{"tickets":2}` example is superseded by `ticketCount`.


## [2026-12-13] - Event search by date and price range
**What changed:** Extended `GET /api/events/search` with four optional filters on `searchEventsQuerySchema`: `from` (inclusive) and `to` (exclusive) as ISO timestamps with an explicit offset, and inclusive `minPriceMinor`/`maxPriceMinor` as non-negative integers capped at `POSTGRES_INTEGER_MAX`. Query-string numbers are coerced; timestamps stay offset-validated strings and convert to `Date` at the service boundary. `findUpcomingEvents` applies `gte`/`lt` to the existing `startsAt` filter and `gte`/`lte` to `ticketPriceMinor`, so the upcoming rule, archived exclusion, sold-out inclusion, and `(startsAt, id)` ordering are unchanged. Blank values mean "no filter"; inverted or malformed ranges return `400 VALIDATION_ERROR`, while equal price bounds query an exact price. Added 25 tests covering boundaries, AND combinations, blank parity, empty windows, offsets, invalid ranges, authentication, exclusion, and ordering.
**Why:** Users could only narrow by text, so date- and price-bounded discovery required fetching every upcoming event client-side and could drift from the server's listing rules.
**Impact:** API suite: 234 tests across 26 files pass uncached; `src` statement coverage is 86.01% with 83.88% branches; typecheck and build pass. Booking endpoints remain unimplemented.
**Follow-ups:** The discovery UI must send these filters, keep them in the URL, and convert an inclusive calendar end date into an exclusive `to` instant.


## [2026-12-13] - Event search by name, venue, and category
**What changed:** Added `GET /api/events/search` behind authentication with `searchEventsQuerySchema` (optional `name`, `venue`, `category`; strict object; blank values become absent). `findUpcomingEvents(now, filters)` now accepts predicates — case-insensitive substring for name and venue, case-insensitive exact match for category — combined with AND, while keeping the archived/started exclusions, sold-out inclusion, and `(startsAt, id)` ordering. Added 13 tests covering each filter, case and partial matching, AND combinations, listing parity, blank filters, empty results, archived/started exclusion, sold-out inclusion, ordering, authentication, and unknown parameters.
**Why:** Users need to narrow the upcoming list without a second, divergent query path that could drift from the listing rules.
**Impact:** API suite: 209 tests across 25 files pass uncached; typecheck and build pass. Date and price filters remain unimplemented.
**Follow-ups:** Extend the same schema and query with `from`, `to`, `minPriceMinor`, and `maxPriceMinor`, validating ranges and offsets.


## [2026-12-13] - Phase 05 audit
**What changed:** Audited event updates, seat additions, and archiving against `plan.md`, `db-design.md`, `decision.md`, and both TODO checklists. Confirmed all three mutations call `withLockedEvent`, which takes the parameterized `FOR UPDATE` lock before reading the event and passes the same transaction client to the rules and the write. Confirmed `409 EVENT_CODE_IN_USE`, `409 EVENT_ALREADY_STARTED`, `409 EVENT_HAS_CONFIRMED_BOOKINGS`, `409 SEAT_CAPACITY_OVERFLOW`, `404 NOT_FOUND`, and `400 VALIDATION_ERROR` are used consistently. Added `pg_backend_pid()` assertions to both concurrent add-seats tests so connection independence is proven, and corrected a stale route comment. Marked section 05 complete in the repository checklist.
**Why:** The lock only protects state if every mutation takes it before reading, and concurrency tests are only meaningful when the competing requests really use separate connections.
**Impact:** No behaviour change. API suite: 196 tests across 24 files pass uncached; `src` statement coverage is 85.8% with the events module at 97.24%; typecheck and build pass.
**Follow-ups:** Booking and cancellation must take the same event lock before reading mutable state, and the app clock still decides discovery and add-seats eligibility rather than the database clock.


## [2026-12-13] - Admin event archiving
**What changed:** Added `DELETE /api/events/:id` behind authentication and `requireAdmin`. The service reuses `withLockedEvent`, counts `CONFIRMED` bookings under the lock, and sets `deletedAt` instead of deleting the row. It returns `404` for missing or already archived events, `409 EVENT_HAS_CONFIRMED_BOOKINGS` while any confirmed sale exists (historical ones included), and `204` on success. Added 12 tests: soft deletion, listing exclusion, repeated deletion, reserved codes, confirmed and historical sales, cancelled-booking preservation, malformed ids, authorization, and a held-lock wait proving the same `FOR UPDATE` strategy as update and add-seats. Also extracted a shared booking fixture for the three mutation suites.
**Why:** Archival must hide an event from discovery without destroying booking history or freeing its code for reuse, and it must not strand confirmed sales.
**Impact:** API suite: 196 tests across 24 files pass uncached; typecheck and build pass. Search and the booking engine remain unimplemented.
**Follow-ups:** Booking and cancellation transactions must take the same event row lock before reading mutable state.


## [2026-12-13] - Admin seat additions
**What changed:** Added `POST /api/events/:id/add-seats` behind authentication and `requireAdmin`, with `addSeatsSchema` (`{ seats }`, positive integer, capped at `POSTGRES_INTEGER_MAX`) in `@app/contracts`. The service reuses `withLockedEvent` — parameterized `SELECT … FOR UPDATE`, then a re-read — and increments `capacity` and `seatsAvailable` atomically through Prisma `increment`. It returns `404` for missing or archived events, `409 EVENT_ALREADY_STARTED` once the start has passed, and `409 SEAT_CAPACITY_OVERFLOW` when the sum would exceed the integer range. Added 20 tests, including sold-out recovery, booking preservation, the exact integer boundary, and two concurrent additions on independent connections, one pair of which races an overflow.
**Why:** Organizers need to release extra capacity without editing inventory directly or breaking the capacity/availability invariant, and concurrent additions must not lose an update or overrun the column limit.
**Impact:** API suite: 184 tests across 23 files pass uncached; typecheck and build pass. Archival and search remain unimplemented; no booking route exists yet.
**Follow-ups:** Archive must reuse the same lock and must refuse deletion with confirmed bookings.


## [2026-12-13] - Admin event updates
**What changed:** Added `PUT /api/events/:id` behind authentication and `requireAdmin`. `updateEventSchema` accepts only `eventCode`, `name`, `venue`, `category`, `startsAt`, and `ticketPriceMinor`, so `capacity` and `seatsAvailable` are rejected and preserved. The service runs in one transaction: parameterized `SELECT … FOR UPDATE` on the event row, re-read under the lock, then a write. It returns `404` for missing or archived events, `409 EVENT_CODE_IN_USE` for another event's code, `409 EVENT_ALREADY_STARTED` when a started event would move into the future, and `409 EVENT_HAS_CONFIRMED_BOOKINGS` when a confirmed sale would have its deadline moved. Renamed the single-resource response schema to `eventResponseSchema` and centralized domain-error mapping. Added 24 tests, including a held-lock case that proves the update waits.
**Why:** Admins need to correct event details without touching sold inventory, and later booking transactions must contend on the same row so a reschedule cannot race a sale.
**Impact:** API suite: 164 tests across 22 files pass uncached; typecheck and build pass. Add-seats and archive remain unimplemented, and no booking route exists yet.
**Follow-ups:** Reuse `lockEventForUpdate` when booking and cancellation are implemented; keep inventory out of `PUT`.


## [2026-12-13] - Wrapped event list responses
**What changed:** `GET /api/events` now returns `{ events: [...] }` instead of a bare array, and `eventsResponseSchema` is a strict object wrapping the array. Updated the list tests, `README.md`, `AGENTS.md`, and `plan.md`, which also now uses `EVENT_CODE_IN_USE` in its error example instead of `DUPLICATE_EVENT_CODE`.
**Why:** Wrapping the collection reserves room for pagination metadata so adding it later is not a breaking contract change; the planning documents should match the implemented error code.
**Impact:** The list body shape changed for API consumers; single-resource responses keep their `{ event }` wrapper. Pagination itself is not implemented.
**Follow-ups:** When pagination arrives, extend the wrapper rather than replacing `events`.


## [2026-12-13] - Phase 04 audit
**What changed:** Audited Phase 04 against `plan.md`, `db-design.md`, `decision.md`, and both TODO checklists. Confirmed admin-only creation, strict unknown-field rejection, offset-aware timestamps, `INTEGER` bounds, server-derived `seatsAvailable`, canonical code storage, archived-code reservation, `P2002` mapping, and authenticated upcoming listing. Verified in `tickets_test` that `Event_eventCode_key`, the partial `Event_startsAt_id_active_idx`, and all six Event check constraints exist. Strengthened the concurrent-create test to assert distinct `pg_backend_pid()` values so connection independence is proven rather than assumed. Recorded the event invariants in `AGENTS.md` and marked Phase 04 complete in both checklists.
**Why:** The planning documents require the database constraint, not an application pre-check, to settle uniqueness, and future admin edit and booking slices must not undo the canonical-code or server-owned inventory rules.
**Impact:** No behaviour change. API suite: 140 tests across 21 files pass uncached; typecheck and build pass; `src` statement coverage is 82.99% with the events module at 90.32%. Single-resource responses keep their named wrapper, while list responses stay bare arrays as `plan.md` specifies.
**Follow-ups:** Event update, add-seats, archive, and search remain open. The planning documents' `DUPLICATE_EVENT_CODE` example was superseded by the requested `EVENT_CODE_IN_USE`.


## [2026-12-13] - Upcoming event listing
**What changed:** Added `GET /api/events` behind the authentication middleware for any signed-in role. `findUpcomingEvents(now)` in `events.repository.ts` filters `deletedAt: null` and `startsAt > now`, orders by `startsAt` then `id`, and leaves availability unfiltered so sold-out events still appear. The controller returns a bare array projected through `toPublicEvent`, and `@app/contracts` gains `eventsResponseSchema`. Added 8 tests: authenticated listing and shape, anonymous `401`, empty result, past and archived exclusion, sold-out inclusion, ordering with a same-instant id tie-break, and a repository-level check that the exact start instant counts as started.
**Why:** Discovery must never show an event that has already begun or been archived, while a sold-out event stays visible so users understand why booking is unavailable.
**Impact:** The API now exposes its first read model for events. Event management, search, and bookings remain unimplemented. API suite: 140 tests across 21 files pass uncached; typecheck passes.
**Follow-ups:** Add search filters and admin management as separate slices.


## [2026-12-13] - Duplicate event codes
**What changed:** `createEventsRepository` now catches Prisma `P2002` and throws `EventCodeInUseError`, which `events.controller.ts` maps to `409 EVENT_CODE_IN_USE` with "That event code is already in use." No pre-read is used, so the unique index remains the sole authority; archived rows keep their code and collide the same way. Added four tests for exact, case-and-space, archived-code, and concurrent collisions. The concurrency test builds two apps from separate Prisma clients and asserts exactly one `201` and one `409` with a single stored row. `createApp` now accepts an optional `prisma` client for that purpose.
**Why:** Two admins can submit the same code at once, and a pre-check would still allow both inserts to pass the read before either commits.
**Impact:** Duplicate creation fails deterministically at the database boundary. API suite: 132 tests across 19 files pass uncached; the full monorepo typecheck passes.
**Follow-ups:** Event listing is still unimplemented; `GET /api/events` remains the next Phase 04 item.


## [2026-12-13] - Track backend phases in todo.md
**What changed:** Added `todo.md` to the repository root with the backend, frontend, release, and workflow checklist. Marked "Create events (admin)" and "Add reusable test fixtures as needed" complete, matching the verified `POST /api/events` work and the shared `tests/session-fixture.ts`.
**Why:** The checklist previously lived outside the repository, so progress was not visible in version control alongside the code it describes.
**Impact:** Documentation and tracking only. No source, configuration, or test changes.
**Follow-ups:** Keep the detailed planning checklist in sync, or retire it to leave `todo.md` as the single source of truth.


## [2026-12-13] - Admin event creation
**What changed:** Added `POST /api/events` behind the existing authentication and `requireAdmin` middleware, with `events.routes.ts`, `events.controller.ts`, `events.service.ts`, and `events.repository.ts`. Added `createEventSchema`, `eventSchema`, and `createEventResponseSchema` to `@app/contracts`. The contract trims text, canonicalizes `eventCode` to trimmed uppercase, requires an offset-aware ISO `startsAt`, and bounds `ticketPriceMinor` and `capacity` to the PostgreSQL integer range. The service derives `seatsAvailable` from `capacity`, and the controller returns `201 { event }`. Added 21 integration tests covering creation, 16 invalid payloads, client-supplied `seatsAvailable`/`deletedAt`, anonymous access, and non-admin access. Extracted `apps/api/tests/session-fixture.ts` so the admin middleware and event route suites share one real user-plus-session setup.
**Why:** Phase 04 needs an admin-only creation endpoint that cannot be tricked into setting inventory, accepting naive local times, or overflowing integer columns.
**Impact:** A new authenticated admin route and contract exist. Duplicate event codes and event listing remain unimplemented, and bookings are still a route-only placeholder. API suite: 128 tests across 19 files pass uncached; the full monorepo typecheck and build pass.
**Follow-ups:** Map duplicate `eventCode` inserts to `409 DUPLICATE_EVENT_CODE`, including concurrent creates, then implement `GET /api/events`.


## [2026-12-13] - Document AI usage in README
**What changed:** Added a `My AI Usage` section to `README.md` covering the classes-to-plain-functions refactor, the bcrypt to Argon2id switch, and the choice of opaque database-backed session tokens over JWTs, including the per-request lookup trade-off.
**Why:** The assessment asks for an explicit account of how AI was used and where human judgement changed the outcome.
**Impact:** Documentation only. No source, configuration, or test changes.
**Follow-ups:** None.


## [2026-12-13] - Reindex exported AI transcripts
**What changed:** Renamed the scaffold transcript to `prompts/01-scaffold.md` (byte-identical), added `prompts/02-backend-foundation-and-authentication.md`, and added `prompts/readme.md` indexing the sessions, tools used, and the preservation policy. Transcript content is unmodified.
**Why:** OpenCode exports use generated filenames; descriptive sequential names make the AI-assisted history navigable during assessment review.
**Impact:** Documentation only. No source, configuration, or test changes.
**Follow-ups:** Add an index row and a new numbered transcript whenever a session is exported at a milestone.


## [2026-12-13] - Fix concurrent admin seed race
**What changed:** When concurrent seed runs both attempt to create the same admin, the loser now catches Prisma `P2002`, re-reads the winning row, and returns `unchanged` when it is an `ADMIN`. If the winning row is an ordinary `USER`, the seed still throws `AdminSeedCollisionError` without promoting it. Added deterministic concurrent-create and raced-collision tests.
**Why:** Two first-time seed processes could race past the initial lookup and produce a unique-constraint failure instead of an idempotent result.
**Impact:** Concurrent admin seeding is idempotent, existing users are never promoted, and the seed remains safe to rerun.
**Follow-ups:** None.


## [2026-12-13] - Hybrid backend test layout
**What changed:** Moved auth feature tests into `apps/api/src/modules/auth/__tests__/`; moved cross-feature integration/config/error/middleware/seed/maintenance tests and the shared database helper into `apps/api/tests/`. Updated imports, Vitest include and coverage patterns, added `tsconfig.test.json`, updated the typecheck script, and documented the layout in `AGENTS.md`.
**Why:** Keep feature tests beside their modules while grouping shared integration infrastructure and helpers for easier discovery and maintenance.
**Impact:** Test counts and assertions are unchanged: 18 API files/105 tests and 3 web tests pass uncached. Tests remain serial and uncached; coverage covers `src` only and excludes all test directories.
**Follow-ups:** None.


## [2026-12-13] - Phase 03 audit and security hardening
**What changed:** Audited every Phase 03 authentication and authorization requirement against the planning documents. Disabled Prisma error-level logging so raw query arguments cannot reach logs, and replaced the raw-cookie logout isolation test with two independent Supertest cookie jars. Marked Phase 03 complete in `todo.md` with verified results.
**Why:** Complete the Phase 03 gate without exposing sensitive data through Prisma's default error logger, and verify multi-device session isolation through real cookie jars.
**Impact:** All Phase 03 criteria pass: login, Argon2id, opaque sessions, cookie security, `/me`, logout, copied-token revocation, multi-device isolation, role demotion, Origin enforcement, admin seed, and cleanup. Full suite: 105 API tests across 18 files and 3 web tests, uncached; typecheck and build pass.
**Follow-ups:** Rate limiting is in-memory and per process; configure trusted proxy/client-IP handling before a multi-instance deployment.


## [2026-12-13] - Expired session cleanup command
**What changed:** Added `pnpm --filter @app/api db:cleanup:sessions`, backed by the auth repository's `deleteExpiredSessions(now)` using Prisma `deleteMany` with `expiresAt <= now`. The standalone command logs only the deletion count and preserves active sessions.
**Why:** Expired sessions should be removable without Redis, background workers, or scheduling dependencies.
**Impact:** The command deletes only expired sessions, is safe to rerun, and leaves active sessions intact. Tests cover expired deletion, the exact boundary, active preservation, and repeated execution; README documents daily execution via an external scheduler.
**Follow-ups:** Schedule the command daily in the deployment environment.


## [2026-12-13] - Idempotent admin seed
**What changed:** Added `pnpm --filter @app/api db:seed`, backed by `ADMIN_EMAIL` and `ADMIN_PASSWORD`. The seed reuses shared email/password schemas and Argon2id hashing, creates an `ADMIN` only when the canonical email is unused, leaves existing admins unchanged, and fails on ordinary `USER` collisions instead of promoting them. Added tests for creation, repeated runs, invalid environment values, collisions, and safe status messages; documented the command and variables.
**Why:** Local and deployed environments need a repeatable way to provision an administrator without exposing or weakening credentials.
**Impact:** Seeding is safe to rerun, never changes an existing admin, never logs passwords or hashes, and never silently promotes a normal user.
**Follow-ups:** None.


## [2026-12-13] - Cookie-mutation origin policy
**What changed:** State-changing requests carrying the `session` cookie now require an explicit trusted `Origin`. Missing, `null`, and foreign origins return `403 UNTRUSTED_ORIGIN`. Unauthenticated mutations may still omit `Origin`, GET requests are unaffected, and credentialed CORS remains restricted to `TRUSTED_ORIGINS`. Added coverage for trusted, missing, null, and foreign origins, unauthenticated mutations, and GET behavior.
**Why:** Resolve the missing-Origin gap for cookie-authenticated mutations while preserving existing non-browser and read-only behavior.
**Impact:** Logout and future cookie-authenticated mutations must send a trusted Origin. Existing CORS behavior is unchanged.
**Follow-ups:** Apply the same middleware to future state-changing routes.


## [2026-12-13] - Logout and current-session revocation
**What changed:** Added `POST /api/auth/logout` behind the authentication middleware. The service sets `revokedAt` for only the current session through the repository, clears the `session` cookie with the centralized cookie configuration, and returns `204 No Content`. Tests cover successful logout, cookie clearing, unauthenticated requests, copied-token reuse returning 401, and another session for the same user remaining valid.
**Why:** Users need to end the current session without signing out other devices, and the client cookie must be cleared consistently with the login cookie.
**Impact:** Logout revokes one session, clears the cookie, and returns no body. Other sessions remain authenticated. No event endpoints were added.
**Follow-ups:** None for authentication; continue with the next phase.


## [2026-12-13] - Current user endpoint
**What changed:** Added `GET /api/auth/me` behind the authentication middleware, a browser-safe `publicUserSchema` / `meResponseSchema` in `@app/contracts`, repository lookup by user ID, and a service method for the current user. The controller returns only the public user fields and current role; unauthorized sessions return `401 UNAUTHENTICATED`.
**Why:** Clients need to restore the current session and role without exposing credentials or session material.
**Impact:** `/me` returns 200 with `{ user }` and 401 for missing, invalid, expired, or revoked sessions. No password hashes, session tokens, or token digests are returned. Logout remains unimplemented.
**Follow-ups:** Add logout in a later phase.


## [2026-12-13] - Admin authorization middleware
**What changed:** Added `requireAdmin`, a reusable middleware that runs after authentication, allows only the current `ADMIN` role, returns `403 FORBIDDEN` for ordinary users, and falls back to `401 UNAUTHENTICATED` if the auth context is missing. Added tests for unauthenticated access, ordinary-user rejection, admin success, and role demotion on the next request.
**Why:** Admin-only routes need a consistent authorization boundary that uses the role read from the database on every request.
**Impact:** Admin authorization reuses the typed `request.auth` context. Role demotion takes effect without a new login. No event endpoints were added.
**Follow-ups:** Add `/me` and logout in later phases.


## [2026-12-13] - Session authentication middleware
**What changed:** Added `createAuthenticationMiddleware`, which reads the `session` cookie, hashes the opaque token with SHA-256, loads the session and current user through the repository, rejects missing/malformed/invalid/expired/revoked sessions with `401 UNAUTHENTICATED`, and attaches a typed `{ userId, role, sessionId }` context to `request.auth`. Extracted shared token utilities and cookie extraction for reuse.
**Why:** Protected routes need one consistent session validation path that reads the current role from the database on every request.
**Impact:** Authentication failures use the standard error envelope. The middleware is ready for protected routes; no admin authorization, `/me`, or logout was added.
**Follow-ups:** Add admin authorization, `/me`, and logout in later phases.


## [2026-12-13] - Login session cookie
**What changed:** Successful login now sets the raw opaque session token in a host-only cookie named `session` with `HttpOnly`, `Path=/`, `SameSite=Lax`, a 24-hour expiry aligned to the database session, and `Secure` enabled in production. Cookie options are centralized in `session-cookie.ts`; tests cover attributes, environment-specific Secure behavior, failed logins issuing no cookie, cookie-to-digest matching, and public-user-only JSON.
**Why:** Deliver the session token to the browser safely without exposing it in JSON or logs, and keep the cookie lifetime synchronized with server-side session state.
**Impact:** Successful login responses now include a `Set-Cookie` header. The response body remains `{ user }` with no token or digest fields. No authentication middleware or logout was added.
**Follow-ups:** Add authentication middleware and logout, reusing the centralized cookie configuration.


## [2026-12-13] - Login session creation
**What changed:** Successful login now generates a 32-byte Base64URL token with `crypto.randomBytes`, hashes it with SHA-256, and persists only the digest in the Session table with an absolute 24-hour expiry. Every successful login creates a separate session; failed logins create none. The controller returns only the public user, so raw tokens and digests stay out of JSON responses and logs.
**Why:** Establish server-side session state without exposing credentials or session material to the client before cookie issuance is implemented.
**Impact:** The login response remains `{ user }` with no cookie and no token fields. Session persistence stays in the repository and token generation/expiry stay in the service.
**Follow-ups:** Add cookie issuance and authentication middleware in a later phase.


## [2026-12-13] - Login authentication foundation
**What changed:** Added shared login validation, canonical email lookup, Argon2id password verification, generic `401 INVALID_CREDENTIALS` responses, dummy-hash verification for unknown emails, and configurable per-IP login rate limiting with `429 TOO_MANY_REQUESTS`. Login returns the public user without issuing a session or cookie.
**Why:** Establish authentication before session issuance while preventing account enumeration through response differences and timing, and limiting brute-force attempts.
**Impact:** The auth service now verifies both existing and unknown users through Argon2id, and the login route is rate limited by environment-configured values. No session generation or cookie issuance was added.
**Follow-ups:** Add session token issuance and cookies, then login UI and broader auth tests.


## [2026-12-13] - Map oversized JSON bodies to 413
**What changed:** Added a real-app regression test for a JSON body above Express's existing 100 KB limit and mapped body-parser's `entity.too.large` error to `413 PAYLOAD_TOO_LARGE` in the central error handler.
**Why:** Oversized requests were falling through to the sanitized 500 path even though they are client errors.
**Impact:** Oversized JSON now returns the standard `{ error: { code, message } }` envelope with status 413. The existing body limit is unchanged.
**Follow-ups:** None.


## [2026-12-13] - Function-based API layers
**What changed:** Replaced the auth controller, service, and repository classes with small factory functions that close over the Prisma client, repository, and password hasher. Reduced the events and bookings modules to route-only placeholders and removed their empty controller/service/repository files. Updated the module guidance in `AGENTS.md` and `README.md`.
**Why:** These components had no instance state. Plain functions with explicit dependencies are easier to follow and explain, so the change was made before login expanded the API surface. Registration behavior is unchanged.
**Impact:** `createApp()` now composes plain functions end to end. Custom error types remain classes, middleware is unchanged, and the events/bookings routes still mount as empty routers.
**Follow-ups:** Add event and booking layers when their features land; add login separately.


## [2026-12-13] - Phase 02 review fixes
**What changed:** Moved duplicate-email HTTP mapping out of `AuthRepository` into `AuthController` through an `EmailAlreadyRegisteredError` domain error, and removed raw error objects from server startup/shutdown logs.
**Why:** Repositories should not know HTTP status codes, and startup/shutdown failures can contain connection details that should not be logged.
**Impact:** Registration behavior is unchanged; the central error handler still returns `409 EMAIL_IN_USE`. The API suite remains at 55 passing tests across 8 files, and typecheck/build pass.
**Follow-ups:** Map body-parser `413` payload-too-large errors to a client error instead of the sanitized 500, and consider tightening HTTP/2 body detection in the JSON guard.


## [2026-12-13] - Expanded API error coverage and sanitized error logging
**What changed:** Expanded API tests for malformed JSON through the real app, invalid registration bodies, multiple unsupported content types, untrusted origins across all mutation methods, unknown routes, and sanitized 500s. Strengthened Prisma error assertions to the full `{ error: { code, message } }` envelope. Changed the unexpected-error log to a generic marker instead of logging the raw error, which could contain secrets.
**Why:** The previous suite covered the main paths but missed several request-shape and mutation-method combinations. A new assertion showed that unexpected errors were being logged with their raw messages.
**Impact:** The API suite now has 55 tests across 8 files. Unexpected errors still return the sanitized 500 envelope, but logs no longer include raw error messages.
**Follow-ups:** Keep new endpoints covered by the same envelope assertions and keep raw errors out of logs.


## [2026-12-13] - HTTP security middleware and safe logging
**What changed:** Enabled Helmet, configured credentialed CORS from `TRUSTED_ORIGINS`, added trusted-origin validation for browser mutations, and required `application/json` for mutation bodies with a `415` response otherwise. Added a request logger that records only method, path, status, and duration, and mapped malformed JSON bodies to `400 INVALID_JSON`. Added `TRUSTED_ORIGINS` to startup config with a local default for development/test and an explicit production requirement.
**Why:** Reduce common HTTP attack surface, prevent untrusted browser origins from mutating state, reject unexpected body formats, and avoid leaking credentials, cookies, authorization headers, session tokens, or passwords in logs.
**Impact:** Untrusted mutation origins now return `403`, non-JSON mutation bodies return `415`, and unexpected malformed JSON returns `400`. Request logging omits bodies, headers, cookies, and query strings. The API suite passes 43 tests across 8 files.
**Follow-ups:** Apply the trusted-origin and JSON rules to future mutating endpoints as they are added.


## [2026-12-13] - Centralized Express error handling
**What changed:** Added `AppError` with factories for 400, 401, 403, 404, and 409; added a single error handler that maps `AppError`, Zod validation errors, and Prisma constraint/not-found errors into `{ error: { code, message } }`. Added a JSON 404 handler for unmatched routes and refactored registration to let service/repository errors bubble to the middleware instead of catching them in the controller.
**Why:** Keep HTTP error formatting and status mapping in one place, avoid leaking unexpected failure details, and keep controllers focused on request/response handling.
**Impact:** Registration behavior is preserved (`EMAIL_IN_USE` remains 409 and validation remains 400). Unknown routes now return the standard JSON 404. Unexpected errors return a sanitized 500. The API suite passes 33 tests across 7 files.
**Follow-ups:** Add route-specific 401/403 usage as authentication and authorization handlers arrive.

## [2026-12-12] - Shared browser-safe contracts package
**What changed:** Added `packages/contracts` (`@app/contracts`) with the registration Zod schema and `RegisterInput` type. Wired the workspace package into both `@app/api` and `@app/web`; the API controller and service now consume the shared schema/type. Added a browser-runtime web test for the contract and made Turbo build dependency packages before `dev`, `test`, and `typecheck`.
**Why:** Development and production need one browser-safe definition of request contracts, with inferred types shared across the API and frontend.
**Impact:** Registration behavior is unchanged. The contracts package builds to `dist`, both apps link it via pnpm, and the web test proves browser resolution. No contracts exist for unimplemented features.
**Follow-ups:** Add new shared schemas only as their features are implemented.

## [2026-12-12] - Modular backend layering
**What changed:** Refactored auth into `auth.routes.ts`, `auth.controller.ts`, `auth.service.ts`, and `auth.repository.ts`; moved the Prisma user insert and unique-email translation into the repository and kept password hashing plus registration flow in the service. Added equivalent `events` and `bookings` module scaffolds and wired their routers into `createApp()`. Moved the registration Zod schema and public-user response mapping into the controller.
**Why:** Keep HTTP concerns, business rules, transactions, and persistence in predictable layers so feature work can grow without turning routes into mixed-responsibility files.
**Impact:** Registration behavior and tests are unchanged. Services and controllers no longer import Prisma directly; repositories own all Prisma access. Events and bookings are structural shells until their endpoints are implemented.
**Follow-ups:** Add event and booking handlers inside their existing module layers.

## [2026-12-12] - Argon2id password hashing
**What changed:** Replaced the previous password-hashing dependency with `argon2`. Added the `PasswordHasher` interface and `createArgon2PasswordHasher`, injected into `AuthService`. Added `ARGON2_MEMORY_KIB`, `ARGON2_TIME_COST`, and `ARGON2_PARALLELISM` to startup config with OWASP production minimums, cheap test values, and Zod password bounds of 8–128 characters. Added hasher and boundary tests.
**Why:** Argon2id is the preferred password hashing algorithm for new projects, and cost parameters must be strong in production without slowing the test suite.
**Impact:** Registration now stores `$argon2id$` hashes. Production rejects Argon2 settings below 19 MiB memory or 2 iterations. Test and dev env files carry explicit cost parameters.
**Follow-ups:** Session issuance remains defined as `crypto.randomBytes` + SHA-256; login and rate limiting are still pending.

## [2026-12-12] - Registration endpoint
**What changed:** Added `POST /api/auth/register` through `apps/api/src/modules/auth/auth.router.ts`, mounted from `createApp()`. Registration trims names, canonicalizes emails to lowercase, hashes passwords with Argon2id, returns a public user projection, maps Prisma `P2002` email collisions to `409 EMAIL_IN_USE`, and uses a strict Zod schema so unknown fields such as `role` return `400 VALIDATION_ERROR`. Added Supertest coverage for success, duplicate canonical email, and attempted admin signup.
**Why:** Registration is the first auth behavior and must not allow role escalation or leak password hashes; duplicate canonical emails are a state conflict even under concurrent requests.
**Impact:** The API now parses JSON and exposes the registration route. The API suite passes 16 tests across 4 files with Turborepo and Vitest caching bypassed.
**Follow-ups:** Add login/session issuance, login rate limiting, and centralized JSON error handling.

## [2026-12-12] - Initial schema migration and client-aware cleanup guard
**What changed:** Added `apps/api/prisma/migrations/20261212170717_init/migration.sql` for the `User`, `Session`, `Event`, and `Booking` models, including canonical/nonblank field checks, session expiry, event price and capacity bounds, booking quantity/price/status checks, and the active-event partial index on `("startsAt", "id") WHERE "deletedAt" IS NULL`. Applied the migration to `tickets_dev` and `tickets_test`. Updated `apps/api/src/prisma.ts` to record each client's datasource URL in a `WeakMap` and expose `databaseUrlForClient()`. Changed `assertSafeToCleanDatabase()` in `apps/api/src/test/database.ts` to validate the host from the client that will execute cleanup instead of `process.env.DATABASE_URL`. Added regression tests for a mismatched remote client and for clients not created by `createPrismaClient()`.
**Why:** The database design requires reviewed SQL constraints and a partial index that Prisma's schema cannot express directly. The previous cleanup guard could be bypassed when the environment URL was local but the cleanup client pointed elsewhere.
**Impact:** Both databases now have the four tables, all design checks, and the partial index. Cleanup aborts unless test mode is active, the cleanup client's datasource host is local, and the live connection reports `tickets_test`. The API suite passes 13 tests across 3 files with Turborepo and Vitest caching bypassed.
**Follow-ups:** Add the remaining service-level inventory invariant and reconciliation tests before enabling booking routes.

## [2026-12-12] - Backend environment, Prisma lifecycle, and safe database tests
**What changed:** Added `apps/api/src/env.ts` for startup validation of `NODE_ENV`, `PORT`, and `DATABASE_URL`; added `apps/api/src/prisma.ts` with a shared client plus `createPrismaClient()` for independent test connections; updated `apps/api/src/server.ts` to connect Prisma before listening and disconnect on `SIGINT`/`SIGTERM`; added `apps/api/src/test/database.ts` with a live-database cleanup guard and `resetDatabase()`; set Vitest `cache: false` and excluded test support from production builds/coverage; disabled Turborepo caching for `test` and `test:coverage`; documented `NODE_ENV` in the API env examples; recreated the running PostgreSQL container so host port `5433` maps to container port `5432` while preserving the `event-ticket-booking_pgdata` volume.
**Why:** Invalid configuration should fail before the API accepts traffic, Prisma connections must be released on shutdown, database suites must not reuse stale cached results, race tests need real overlapping connections, and destructive cleanup must never run against an unintended database.
**Impact:** API startup now requires a valid PostgreSQL `DATABASE_URL`; test files run serially with caches disabled; `resetDatabase()` aborts unless `NODE_ENV=test`, the database host is local, and `SELECT current_database()` returns `tickets_test`; both `tickets_dev` and `tickets_test` are reachable from the host on `5433`.
**Follow-ups:** Add Prisma models and the first migration; `resetDatabase()` will then truncate those application tables while preserving `_prisma_migrations`.
