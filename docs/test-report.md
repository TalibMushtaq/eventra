# Test report

Final verified code revision: `cf3dc13` (`fix(seed): keep sample events stable across setup runs`). Later documentation-only commits add transcripts 05–09 and final submission notes.

Date: 2026-12-13

## Environment

- Node.js `26.2.0`
- pnpm `11.29.1`
- PostgreSQL 16 (Docker Compose, `tickets_dev` / `tickets_test`)
- MinIO (Chainguard-pinned build, `event-media` bucket)
- Vitest 5.1.2, Supertest, React Testing Library

## Automated results

All commands were run from the repository root.

| Check | Command | Result |
| --- | --- | --- |
| API suite | `pnpm --filter @app/api test` | **36 files / 357 tests passed** (uncached, serial) |
| Web suite | `pnpm --filter @app/web test` | **24 files / 232 tests passed** |
| Lint | `pnpm lint` | **0 warnings, 0 errors** (80 files, 116 rules) |
| Typecheck | `pnpm typecheck` | **4/4 tasks passed** |
| Production build | `pnpm build --force` | **3/3 tasks passed**; 171 modules transformed |

Warnings, not failures:

- The web bundle is 522.60 kB minified (151.38 kB gzip), above Vite's 500 kB
  advisory. Bundle optimisation is deliberately out of scope.
- Vitest prints a jsdom worker-performance hint. It does not affect results.

## Database and race coverage

The API suite runs against `tickets_test` with `fileParallelism: false` and
caching disabled. It includes real PostgreSQL transaction, row-lock, database
clock, booking/cancellation race, rollback and inventory-invariant tests. The
browser workstream used `tickets_dev`; the two suites did not share a database.

## Browser verification

Playwright was run against the real API, PostgreSQL and MinIO at 1440×900 and
390×844. Evidence is also recorded in `CHANGELOG.md`.

- Customer: anonymous editorial home with no catalogue fetch, registration,
  login, discovery filters and invalid ranges, detail/gallery focus handling,
  booking with server receipt and seats 20→17, history, cancellation with seats
  restored to 20, archived detail returning 404.
- Admin: create with canonical code, duplicate-code 409, metadata edit with the
  stored start instant and no inventory fields, add seats 20→25, archive blocked
  by a confirmed booking (409) and succeeding after cancellation (204).
- Uploads: PNG cover 201 and WebP gallery 201s, duplicate filenames producing
  distinct keys, eight-image cap, SVG 415, 9.5 MB 413, MinIO stop/start 502 then
  201 recovery, and existing `/images/...` seed images rendering.
- Responsive/keyboard: no horizontal overflow at either viewport; mobile admin
  table switches to cards; booking rail is sticky at desktop; first Tab reaches
  the skip link with a visible focus ring.
- Console/network: only expected 401 session probes and deliberate 404/409/413/
  415/502 responses; no unexpected React exceptions or 5xx responses.
- Screenshots: `docs/screenshots/`.

## Repository checks

- `git status` clean at the verified revision.
- No `.env`, token, cookie, private key, `node_modules`, `dist` or coverage
  directory is tracked.
- The production build and tests do not require paid services or accounts.
- MinIO starts from `docker compose up -d` and creates its bucket automatically.
