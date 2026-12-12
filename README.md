# Event Ticket Booking

Full-stack event ticket booking system, built test-first.

## Stack

- **Monorepo:** pnpm workspaces + Turborepo
- **API:** Node, TypeScript, Express, Prisma, PostgreSQL
- **Web:** React, TypeScript, Vite, Tailwind CSS
- **Testing:** Vitest, Supertest, React Testing Library

## Layout

```
apps/api   Express API (@app/api)
apps/web   React frontend (@app/web)
prompts/   Raw AI chat exports
```

## Prerequisites

- Node.js `26.2.0` (see `.nvmrc`)
- pnpm `11.29.1` (pinned in `package.json`)
- Docker (for PostgreSQL)

## Getting started

```bash
pnpm install

# Start PostgreSQL (host port 5433)
docker compose up -d

# Create the dev and test databases (first start only)
# docker/init-test-db.sql creates tickets_test automatically.
```

The API reads `DATABASE_URL` from `apps/api/.env` (dev) and
`apps/api/.env.test` (tests). Copy the examples if you need to recreate them:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/api/.env.test.example apps/api/.env.test
```

## Commands

Run from the repo root:

```bash
pnpm dev             # all apps in watch mode
pnpm build           # build all apps
pnpm test            # run all test suites
pnpm test:coverage   # run all test suites with coverage
pnpm lint            # lint all apps
pnpm typecheck       # type-check all apps
```

## Development servers

```bash
pnpm --filter @app/api dev   # API on http://localhost:3000
pnpm --filter @app/web dev   # Web on http://localhost:5173
```

The Vite dev server proxies `/api` to the API on port `3000`.
