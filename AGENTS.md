# Project Agent Instructions

## Authentication and passwords

- Passwords use Argon2id behind a `PasswordHasher` interface (`hash`, `verify`),
  injected into the auth service.
- Session tokens stay `crypto.randomBytes` + SHA-256. Successful login creates
  a Session row with a 32-byte Base64URL token's SHA-256 digest and an absolute
  24-hour expiry, then sets the raw token in a host-only `session` cookie:
  HttpOnly, Path=/, SameSite=Lax, Secure in production, with expiry aligned to
  the database session. Never put the raw token or digest in JSON or logs.
- Cookie configuration lives in `session-cookie.ts` so logout can reuse it.
- Authentication middleware reads the `session` cookie, hashes the token with
  SHA-256, validates expiry and revocation through the repository, and attaches
  `{ userId, role, sessionId }` to `request.auth`. It returns
  `401 UNAUTHENTICATED` for missing, malformed, invalid, expired, or revoked
  sessions. The current role is read from the database on every request.
- Admin authorization uses `requireAdmin` after authentication. It allows only
  the current `ADMIN` role and returns `403 FORBIDDEN` for ordinary users.
  Because the auth middleware reads the current role on every request, role
  changes take effect without a new login.
- `GET /api/auth/me` uses the authentication middleware and returns the shared
  public-user contract. Never include password hashes, token digests, or session
  tokens.
- `POST /api/auth/logout` uses the authentication middleware, revokes only the
  current session, clears the centralized session cookie, and returns `204`.
  Other sessions for the same user remain authenticated.
- Hash params come from config: cheap in `.env.test`, OWASP-or-stronger in
  production.
- Password length: min 8, max 128 (Zod).
- Admin seeding reads `ADMIN_EMAIL` and `ADMIN_PASSWORD`, reuses shared
  validation and Argon2id, leaves existing admins unchanged, refuses to promote
  an existing `USER`, and never logs passwords or hashes.
- Login failures return a generic `401 INVALID_CREDENTIALS`; unknown emails
  still verify a configured dummy hash to avoid timing leaks.
- Login attempts are rate limited per client IP. Session issuance is separate
  from authentication.
- Expired sessions are removed by `pnpm --filter @app/api db:cleanup:sessions`.
  The command preserves active sessions, logs only the deleted count, and should
  be run daily via an external scheduler; do not add in-process workers or
  scheduling dependencies.

## Backend module layout

- Keep the `auth`, `events`, `bookings`, `media`, and `storage` module boundaries
  under `apps/api/src/modules/`.
- Each implemented module separates `<module>.routes.ts`,
  `<module>.controller.ts`, `<module>.service.ts`, and
  `<module>.repository.ts`. Modules without behavior stay route-only
  placeholders until their layers are needed; modules with no own persistence
  (such as `media`) omit the repository layer.
- Prefer plain functions and small factories, such as
  `createAuthRepository(prisma)` and
  `createAuthService(repository, passwordHasher)`. Do not introduce classes
  unless instance state is genuinely required; custom error types remain
  classes.
- Routes own Express wiring only.
- Controllers own request validation and HTTP response mapping.
- Services own business rules and transaction orchestration.
- Repositories own all Prisma queries and translate persistence errors into
  domain errors.
- Do not run Prisma queries in controllers or services; inject the module
  repository instead. Generated model types may be used for typing at the
  boundaries.

## Events

- `POST /api/events`, `PUT /api/events/:id`, `POST /api/events/:id/add-seats`,
  and `DELETE /api/events/:id` require `ADMIN`; `GET /api/events`,
  `GET /api/events/:id`, and `GET /api/events/search` require any session.
- `eventCode` is canonicalized to trimmed uppercase in `@app/contracts` and a
  database check enforces the same form. Uniqueness is global, so archived rows
  keep their code reserved. Translate Prisma `P2002` in the repository and
  return `409 EVENT_CODE_IN_USE`.
- `capacity` is the only client-settable inventory field. The service derives
  `seatsAvailable` from it on creation; never accept availability, `deletedAt`,
  or other server state from a client (the schemas are strict).
- Event metadata is optional and provider-independent: `description` (at most
  2000 characters), `coverImageUrl`, `galleryImageUrls` (`String[]`, at most 8,
  database default empty), and `latitude`/`longitude` (-90..90 and -180..180,
  both or neither). Image URLs accept an absolute `http`/`https` URL with an
  authority or a path beginning with `/` for a frontend public asset; reject
  other schemes, credentials, backslashes, control characters and traversal.
  Keep the scheme rule in `@app/contracts` so the browser and API agree.
- Metadata follows the strict-schema rule: absent fields keep their stored
  value on `PUT`, `null` clears a value or both coordinates, and `[]` clears
  the gallery. Never default an omitted update field to `null`; an older client
  must not erase metadata. Coordinate pairing is a Zod refinement.
- `PUT /api/events/:id` is admin-only and replaces only the editable fields.
  Inventory fields are rejected by the strict schema and preserved from the
  stored row; an event keeps its own code but stealing another's returns
  `409 EVENT_CODE_IN_USE`. Missing or archived rows return `404`. Moving a
  started event's start forward returns `409 EVENT_ALREADY_STARTED`, and
  rescheduling after a confirmed booking returns
  `409 EVENT_HAS_CONFIRMED_BOOKINGS`.
- Updates take a parameterized `SELECT id FROM "Event" WHERE id = $1 FOR UPDATE`
  inside a transaction before reading state. Booking and cancellation use the
  same lock and must not read mutable state before acquiring it.
- `POST /api/events/:id/add-seats` accepts `{ seats }` as a positive integer
  and increments `capacity` and `seatsAvailable` together under the same lock,
  after re-reading the event. Refuse missing, archived, or started events, and
  return `409 SEAT_CAPACITY_OVERFLOW` when `capacity + seats` would exceed
  `POSTGRES_INTEGER_MAX`. Never set the counters from client-supplied values.
- `DELETE /api/events/:id` soft-deletes by setting `deletedAt`; never remove the
  row, so bookings keep their event and the code stays reserved. Refuse with
  `409 EVENT_HAS_CONFIRMED_BOOKINGS` while any `CONFIRMED` booking exists,
  including a historical one; cancelled bookings do not block. Missing or
  already archived events return `404`, and success returns `204`.
- `startsAt` must be an ISO timestamp with an explicit offset. Integer inputs
  are bounded to PostgreSQL's `INTEGER` range at the contract boundary.
- Listing returns `{ events: [...] }`, filters `deletedAt IS NULL` and
  `startsAt > now` in the repository, includes sold-out events, and orders by
  `(startsAt, id)` ascending. An event at the request instant counts as started.
- Listing and search use the process clock for the "upcoming" boundary; every
  eligibility decision (booking, cancellation, rescheduling a start, adding
  seats) reads `clock_timestamp()` after the row lock. Do not swap those.
- `GET /api/events/:id` requires any session, reads through the repository with
  only `deletedAt IS NULL` as the filter, and returns the shared `{ event }`
  wrapper. Past events are readable here even though listing and search exclude
  them; archived and missing rows return `404`, malformed ids return `400`.
  Register it after `/search` so the literal segment is not parsed as an id.
  Extend `toPublicEvent`; do not add a second presenter.
- `GET /api/events/search` reuses `findUpcomingEvents` with optional `name`,
  `venue`, `category`, `from`, `to`, `minPriceMinor`, and `maxPriceMinor`
  filters from `searchEventsQuerySchema`: name and venue are case-insensitive
  substrings, category is a case-insensitive exact match, `from` and the price
  bounds are inclusive, `to` is exclusive, filters combine with AND, and blank
  values mean "no filter". `from` must be earlier than `to` when both are
  given, and `minPriceMinor` must not exceed `maxPriceMinor`; both are Zod
  refinements mapping to `400 VALIDATION_ERROR`. Keep filtering and ordering in
  the repository rather than in the service.
- `POST /api/events/:id/book` requires any session and accepts `{ tickets }`
  (the assessment's name); validate it as a positive integer, store it as
  `ticketCount`, then use `findLockedActiveEvent`, read `clock_timestamp()`
  after the lock, and treat `startsAt <= now` as closed. Snapshot
  `unitPriceMinor`, compute the total with BigInt, decrement `seatsAvailable`,
  and insert the `CONFIRMED` booking on the same transaction client. Return
  `201` only after commit and serialize `totalPriceMinor` as a decimal string.
  Reject missing or archived (`404`), started (`409 EVENT_ALREADY_STARTED`),
  and insufficient seats (`409 INSUFFICIENT_SEATS`). Never accept the buyer,
  price, or status from the body.

## Media uploads

- `POST /api/media` is admin-only and accepts one multipart file in the `file`
  field. Authentication and `Origin` validation run before Multer buffers the
  body. `GET /api/media/:key` serves the stored object and is intentionally
  public because the opaque key is the stable event-media reference.
- Only JPEG, PNG, and WebP are accepted. Validate the declared MIME type and the
  file signature (magic bytes); reject SVG, other formats, and a signature that
  disagrees with the declared type. Enforce the shared 5 MB limit. Never trust
  the filename or extension for either validation or the stored key.
- Object keys are `event-<uuid>.<jpg|png|webp>`, generated server-side, so
  repeated filenames never collide and cleanup can ignore other tenants in a
  shared bucket. Store the object in the configured S3-compatible bucket and
  return the application-relative `/api/media/<key>` URL. Never store
  a MinIO endpoint, bucket URL, access key, or localhost-specific host in
  PostgreSQL; reuse `coverImageUrl` and `galleryImageUrls` instead of adding a
  media table.
- All provider access goes through `StorageAdapter` in
  `apps/api/src/modules/storage`. Only the S3 adapter imports the AWS SDK.
  `STORAGE_ENDPOINT`, region, bucket, credentials, path-style and public-path
  settings select MinIO, S3, R2 or another compatible provider. Production must
  set explicit storage settings; do not fall back to `minioadmin`.
- Storage failures become `502 STORAGE_UNAVAILABLE` with a generic message.
  Never return provider hosts, credentials, or driver errors.
- Orphan cleanup is the `db:cleanup:uploads` command. Read every event (archived
  rows included), keep every referenced cover and gallery key, ignore objects
  outside the upload key pattern, and delete only unreferenced uploads older than
  the 24-hour grace window. Never delete on event edit or image removal because
  another event may share the key and an in-progress form may not have saved.
  Do not add an in-process cleanup worker or scheduler.

## Bookings

- `GET /api/bookings/me` scopes to `request.auth.userId`, never to a query
  parameter, and returns every status plus bookings for past or archived
  events. Order by `(bookedAt DESC, id ASC)` in the repository to match the
  `(userId, bookedAt DESC, id)` index.
- History exposes the booking's stored `unitPriceMinor` and `totalPriceMinor`
  (decimal string) together with a deliberately small current event summary
  (code, name, venue, category, start); never the event's current price, and
  not the media or coordinate metadata.
- Booking creation stays in the events module: the transaction is event-owned
  (`findLockedActiveEvent` → clock → decrement → insert), and the bookings
  module composes the same event query facade for cancellation rather than
  duplicating the lock.
- `POST /api/bookings/:id/cancel` is owner-only and runs one transaction that
  locks the event then the booking, re-reads both, checks ownership, status,
  and `clock_timestamp()` eligibility (`startsAt <= now` is closed),
  conditionally updates exactly one `CONFIRMED` row to `CANCELLED` with
  `cancelledAt`, and restores the stored `ticketCount` to `seatsAvailable`.
  Capacity and stored prices are never changed. This lock order is the only
  order cancellations may use.
- Error precedence is deliberate: a foreign booking returns `403` before any
  status check, and a booking whose event is archived or missing returns the
  event `404` before booking checks. Do not reorder these.
- `restoreSeats` lives on the bookings facade because it is the cancellation
  write. It increments only `seatsAvailable`; never assign `capacity` or the
  stored prices to "repair" an inconsistent row.

## Frontend

- Styling comes from `apps/web/src/index.css`: Eventra tokens registered in
  Tailwind `@theme`. Use utilities (`bg-ink`, `text-cream`, `font-display`,
  `rounded-card`) rather than raw hex or one-off arbitrary colours.
- Reuse `apps/web/src/components/ui` primitives before adding new ones. Keep
  controls at least 44px, keep a visible focus ring, and respect
  `prefers-reduced-motion`.
- Network calls go through `apps/web/src/lib/api`. It sends
  `credentials: "include"`, maps the `{ error: { code, message } }` envelope to
  `ApiError`, and parses every response with `@app/contracts`. Do not call
  `fetch` in components or hardcode response shapes.
- Routes, layout and pages live in `apps/web/src/app`; register routes in
  `router.tsx` and mount them inside `RootLayout`. Placeholders stay honest
  until the feature exists.
- No production mock data. Placeholders and empty states are explicit; the
  sample catalogue comes from `db:seed:events`.
- Keep the frontend dependency-light: add a package only for a clear need.
- Authentication state lives in `apps/web/src/features/auth`: `AuthProvider`
  restores `/auth/me` once, `useAuth` exposes the public user, and
  `RequireAuth`/`RequireAdmin` guard routes. The session cookie is HttpOnly;
  never read or store it in JavaScript, and never trust `document.cookie` for
  auth decisions.
- Sign-in and registration reuse the shared schemas, show field-level errors,
  return generic credential copy, and redirect only to same-site paths
  (`safeRedirect`). Registration does not create a session; it routes to login.
- Navigation shows the admin link only for the server-returned `ADMIN` role,
  and the server remains the authorization boundary.
- Event screens live in `apps/web/src/features/events`. `event-format.ts` owns
  price, date and artwork formatting: prices are integer minor units, uploaded
  `coverImageUrl` always wins, and category art is only a local fallback for
  events without a cover, never presented as the organiser's own image.
- Discovery is session-only because its endpoints are authenticated. The URL
  is the source of truth for filters (`name`, `venue`, `category`, `from`,
  `to`, `minPriceMinor`, `maxPriceMinor`); the form only writes the URL on
  Apply. Calendar `from` maps to local midnight, calendar `to` maps to local
  midnight of the next day because the API bound is exclusive, and rupee
  inputs convert to paise. Invalid or inverted ranges stay out of the URL and
  the request, and are explained on the field.
- The homepage must not fetch the catalogue for anonymous visitors: it renders
  the public editorial shell until `/auth/me` reports a session. Never hardcode
  events, discounts, ratings or popularity. Sold out means
  `seatsAvailable <= 0`.
- Event cards and ticket stubs link to `/events/:id`. The detail page loads
  through `api.events.get`, treats missing, archived and malformed ids as a
  not-found state, and renders only the organiser's supplied
  `galleryImageUrls`; category artwork never stands in for an event photo. The
  native `<dialog>` gallery viewer traps focus, closes on Escape and returns
  focus to the thumbnail that opened it.
- Booking is server-authoritative. The quantity selector is bounded by the
  displayed availability, the preview total uses BigInt, and the receipt shows
  the booking id, quantity and `totalPriceMinor` returned by the API. Block
  duplicate submissions with both pending state and an in-flight ref, refresh
  availability after success and after `INSUFFICIENT_SEATS` or
  `EVENT_ALREADY_STARTED`, and never skip the server check because the UI
  believes seats exist. A 401 in the booking panel uses a full document
  navigation to `/login` so a stale auth provider cannot bounce straight back.
- The booking panel is first in the detail page DOM so it appears above the
  overview on phones; it only becomes the sticky right rail at `lg`.
- Booking history lives in `apps/web/src/features/bookings`. The endpoint scopes
  by session, so never pass a user id. Filters are client-side views over one
  server-ordered list: Upcoming is confirmed and not started, Past is
  `startsAt <= now` for any status, and Cancelled is the status; Past and
  Cancelled intentionally overlap. Cards show the stored `unitPriceMinor`,
  `totalPriceMinor` and `bookedAt`, never a current event price, and keep
  cancelled records visible.
- Offer cancellation only for `CONFIRMED` bookings whose event has not started.
  The confirmation dialog states that every ticket in the booking is released,
  blocks duplicate submissions with pending state plus an in-flight ref, and
  refreshes history only after the server confirms. On stale eligibility
  (`BOOKING_ALREADY_CANCELLED`, `EVENT_ALREADY_STARTED`, 404) show the message,
  disable the action, and defer the history refresh until the dialog closes so
  the card cannot unmount the explanation. A 401 uses a full document link to
  `/login`. Never add refunds, payments, QR codes or ticket downloads.
- The admin dashboard lives in `apps/web/src/features/admin` and reads the
  same upcoming `GET /api/events` collection as discovery. Never describe those
  rows as a complete inventory or derive revenue, booking or historical
  analytics from them; the page states the upcoming-only limitation. Past and
  archived events cannot be managed until a dedicated endpoint is approved.
- Admin forms use the shared create/update schemas. Capacity is editable only
  on create; edit shows capacity and availability read-only and sends no
  inventory fields. Metadata is always sent explicitly: blank description or
  cover becomes `null`, an empty gallery becomes `[]`, and coordinates are
  both-or-neither. On edit, an unchanged local start must send the stored ISO
  instant so a metadata-only save cannot trip the reschedule restriction.
- Inventory changes go through `POST /api/events/:id/add-seats`; archive goes
  through `DELETE /api/events/:id` after a confirmation that explains discovery
  removal, code reservation and booking history. Refresh the list from the
  server after every mutation and surface `EVENT_CODE_IN_USE`,
  `EVENT_HAS_CONFIRMED_BOOKINGS`, `EVENT_ALREADY_STARTED`,
  `SEAT_CAPACITY_OVERFLOW`, 401/403, network and validation failures without
  pretending the local counters changed.
- Admin cover and gallery controls keep the existing URL inputs and add upload
  buttons from `apps/web/src/features/admin/components/image-upload-button.tsx`.
  Uploads use the XHR progress path in `lib/api/uploads.ts`, show progress, set
  the returned `/api/media/...` URL, allow removal and respect the eight-image
  gallery limit. Keep the server authoritative for type and size; map
  `FILE_TOO_LARGE`, `UNSUPPORTED_FILE_TYPE`, `INVALID_FILE_TYPE`, 401, 403,
  network and `STORAGE_UNAVAILABLE` to specific copy. Block saving and closing
  while an upload is in flight, and never set `Content-Type` on the multipart
  request.
- Interactive maps remain a later phase. Do not add image resizing,
  thumbnails, CDN rewriting, virus scanning or metadata stripping here.
- Additional motion is opt-in only under
  `prefers-reduced-motion: no-preference`, so the global reduced-motion reset
  stays authoritative.

## API errors

- All HTTP errors use `{ error: { code, message } }`.
- Throw `AppError` for expected failures at 400, 401, 403, 404, 409, 413, 415,
  or 502; the central error handler maps it. Oversized JSON bodies map to
  `413 PAYLOAD_TOO_LARGE`, oversized image uploads to `413 FILE_TOO_LARGE`, and
  storage failures to `502 STORAGE_UNAVAILABLE`.
- Zod validation and Prisma constraint errors are mapped centrally.
- Unexpected failures return a sanitized 500 and log only a generic marker,
  without driver, query, or secret details. Prisma error-level logging is
  disabled so query arguments cannot leak into logs.

## HTTP security

- Helmet is enabled for baseline security headers.
- State-changing requests carrying the `session` cookie must send an explicit
  trusted `Origin`. Missing, `null`, and untrusted origins return
  `403 UNTRUSTED_ORIGIN`. Unauthenticated mutations and GET requests are
  unaffected by the missing-Origin rule. Credentialed CORS remains restricted
  to `TRUSTED_ORIGINS`.
- Mutation bodies must use `application/json`; the only exception is
  `POST /api/media`, which accepts `multipart/form-data`. Other media types
  return `415`.
- Request logs contain only method, path, status, and duration. Never log
  bodies, passwords, cookies, authorization headers, session tokens, storage
  credentials, object keys or provider error details.
- Production must set `TRUSTED_ORIGINS` explicitly, and must set
  `STORAGE_ENDPOINT`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID` and
  `STORAGE_SECRET_ACCESS_KEY` explicitly rather than using local MinIO defaults.
  Use HTTPS for a remote storage endpoint.

## Test layout

- Feature-specific tests live in
  `apps/api/src/modules/<module>/__tests__/`.
- Cross-feature integration tests, shared fixtures, helpers, and test setup
  live under `apps/api/tests/`.
- `apps/api/tests/database.ts` is the shared test-database cleanup guard/helper.
- `apps/api/tests/storage-fixture.ts` is the in-memory `StorageAdapter` used by
  media route tests; the suite never writes to the MinIO bucket.
- Tests run serially (`fileParallelism: false`) and without caching
  (`cache: false`).
- `tsconfig.test.json` type-checks `src` and `tests`; `tsconfig.build.json`
  excludes tests from production builds. Coverage includes `src` only and
  excludes `src/**/__tests__/**` and `tests/**`.

## Shared contracts

- Browser-safe Zod schemas and inferred DTO types live in
  `packages/contracts` (`@app/contracts`) and are imported by both apps.
- Add contracts only for implemented behavior.
- Keep Prisma, Node-only APIs, and secrets out of this package.

## Argon2id configuration

- `ARGON2_MEMORY_KIB`, `ARGON2_TIME_COST`, and `ARGON2_PARALLELISM` are validated
  at startup.
- Production rejects values below the OWASP baseline of 19 MiB and 2 iterations.

## Object storage configuration

- `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET`,
  `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`,
  `STORAGE_FORCE_PATH_STYLE`, and `STORAGE_PUBLIC_PATH` are parsed and validated
  with the rest of the API environment.
- Local defaults match `docker-compose.yml` (`http://localhost:9000`,
  `event-media`, `minioadmin`). Production must provide endpoint, bucket and
  credentials explicitly; do not ship the local account.
- `docker-compose.yml` uses Chainguard's maintained MinIO build because the
  upstream `minio/minio` and `minio/mc` Docker repositories were withdrawn in
  2026. Keep the image pinned by digest and keep the bucket private; browsers
  read through `GET /api/media/:key`.
- The `pgdata` and `miniodata` named volumes are both part of a backup. Resetting
  only one leaves rows pointing at missing objects or objects no event can
  reach.
