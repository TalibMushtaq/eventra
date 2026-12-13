# Event Ticket Booking

Full-stack event ticket booking system, built test-first.

Repository: <https://github.com/TalibMushtaq/eventra>

Verification: [Test report](docs/test-report.md) · [Changelog](CHANGELOG.md)

## Quick Start

```bash
git clone https://github.com/TalibMushtaq/eventra.git
cd eventra
pnpm setup
```

### Prerequisites

| Requirement | Version | Install |
| --- | --- | --- |
| Node.js | `26.2.0` ([`.nvmrc`](.nvmrc); newer releases are fine) | your version manager or the official installer |
| pnpm | `11.29.1` (pinned in [`package.json`](package.json)) | `npm install -g pnpm@11.29.1` or `corepack enable` |
| Docker | Compose v2, daemon running | Docker Desktop or Docker Engine with the Compose plugin |

`pnpm setup` checks these before doing anything else; it does not install
Node.js, pnpm or Docker for you.

### What `pnpm setup` does

1. Checks Node.js, pnpm, Docker and the Compose plugin are available.
2. Installs workspace dependencies and builds the shared contracts package.
3. Creates missing `apps/api/.env` and `apps/api/.env.test` from their
   `.example` files, leaving any existing file untouched.
4. Starts PostgreSQL (host port `5433`) and MinIO (API `9000`, console `9001`)
   with Docker Compose.
5. Waits for the database to accept connections and for `minio-init` to create
   the `event-media` bucket.
6. Generates the Prisma client and applies pending migrations with
   `prisma migrate deploy`.
7. Seeds the development admin and the sample event catalogue.
8. Starts the API and the web app.

### Once it is running

| Service | URL |
| --- | --- |
| Web app | <http://localhost:5173> |
| API | <http://localhost:3000> |
| MinIO console | <http://localhost:9001> (local defaults `minioadmin` / `minioadmin`) |

The development admin comes from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in
`apps/api/.env`, which the example file sets to `admin@example.com` /
`change-me-to-a-long-password`. Change both before using this anywhere beyond
your machine, then re-run the admin seed. The seed also upserts sample events,
so discovery and the admin dashboard have something to show immediately.

### Re-running and safety

`pnpm setup` is safe to re-run. It never overwrites existing env files, never
resets or recreates the `pgdata` and `miniodata` volumes, applies only pending
migrations, and creates only missing seed data; existing sample events keep
their dates and any edits you made. Afterwards, `pnpm dev` starts the whole app
and makes sure PostgreSQL and MinIO are running with the bucket present; use it
for day-to-day development, and `pnpm setup` for a fresh clone.

`docker compose down -v` deletes both volumes and therefore all local data. Use
`docker compose down` when you only want to stop the containers.

### Troubleshooting

- **A port is already in use.** Setup needs `5433` (PostgreSQL), `9000` and
  `9001` (MinIO), `3000` (API) and `5173` (web). Stop the conflicting process
  or container, then re-run `pnpm setup`.
- **Docker daemon not running.** Start Docker Desktop or the Docker service and
  re-run; the script cannot start the daemon for you.
- **Node or pnpm version mismatch.** Align with `.nvmrc` (`nvm use`) and the
  pinned pnpm version (`corepack enable`) before running `pnpm setup` again.
- **pnpm prints extra setup output first.** `pnpm setup` also runs pnpm's own
  built-in setup, which adds pnpm's home directory to your shell profile. It
  does not touch Eventra, its env files or its data; the project setup follows
  immediately after it.

## Stack

- **Monorepo:** pnpm workspaces + Turborepo
- **API:** Node, TypeScript, Express, Prisma, PostgreSQL
- **Web:** React, TypeScript, Vite, Tailwind CSS
- **Storage:** MinIO locally through an S3-compatible adapter
- **Testing:** Vitest, Supertest, React Testing Library

## Layout

```
apps/api            Express API (@app/api)
apps/web            React frontend (@app/web)
packages/contracts  Shared browser-safe Zod contracts (@app/contracts)
docker/             PostgreSQL test-database bootstrap
prompts/            Raw AI chat exports
```

## Prerequisites

- Node.js `26.2.0` (see `.nvmrc`)
- pnpm `11.29.1` (pinned in `package.json`)
- Docker (PostgreSQL and MinIO)

## Getting started

```bash
pnpm install

# Start PostgreSQL (host port 5433) and MinIO (API 9000, console 9001)
docker compose up -d

# The minio-init service creates the event-media bucket automatically.
```

The development MinIO credentials default to `minioadmin` / `minioadmin` and the
console is at <http://localhost:9001>. They are local-only defaults; override
`MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` and `MINIO_BUCKET` in the shell or a
root `.env` file if you need different values, and set the matching
`STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` and `STORAGE_BUCKET` in
`apps/api/.env` so the API uses the same account and bucket.

The API reads `DATABASE_URL`, the session settings and the storage settings from
`apps/api/.env` (dev) and `apps/api/.env.test` (tests). Copy the examples if you
need to recreate them:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/api/.env.test.example apps/api/.env.test
```

The API validates `NODE_ENV`, `PORT`, `DATABASE_URL`, `TRUSTED_ORIGINS`, the
login rate-limit settings, the Argon2id cost parameters and the S3-compatible
storage settings at startup and refuses to boot if they are invalid.
`.env.test` uses deliberately cheap Argon2id values; production must stay at or
above the OWASP baseline, set `TRUSTED_ORIGINS` explicitly, and provide explicit
storage endpoint, bucket and credentials instead of the local `minioadmin`
defaults. Production also rejects `minioadmin` and requires HTTPS for a
non-loopback storage endpoint.

## Database

Host port `5433` maps to PostgreSQL's `5432` inside the container. The named
`pgdata` volume keeps the dev and test databases across container recreation.

Apply schema changes:

```bash
pnpm --filter @app/api db:migrate       # development database
pnpm --filter @app/api db:migrate:test  # test database (migrate deploy)
```

The initial migration creates `User`, `Session`, `Event`, and `Booking` with
reviewed SQL checks for canonical fields, capacity bounds, booking totals and
status timestamps, plus the active-event partial index.

API database suites run serially, and Turborepo/Vitest result caching is
disabled for tests. Race-condition tests should use `createPrismaClient()` from
`apps/api/src/prisma.ts` so each request gets an independent connection.

All destructive test cleanup must go through `resetDatabase()` in
`apps/api/tests/database.ts`. It aborts unless `NODE_ENV=test`, the cleanup
client's datasource host is local, and the live connection reports
`tickets_test`. Cleanup clients must be created with `createPrismaClient()` so
the guard can verify that client's host.

## Object storage

Images are uploaded and read through the API; PostgreSQL stores only their
application-relative references (`/api/media/event-<uuid>.<ext>`), never a MinIO
host, bucket URL or credential. The named `miniodata` volume keeps objects
across container recreation.

MinIO's own Docker Hub and Quay images were withdrawn in 2026, so
`docker-compose.yml` uses the maintained Chainguard distribution of the same
MinIO server and `mc` client, pinned by digest. It pulls anonymously and needs
no account. The `minio-init` service waits for the health check, creates the
bucket idempotently and leaves it private; browsers read objects through
`GET /api/media/:key`.

Storage configuration in `apps/api/.env`:

| Variable | Local default | Purpose |
| --- | --- | --- |
| `STORAGE_ENDPOINT` | `http://localhost:9000` | S3-compatible API endpoint |
| `STORAGE_REGION` | `us-east-1` | Signing region (MinIO ignores it, AWS/R2 use it) |
| `STORAGE_BUCKET` | `event-media` | Bucket created by `minio-init` |
| `STORAGE_ACCESS_KEY_ID` | `minioadmin` | Server-side access key |
| `STORAGE_SECRET_ACCESS_KEY` | `minioadmin` | Server-side secret |
| `STORAGE_FORCE_PATH_STYLE` | `true` | Path-style URLs for MinIO; set `false` for virtual-hosted S3/R2 |
| `STORAGE_PUBLIC_PATH` | `/api/media` | Application-relative prefix stored in event rows |

To move to AWS S3, Cloudflare R2 or another provider, change these values and
the endpoint/credentials; no application code changes. Production must set the
endpoint, bucket and both credentials explicitly.

### Persistence, backup and reset

- **Backup:** stop writes or accept a consistent-enough local copy, then back up
  both volumes. For PostgreSQL use `pg_dump`; for objects use `mc mirror` from
  the MinIO container (or a host `mc` with the same endpoint and credentials)
  to a backup directory. A database-only backup is incomplete because the rows
  contain media URLs whose bytes live in the bucket.
- **Restore:** restore the database dump first, then mirror the object backup
  back into the same bucket. Keys are immutable and unique, so restored objects
  keep their stored URLs.
- **Reset:** `docker compose down -v` removes `pgdata` and `miniodata` together.
  That is destructive; run migrations and the seed again afterwards. To reset
  only media, stop the stack, remove the `miniodata` volume, and recreate the
  bucket with `docker compose up -d`.

Uploaded objects are never deleted when an event is edited, because another
event may reference the same key and an in-progress form may not have saved yet.
Run the orphan cleanup explicitly or from a scheduler:

```bash
pnpm --filter @app/api db:cleanup:uploads
```

The command reads every event (archived rows included), keeps every cover and
gallery key still referenced anywhere, ignores objects that do not match this
application's upload key shape, and only deletes unreferenced uploads older than
24 hours. The grace window protects an upload that an admin has not saved yet.
It logs counts only and exits nonzero if the bucket or database cannot be read.
No background worker is included, matching the expired-session cleanup.

Upload from the browser through the admin form, or exercise the endpoint
directly after signing in as an admin and saving the session cookie to
`cookies.txt`:

```bash
curl -b cookies.txt -H 'Origin: http://localhost:5173' \
  -F 'file=@cover.png;type=image/png' \
  http://localhost:3000/api/media
# {"image":{"url":"/api/media/<key>.png"}}
```

## API

The assessment's 11 required endpoints are register/login, admin event
create/update/delete/add-seats, list/search, book, history and cancel. The
event-metadata detail route and the `/api/media` upload/read routes below are
documented extensions beyond that required set; they do not change booking,
inventory or authentication semantics.

- `POST /api/auth/register` — creates a `USER` account from `{ name, email, password }`,
  hashes the password with Argon2id, and returns `{ user: { ... } }`. Passwords must
  be 8–128 characters. Duplicate canonical emails return `409`, and unknown fields
  such as `role` return `400`.
- `POST /api/auth/login` — verifies `{ email, password }` against the canonical
  email and Argon2id hash, creates a Session row containing only a SHA-256 token
  digest with a 24-hour expiry, and sets the raw token in a host-only `session`
  cookie. The cookie is HttpOnly, Path=/, SameSite=Lax, expires with the database
  session, and is Secure in production. The response body contains only the
  public user; raw tokens and digests never appear in JSON or logs. Wrong
  passwords and unknown emails both return `401 INVALID_CREDENTIALS`. Repeated
  attempts return `429 TOO_MANY_REQUESTS`.
- `GET /api/auth/me` — uses the authentication middleware and returns the current
  public user and role from the shared response contract. Missing, invalid,
  expired, or revoked sessions return `401 UNAUTHENTICATED`. Password hashes,
  token digests, and session tokens are never returned.
- `POST /api/auth/logout` — requires a valid session, sets `revokedAt` on only
  the current session, clears the `session` cookie using the centralized config,
  and returns `204 No Content`. Other sessions for the same user remain valid.
- `POST /api/events` — admin-only. Accepts `{ eventCode, name, venue, category,
  startsAt, ticketPriceMinor, capacity }` plus the optional metadata below,
  trims text, canonicalizes `eventCode`
  to trimmed uppercase, and requires `startsAt` to be an ISO timestamp with an
  explicit offset. Prices are nonnegative integers and `capacity` is a positive
  integer, both within PostgreSQL's integer range; non-integer or string values
  are rejected. `seatsAvailable` is derived from `capacity` on the server, and
  client-supplied inventory or archival fields return `400`. Responds `201`
  with `{ event: { ... } }`. Anonymous requests return `401`, ordinary users
  return `403`, and cookie-bearing requests must send a trusted `Origin`. A
  duplicate canonical code, including one still held by an archived event,
  returns `409 EVENT_CODE_IN_USE`; the database unique index decides, so
  simultaneous creates cannot both succeed.
- **Event metadata** — `POST /api/events` and `PUT /api/events/:id` also accept
  optional `description` (at most 2000 characters), `coverImageUrl`,
  `galleryImageUrls` (at most 8 entries, empty by default), and
  `latitude`/`longitude` (-90 to 90 and -180 to 180). Coordinates must be
  supplied together. An image URL is either an absolute `http`/`https` URL or a
  public asset path beginning with `/`; other schemes, embedded credentials,
  protocol-relative forms, control characters and traversal segments return
  `400 VALIDATION_ERROR`. On update, omitted metadata keeps its stored value,
  `null` clears a value or both coordinates together, and `[]` clears the
  gallery. Every event response includes these fields.
- `GET /api/events` — requires a session (either role) and returns
  `{ events: [...] }` ordered by `startsAt` ascending then `id` ascending. The
  wrapper leaves room for pagination metadata later. Sold-out events are
  included, and an event at or past its start instant is excluded. Anonymous
  requests return `401 UNAUTHENTICATED`.
- `PUT /api/events/:id` — admin-only, and replaces only the editable fields
  (`eventCode`, `name`, `venue`, `category`, `startsAt`, `ticketPriceMinor`, and
  the optional metadata). Omitted metadata keeps its stored value; `null`
  clears `description`, `coverImageUrl`, and both coordinates together, and
  `[]` clears the gallery. Inventory fields are rejected with `400` and the
  stored `capacity` and
  `seatsAvailable` are preserved. An event may keep its own code; another
  event's code returns `409 EVENT_CODE_IN_USE`. Missing or archived events
  return `404`, moving a started event's start into the future returns
  `409 EVENT_ALREADY_STARTED`, and rescheduling after a confirmed booking
  returns `409 EVENT_HAS_CONFIRMED_BOOKINGS`. The lock, read, and write share
  one transaction, with a parameterized `SELECT … FOR UPDATE` taken first.
- `POST /api/events/:id/add-seats` — admin-only, body `{ seats }` with a
  positive integer. Capacity and availability increase by the same amount
  inside the locked transaction, so confirmed bookings are untouched. Missing
  or archived events return `404`, started events return
  `409 EVENT_ALREADY_STARTED`, and an addition that would pass PostgreSQL's
  integer range returns `409 SEAT_CAPACITY_OVERFLOW`. Responds `200
  { event }`.
- `DELETE /api/events/:id` — admin-only soft delete. Sets `deletedAt` and
  returns `204`, so the row, its bookings, and its code remain for history and
  uniqueness. Missing or already archived events return `404`. Any confirmed
  booking, including a historical one, blocks archival with
  `409 EVENT_HAS_CONFIRMED_BOOKINGS`; cancelled bookings do not. It uses the
  same row lock and transaction as the other mutations.
- `GET /api/events/search` — authenticated. Optional `name`, `venue`, and
  `category` query parameters: name and venue match case-insensitive
  substrings, category matches case-insensitively but exactly. Filters combine
  with AND, blank values are ignored, and unknown parameters return `400`.
  Results follow the listing rules — archived and started events excluded,
  sold-out events included, ordered by `startsAt` then `id` — and use the same
  `{ events: [...] }` contract.
- The same endpoint also accepts `from` and `to` as ISO timestamps with an
  explicit offset, where `from` is inclusive and `to` is exclusive, plus
  `minPriceMinor` and `maxPriceMinor` as inclusive non-negative integers capped
  at PostgreSQL's integer maximum. These combine with AND alongside `name`,
  `venue`, and `category`; blank values are ignored. When both date bounds are
  supplied, `from` must be earlier than `to`, and when both price bounds are
  supplied `minPriceMinor` must not exceed `maxPriceMinor`; either violation
  returns `400 VALIDATION_ERROR`. Equal price bounds query an exact price.
- `GET /api/events/:id` — requires a session (either role) and returns
  `{ event: { ... } }` for one non-archived event, including the metadata.
  Unlike listing and search it does not filter on `startsAt`, so a started
  event stays readable for direct links and history. Missing or archived events
  return `404`, a malformed id returns `400 VALIDATION_ERROR`, and anonymous
  requests return `401 UNAUTHENTICATED`.
- `POST /api/media` — admin-only image upload. The multipart body uses the
  `file` field, must carry a trusted `Origin` when the session cookie is
  present, and accepts JPEG, PNG or WebP up to 5 MB. The server checks the
  declared MIME type and the file's magic bytes, rejects SVG and mismatched
  content, and stores the object under a fresh UUID key. It responds `201`
  with `{ image: { url } }`, where `url` is the application-relative
  `/api/media/<key>` reference to put in `coverImageUrl` or
  `galleryImageUrls`. Errors are `401`/`403` for access, `413 FILE_TOO_LARGE`,
  `415 UNSUPPORTED_FILE_TYPE`, `400 INVALID_FILE_TYPE`, and
  `502 STORAGE_UNAVAILABLE`; provider details are never returned.
- `GET /api/media/:key` — serves an uploaded object by its opaque key. The
  route is public because the URL is the stable event-media reference and
  contains no credentials; the bucket itself remains private. It returns the
  stored content type, a long-lived immutable cache header, `404` for a missing
  object, `400` for a malformed key, and `502` when storage is unreachable.
  Existing `/images/...` and absolute `https://` metadata URLs keep working
  unchanged.
- `POST /api/events/:id/book` — any signed-in user. Accepts `{ tickets }` as a
  positive integer (the stored column remains `ticketCount`) and books in one
  `READ COMMITTED` transaction: the event row is locked, re-read, and
  eligibility is decided with PostgreSQL's `clock_timestamp()`. The server
  derives the buyer, copies the current unit price, snapshots the total,
  decrements availability, and inserts a `CONFIRMED` booking. Responds
  `201 { booking }` after commit, with `totalPriceMinor` serialized as a
  decimal string. Missing or archived events return `404`, started events
  `409 EVENT_ALREADY_STARTED`, and more tickets than remain
  `409 INSUFFICIENT_SEATS`; rejections write nothing.
- `GET /api/bookings/me` — any signed-in user. Returns `{ bookings: [...] }` for
  the caller only, including confirmed and cancelled bookings for past and
  archived events. Each row carries the stored unit price and total (decimal
  string) plus current event metadata — code, name, venue, category, start —
  so historical purchases stay readable after the event leaves discovery.
  Ordering is `bookedAt` descending, then `id` ascending.
- `POST /api/bookings/:id/cancel` — the booking's owner only. Cancels a
  `CONFIRMED` booking before its event starts, sets `cancelledAt`, and restores
  the stored ticket count to `seatsAvailable`; capacity and the recorded prices
  stay unchanged. Missing bookings return `404`, someone else's booking `403`,
  a second cancellation `409 BOOKING_ALREADY_CANCELLED`, and a started event
  `409 EVENT_ALREADY_STARTED`. One `READ COMMITTED` transaction locks the event
  row before the booking row, re-checks eligibility with `clock_timestamp()`,
  and requires exactly one updated booking. Responds `200 { booking }` with the
  cancelled state; `cancelledAt` stays internal.

Authentication middleware validates the `session` cookie, loads the current
user role from the database, and attaches `{ userId, role, sessionId }` to
`request.auth` for protected routes. Missing or invalid sessions return
`401 UNAUTHENTICATED`. Admin-only routes add `requireAdmin` after authentication;
ordinary users receive `403 FORBIDDEN`. Role changes apply on the next request
without a new login.

Errors use `{ error: { code, message } }` for 400, 401, 403, 404, 409, and 413
responses. Unexpected failures return a sanitized 500 and are logged without
raw error details. Prisma error-level logging is disabled so query arguments
cannot leak into logs.

Helmet is enabled, and credentialed CORS is restricted to `TRUSTED_ORIGINS`.
State-changing requests carrying the `session` cookie must send an explicit
trusted `Origin`; missing, `null`, and foreign origins return `403`. Unauthenticated
mutations and GET requests are unaffected by the missing-Origin rule. Mutation
bodies must use `application/json` or receive `415`. Request logs contain only
method, path, status, and duration; bodies and sensitive headers are never
logged.

## Backend structure

Each implemented `apps/api/src/modules/<module>` separates `routes` (Express
wiring), `controllers` (validation and HTTP responses), `services` (business
rules and transaction orchestration), and `repositories` (Prisma queries).
Layers are plain functions built by small factories, with dependencies passed
explicitly. Auth, admin event creation, updates, seat additions, archiving,
upcoming-event listing, search, ticket booking, personal booking history,
cancellation, and image media are implemented. Storage lives behind
`modules/storage`'s `StorageAdapter`; only `s3-storage.ts` imports the AWS SDK,
so MinIO locally and S3/R2 later use the same byte-level behavior.

## Shared contracts

Browser-safe Zod schemas and inferred DTOs live in `packages/contracts`
(`@app/contracts`). Both apps depend on the workspace package. Only contracts
for implemented behavior are added; keep Prisma, Node-only APIs, and secrets
out of this package.

Turbo builds dependency packages before `dev`, `test`, and `typecheck`, so the
root commands work from a clean checkout. If you run a package script directly,
build the contracts package first.

## Frontend structure

The React app has the Eventra design system, layout, authentication, event
discovery, ticket booking, personal booking history and the upcoming-event
admin dashboard:

- `apps/web/src/index.css` owns the Eventra tokens (`@theme`), base typography
  and global focus/motion rules. Use the generated utilities (`bg-ink`,
  `font-display`, `rounded-card`) instead of raw hex values.
- `apps/web/src/components/ui` holds the shared primitives: `Button`/
  `buttonClasses`, `Badge`, `Card`, `Container`, `Field`/`Input`, `Logo`,
  `StatePanel`, `SkipLink` and `SectionHeading`.
- `apps/web/src/lib/api` is the typed client. It sends the session cookie on
  every call, maps error envelopes to `ApiError`, and parses responses with
  `@app/contracts`.
- `apps/web/src/app` holds the router and root layout.
  `apps/web/src/features/auth` holds the session provider and route guards,
  `apps/web/src/features/events` holds the homepage, discovery, details,
  gallery and booking, `apps/web/src/features/bookings` holds the personal
  history and cancellation, and `apps/web/src/features/admin` holds the
  dashboard, event forms and inventory dialogs.

`/login` and `/register` are public. `/bookings` requires a session and
`/admin` requires the current `ADMIN` role; anonymous visitors are redirected
to sign in and returned to the page they asked for. The homepage is public but
only shows the catalogue to signed-in visitors, and `/events` plus
`/events/:id` require a session. Discovery filters live in the URL
(`name`, `venue`, `category`, `from`, `to`, `minPriceMinor`,
`maxPriceMinor`), combine through the existing search endpoint, and survive
reload, sharing and browser Back. The detail page renders the organiser's
cover, description, supplied gallery, event information and a quantity-based
booking panel. Booking prices and totals come from the API; the confirmed
receipt shows the server booking reference and amount and links to
`/bookings`. That page lists the signed-in user's whole history with All,
Upcoming, Past and Cancelled views, keeps the stored price and total, and
allows cancelling only confirmed bookings for events that have not started.
Cancellation asks for confirmation, releases every ticket in the booking and
refreshes the list from the server. `/admin` is limited to the `ADMIN` role and
manages the upcoming catalogue: metrics, search and category filters, create
and edit forms with metadata and image previews, add seats, and archive
confirmation, all refreshed from the API after each mutation. The cover and
gallery controls accept either uploaded files or the existing URL inputs; an
upload shows progress, appends the returned `/api/media/...` URL, supports
removal, and reports unsupported, oversized, session, network and storage
failures without discarding the rest of the form.

## Admin seed

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `apps/api/.env` or pass them inline:

```bash
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='change-me-to-a-long-password' \
  pnpm --filter @app/api db:seed
```

The seed reuses the shared email/password validation and Argon2id hashing. It
creates an `ADMIN` only when the canonical email is unused. Re-running is
idempotent: an existing admin is left unchanged, while an existing ordinary
`USER` with that email causes the seed to fail rather than promote the account.
Passwords and hashes are never logged. See `apps/api/.env.example` for the
variables.

For the Eventra development catalogue, run
`pnpm --filter @app/api db:seed:events`. It upserts four upcoming events that
reference the frontend's sample WebP assets (`/images/catalog/...` and
`/images/galleries/theatre/...`) and never changes capacity or availability. The assets
must exist in `apps/web/public`; this seed is optional and separate from admin
seeding.

## Expired session cleanup

Remove expired sessions:

```bash
pnpm --filter @app/api db:cleanup:sessions
```

The command deletes sessions whose `expiresAt` is at or before the current time,
preserves active sessions, is safe to rerun, and logs only the number deleted.
No background worker or scheduling dependency is included.

Run it daily with your existing scheduler. For example:

```cron
0 3 * * * cd /path/to/event-ticket-booking && pnpm --filter @app/api db:cleanup:sessions >> /var/log/ticket-session-cleanup.log 2>&1
```

## Commands

Run from the repo root:

```bash
pnpm dev             # all apps in watch mode
pnpm build           # build all apps
pnpm test            # run all test suites
pnpm test:coverage   # run all test suites with coverage
pnpm lint            # lint the web app (the API has no lint script yet)
pnpm typecheck       # type-check all apps
pnpm --filter @app/api db:cleanup:uploads   # remove old unreferenced uploads
```

## Development servers

```bash
pnpm --filter @app/api dev   # API on http://localhost:3000
pnpm --filter @app/web dev   # Web on http://localhost:5173
```

The Vite dev server proxies `/api` to the API on port `3000`. Set
`API_PROXY_TARGET` to point the proxy at another API port when 3000 is taken.

## Deferred optional enhancements

These were deliberately left out of the submission and are not required by the
assessment:

- Interactive maps, geocoding or directions for the stored coordinates.
- Admin catalogue extensions beyond the upcoming catalogue: historical or
  archived event inventory, revenue/booking analytics and bulk operations.
- JavaScript bundle optimization or route-level code splitting. The production
  build succeeds; Vite only prints its 500 kB chunk-size advisory.

## Known limitations

- Authentication uses opaque, database-backed session cookies rather than bearer
  JWTs. It is token-based and revocable, but API clients must carry cookies.
- Login throttling is in-process and keyed on the client address. Behind a
  reverse proxy, configure trusted proxy handling or every request shares one
  bucket; registration is not rate limited.
- Listing and search decide "upcoming" with the application clock, while
  booking, cancellation, rescheduling and seat additions read PostgreSQL's
  `clock_timestamp()` under the row lock. Keep the two clocks in sync.
- `DELETE /api/events/:id` archives an event; it never hard-deletes, and it
  refuses while a confirmed booking exists.
- Lists and search return every matching upcoming event; pagination is not
  implemented.
- The API has no lint script; root `pnpm lint` currently covers the web app.
- Event media and location are mixed: admins may upload JPEG, PNG or WebP
  images up to 5 MB or keep using `/images/...` and absolute `https://` URLs,
  while coordinates remain numbers the API does not geocode or verify. Uploaded
  binaries are not resized, stripped of metadata, virus-scanned or converted;
  there are no thumbnails or CDN. The API stores only application-relative
  `/api/media/...` references.
- `GET /api/media/:key` is public and cacheable because the opaque key is the
  stable reference and the bucket stays private; media access is not
  session-gated. Keys are not enumerable through the API.
- Local image paths such as `/images/catalog/live-concert.webp` are still
  frontend-relative and continue to work; the API serves only uploaded
  `/api/media/...` objects.
- Orphan cleanup is a command, not a background worker. It keeps every
  referenced key and every upload younger than 24 hours; schedule
  `db:cleanup:uploads` externally if objects should be reclaimed automatically.
- Event galleries show only supplied `galleryImageUrls`; category artwork is
  never presented as an organiser's photo. Interactive maps are not
  implemented, and the detail page does not link to a map.
- Booking history has no refund, payment, QR code or ticket-download flow. The
  API stores no such data, so the interface does not imply it exists.
- The admin dashboard reads the upcoming discovery collection because there is
  no historical or archived event endpoint. Past and archived events cannot be
  listed, edited or restored here, and the dashboard says so. Its metrics cover
  upcoming events only, not revenue or bookings.
- Discovery search returns events, not facets: there are no category counts,
  price histograms or popularity signals, and the homepage never invents
  discounts or ratings.
- The homepage requests the catalogue only after `/auth/me` resolves to a
  signed-in user, so anonymous visitors see the editorial shell without any
  protected event data.
- A failed session check is treated as signed out. Protected routes redirect to
  sign in, but there is no background refresh if a session expires while an
  already-open page waits for input.
- Booking has no server-side idempotency key. If the browser loses a booking
  response, the UI marks the outcome unknown and sends the user to history
  instead of retrying, because a retry could create a second confirmed booking.

## Screenshots

Captured against the real API, PostgreSQL and MinIO during final verification.
The Markdown uses absolute CDN URLs so the images also render in clients that do
not resolve repository-relative paths; the same files are committed under
[`docs/screenshots/`](docs/screenshots).

**Discovery — desktop**

![Discovery catalogue at 1440px](https://cdn.jsdelivr.net/gh/TalibMushtaq/eventra@main/docs/screenshots/discovery-desktop.png)

**Discovery and event detail — mobile (390px)**

| Discovery | Event detail |
| --- | --- |
| ![Discovery catalogue at 390px](https://cdn.jsdelivr.net/gh/TalibMushtaq/eventra@main/docs/screenshots/discovery-mobile.png) | ![Event detail at 390px](https://cdn.jsdelivr.net/gh/TalibMushtaq/eventra@main/docs/screenshots/event-detail-mobile.png) |

**Event detail — desktop**

![Event detail with booking rail at 1440px](https://cdn.jsdelivr.net/gh/TalibMushtaq/eventra@main/docs/screenshots/event-detail-desktop.png)

**Admin dashboard — mobile (390px)**

![Admin dashboard at 390px](https://cdn.jsdelivr.net/gh/TalibMushtaq/eventra@main/docs/screenshots/admin-mobile.png)

## My AI Usage

I used DeepSeek V4.1 Flash in OpenCode to scaffold the project and help implement, test and verify the backend, frontend, booking flow and media uploads. I used ChatGPT (Codex) to review the implementation, identify gaps, plan the next steps, and help draft this section. I used Claude for the first pass of the design prototype and ChatGPT 6.2 Sol to customise it further; `docs/design/README.md` records that provenance. For the final phase I also used OpenCode subagents for independent review, Playwright MCP for real browser verification, and Context7 to check current Multer and AWS SDK APIs rather than relying on memory.

- **Classes to plain functions.** The AI introduced classes while splitting the
  API into routes, controllers, services, and repositories. During review, I
  found plain functions easier to follow and explain. I asked the AI to keep the
  same boundaries and pass dependencies such as Prisma and the password hasher
  explicitly. I learned to state my coding preferences before asking for
  structural changes.
- **bcrypt to Argon2id.** Registration started with bcrypt. I switched to
  Argon2id to configure memory and time costs separately. The password-hasher
  interface kept the change local, and I used AI to help add tests for hashing,
  verification, and password length.
- **Opaque session tokens.** I used AI to compare JSON Web Tokens (JWTs) and
  opaque tokens during design. I chose opaque tokens backed by database sessions
  so logout can revoke one session at a time. The design stores only a SHA-256
  digest of each token and uses an HTTP-only cookie for the token itself. The
  trade-off I accepted is a database lookup on each authenticated request.
- **Object storage instead of URL-only metadata.** I used AI to compare a new
  media table with reusing the existing cover and gallery columns. Reusing the
  columns kept one source of truth; `StorageAdapter` keeps MinIO, S3 and R2 a
  configuration change. I rejected direct MinIO URLs in the database and kept
  uploads admin-only with server-side signature checks.

The most useful AI contribution was speed: generating edge-case tests, tracing
concurrency paths, and repeatedly driving the real browser and database. The
parts that needed human judgement were scope control, security trade-offs,
deciding what not to build, and rejecting changes that weakened the booking or
inventory invariants. I reviewed the final diff, commit history and verification
evidence rather than accepting generated output at face value.
