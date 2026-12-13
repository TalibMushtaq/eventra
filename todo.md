# Event Ticket Booking — TODO

## Backend

### 01. Project Setup

- [x] Initialize Turborepo and pnpm workspace
- [x] Configure Express, TypeScript and Prisma
- [x] Set up PostgreSQL and database migrations
- [x] Configure development and test environments
- [x] Set up Vitest and Supertest
- [x] Organize tests using a hybrid feature-based structure
- [x] Add reusable test fixtures as needed

### 02. API Foundation

- [x] Establish modular backend architecture
- [x] Create shared Zod contracts
- [x] Implement request validation
- [x] Implement centralized error handling
- [x] Configure security middleware and CORS
- [x] Implement safe request logging
- [x] Verify API foundation

### 03. Authentication and Authorization

- [x] User registration
- [x] User login
- [x] Argon2id password hashing
- [x] Login rate limiting
- [x] Database-backed opaque sessions
- [x] Secure HttpOnly cookies
- [x] Authentication middleware
- [x] Role-based authorization
- [x] Session restoration
- [x] Logout and session revocation
- [x] CSRF protection through Origin validation
- [x] Admin seeding
- [x] Expired-session cleanup
- [x] Authentication and security audit

### 04. Event Creation and Listing — complete
> Verified 2026-12-13: admin creation, strict validation, server-derived availability, canonical unique codes including archived rows, concurrent duplicate handling, and authenticated upcoming listing. 140 API tests pass uncached; typecheck and build pass.

- [x] Event database model and constraints
- [x] Create events (admin)
- [x] Handle duplicate event codes and concurrent creation
- [x] List upcoming events

### 05. Event Management — complete
> Verified 2026-12-13: updates, seat additions, and archival share one locked-event helper; inventory is untouched by edits, incremented in step by add-seats, and preserved by soft delete. 196 API tests pass uncached; `src` statement coverage 85.8% (events module 97.24%); typecheck and build pass.

- [x] Update events (admin)
- [x] Add available seats (admin)
- [x] Archive events (admin)
- [x] Enforce inventory and booking constraints
- [x] Verify authorization and concurrent operations

### 06. Event Search — complete
> Verified 2026-12-13: name, venue, category, inclusive `from`, exclusive `to`, and inclusive price bounds combine with AND through one repository query; boundary, invalid-range, offset, blank, exclusion, and ordering cases are covered. 234 API tests pass uncached; `src` statement coverage 86.01%; typecheck and build pass.

- [x] Search by event name, venue and category
- [x] Filter by date and price range
- [x] Support combined filters and stable ordering
- [x] Verify search behavior and boundary cases

### 07. Booking Engine — complete
> Verified 2026-12-13: booking uses the assessment's `{ tickets }` payload while storing `ticketCount`, runs one READ COMMITTED transaction under the event row lock with a post-lock database clock, and passes four concurrency races on independent connections. 259 API tests pass uncached; typecheck and build pass.

- [x] Booking database model and constraints
- [x] Implement ticket booking
- [x] Validate ticket quantity and availability
- [x] Implement transactional inventory updates
- [x] Preserve booking price snapshots
- [x] Prevent concurrent overbooking
- [x] Verify transaction rollback and inventory consistency

### 08. Booking History and Cancellation — complete
> Verified 2026-12-13: history is owner-scoped with stored snapshots and current event metadata; cancellation locks event then booking in one READ COMMITTED transaction, restores seats exactly once, and passes simultaneous, late-window, and rollback tests. 282 API tests pass uncached; typecheck and build pass.

- [x] Retrieve personal booking history
- [x] Implement booking cancellation
- [x] Enforce ownership and cancellation eligibility
- [x] Restore available seats transactionally
- [x] Verify concurrent cancellation and rollback behavior

### 09. Backend Verification — complete
> Verified 2026-12-13: all required endpoints plus `me`/`logout` pass integration tests and an HTTP smoke test on a freshly migrated database; auth, ownership, admin policies, concurrency, rollback and inventory invariants are covered. 286 API tests pass uncached; coverage 87.5% statements; lint, typecheck and build pass.

- [x] Verify all required API endpoints
- [x] Verify authentication and authorization
- [x] Run integration and concurrency tests
- [x] Generate test coverage report
- [x] Verify type checking and production build
- [x] Complete API documentation

### 09a. Event Metadata and Detail Lookup — extension beyond the assessment
> Verified 2026-12-13: additive migrations preserve existing events; metadata validates, preserves and clears explicitly; detail lookup excludes only archived events. 325 API tests pass uncached; typecheck, web lint and build pass.

- [x] Event metadata columns and migrations with length, cardinality, bound and pairing checks
- [x] Metadata in shared create, update and response contracts, including the URL rule and paired coordinates
- [x] Metadata preservation and clearing covered by tests
- [x] `GET /api/events/:id` for non-archived events, past events included
- [x] Verify with uncached tests, typecheck and build
- [ ] Event detail map screen reading the coordinates — deferred optional enhancement, not required for submission

## Frontend

### 10. Frontend Foundation
> Foundation verified 2026-12-13: Eventra tokens, UI primitives, typed API client, router, root layout, responsive navigation and placeholder pages. 23 web tests pass; lint, typecheck and production build pass. Feature folders arrive with the feature screens.

- [x] Initialize React, Vite and Tailwind CSS
- [ ] Establish feature-based directory structure
- [x] Configure routing and shared API client
- [x] Integrate shared validation contracts
- [x] Create reusable UI components
- [x] Implement loading, empty and error states

### 11. Authentication — complete
> Verified 2026-12-13: registration, login, session restore, logout, protected routes and admin-only navigation. 33 web tests pass; Playwright verified the real flows against the API, including reload persistence, the admin role and mobile navigation. Lint, typecheck and build pass.

- [x] Registration page
- [x] Login page
- [x] Protected routes
- [x] Session restoration and logout
- [x] Role-based navigation

### 12. Event Discovery — complete
> Verified 2026-12-13: public editorial homepage with real covers, ticket stubs and category collage; authenticated bento and spotlight catalogue; `/events` with name, venue, category, inclusive date range and price bounds, URL-persisted and combined. 59 web tests pass; Playwright verified every filter, reload/Back persistence, sold-out, empty, error/Retry, anonymous isolation, keyboard order, reduced motion and 1440/768/390 layouts against the live API. Lint, typecheck and build pass.

- [x] Upcoming events dashboard
- [x] Event details and ticket availability (card level; detail page in Phase 13)
- [x] Search and filtering
- [x] URL-synchronized filters
- [x] Responsive layout

### 13. Ticket Booking — complete
> Verified 2026-12-13: event details resolve through `GET /api/events/:id`, with cover, description, supplied gallery and accessible viewer, event information, and a sticky booking panel. Quantity is limited to displayed availability but the server remains authoritative; totals use BigInt and the confirmed receipt shows the server reference, quantity and exact amount. 89 web tests pass; Playwright verified the full flow against the real API, including duplicate-submit blocking, a live 409 seat conflict with refresh, sold-out, past and missing events, expired-session recovery, keyboard order, gallery focus return and 1440/390 layouts. Lint, typecheck and build pass.

- [x] Ticket quantity selection
- [x] Booking confirmation
- [x] Availability validation
- [x] Booking success and error handling

### 14. My Bookings — complete
> Verified 2026-12-13: `/bookings` lists the session user's whole history with All/Upcoming/Past/Cancelled views, stored unit prices and totals, booking references, booked dates and text status. Cancellation is limited to confirmed, unstarted bookings, runs through a modal confirmation, prevents duplicate submission, refreshes history and availability, and handles stale eligibility, repeated cancellation, 401 and network failures. 122 web tests pass; Playwright verified ownership isolation, every filter, a real cancellation with restored inventory, stale 409 protection, expired-session recovery, dialog focus and 1440/390 layouts against the live API. Lint, typecheck and build pass.

- [x] Booking history
- [x] Booking status and pricing
- [x] Cancellation confirmation
- [x] Refresh booking and event availability

### 15. Admin Dashboard — complete
> Verified 2026-12-13: `/admin` is admin-only and manages the upcoming catalogue with metrics, search/category filters, create/edit forms for every contract field, capacity on create only, metadata clear/preserve semantics, cover and gallery previews, a dedicated add-seats dialog and an archive confirmation. 223 web tests pass; Playwright verified creation in discovery, metadata edits and clears, duplicate codes, add seats, sold-out/reschedule/archive conflicts, capacity overflow, admin rejection, focus and 1440/390 layouts against the live API. Lint, typecheck and build pass.

- [x] Event management dashboard
- [x] Create and edit events
- [x] Add seats
- [x] Archive events
- [x] Admin access restrictions

### 16.1 Event Media Uploads — complete (extension)
> Verified 2026-12-13: MinIO runs in Docker Compose with a persistent `miniodata` volume and an idempotent bucket initializer; a configurable S3-compatible adapter keeps credentials server-side; `POST /api/media` is admin-only with trusted-Origin enforcement and server-side MIME, magic-byte and 5 MB checks for JPEG/PNG/WebP; `GET /api/media/:key` serves immutable public objects; PostgreSQL keeps only `/api/media/...` references in the existing metadata columns. The admin cover/gallery controls upload with progress, previews, removal, duplicate filenames and the eight-image limit while the URL inputs keep working. API tests cover every accepted type, SVG, signature mismatch, oversize, missing file, auth/origin denial, duplicate names, storage failure, reads and cleanup safety. Playwright verified real uploads against the API, PostgreSQL and MinIO, including a storage outage and container restart; existing `/images/...` seed images still load. Lint, typecheck, builds and the full suites pass.
>
> Beyond the assessment: this adds two endpoints and object storage without changing booking, inventory or authentication semantics.

- [x] MinIO service, persistent volume, health check and automatic bucket initialization
- [x] Configurable S3-compatible `StorageAdapter` with server-only credentials
- [x] Admin-only upload endpoint with authentication, authorization and Origin protection
- [x] JPEG/PNG/WebP signature, MIME and size validation; SVG and mismatches rejected
- [x] Unique object keys and application-relative stored URLs
- [x] Cover and gallery upload controls with progress, previews, removal and errors
- [x] Existing URL-based image inputs and seed images remain supported
- [x] Documented orphan cleanup, backup and reset strategy
- [x] Verified uploads, failures, limits, persistence and clean-up of temporary objects

### 16. Frontend Verification — complete
> Verified 2026-12-13: web suite 24 files / 232 tests; Playwright MCP against the real API, PostgreSQL and MinIO covered anonymous isolation, registration/login, discovery filters and invalid ranges, detail/gallery focus, booking/history/cancellation, admin create/edit/add-seats/archive, uploads and failure states, 1440/390 layouts, keyboard basics and console/network errors. Lint, typecheck and production build pass. Screenshots are tracked under `docs/screenshots/`.

- [x] Component and integration tests
- [x] Accessibility and responsive design checks
- [x] Verify complete user and admin workflows
- [x] Run lint, typecheck and production build

## Release and Submission

### 17. Final Verification — complete
> Verified 2026-12-13 at `cf3dc13`: API 36 files / 357 tests, web 24 files / 232 tests, lint (0 warnings/errors), forced typecheck (4/4) and forced production build (3/3) pass. `pnpm setup` was exercised through prerequisite checks, dependency install, fresh env-file creation, contracts build, PostgreSQL/MinIO readiness, Prisma generation, migrations, admin and event seeds, and both apps; a fresh `apps/api/.env` created from its example seeded the admin successfully. A second event-seed run left all four `startsAt` values identical, confirming the seed is non-destructive. Local verification used port `3100` because an unrelated service owns port `3000` on this machine. Test report: `docs/test-report.md`.

- [x] Run complete test suites
- [x] Generate final coverage and test reports
- [x] Verify setup from a clean checkout
- [x] Review security and environment configuration

### 18. Assessment Deliverables

- [x] Initial project README
- [x] My AI Usage section
- [x] Complete setup and usage documentation
- [x] Add application screenshots
- [x] Preserve AI conversation transcripts
- [x] Verify TDD commit history
- [x] Verify AI co-author trailers
- [x] Submit final repository

### Deferred optional enhancements

Not implemented and not required by the assessment; explicitly out of scope for this submission.

- [ ] Interactive maps, geocoding or directions for event coordinates
- [ ] Admin catalogue extensions: historical/archived inventory, revenue analytics and bulk operations
- [ ] JavaScript bundle optimization and route-level code splitting

## Development Workflow

- Follow Test-Driven Development (Red-Green-Refactor).
- Maintain clear separation of routes, controllers, services and repositories.
- Keep shared validation contracts consistent across backend and frontend.
- Include AI co-author trailers in AI-assisted commits.
- Preserve AI conversation history in `prompts/`.
- Mark tasks complete only after verification.
- Complete backend implementation before starting frontend features.
