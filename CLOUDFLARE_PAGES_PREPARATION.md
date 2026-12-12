# Cloudflare Pages Functions preparation

## Scope and safety

- Preparation branch: `cloudflare-pages-functions-prep`
- Source of truth remains `main`; this branch is isolated and is not a deployment.
- No Cloudflare Pages project, Pages Function, D1 database, secret, or deployment has been created by this preparation.
- Preserve the existing React/Vite interface and API contract while migrating the server runtime.
- Do not point production traffic or a custom domain at this work.

## Repository audit

The current application is a React 19 + Vite 8 single-page application. The backend is currently an Express 4 server in `server.ts`, with a 55-route API in `server/api.ts`. The API imports `better-sqlite3` through `server/db.ts`, uses synchronous prepared statements and synchronous transaction callbacks, and persists its SQLite database under `data/`.

That runtime is not compatible with Cloudflare Pages Functions as-is. Pages Functions execute on the Workers runtime; they do not provide a persistent local filesystem or native `better-sqlite3` module. The frontend can remain Vite/React, but the backend must be rewritten as Fetch-style Pages Function handlers and the SQL access layer must use the D1 binding.

## Prepared artifact

- `migrations/0001_initial_schema.sql` contains the initial schema extracted from the existing database initializer.
- It defines 20 tables: roles, system_settings, users, sessions, password_resets, accounts, transactions, recipients, transfers, billers, bill_payments, check_deposits, notifications, products, cart_items, applications, rewards, reward_events, statements, and audit_logs.
- The committed SQLite WAL sidecar is excluded from this branch and local SQLite files are now ignored. Its contents have not been imported into D1.

## Required implementation work before creating the Pages project

1. **Convert the API runtime.** Replace Express router/middleware with Pages Function handlers under `functions/api/`. Preserve the existing request paths, methods, JSON response shapes, status codes, auth checks, and user scoping across all 55 routes.
2. **Build a D1 repository layer.** Replace every `db.prepare`, `db.transaction`, and synchronous SQLite result assumption with D1 `prepare/bind/first/all/run/batch` operations. Rework multi-step financial mutations into D1 batches/transactions with explicit consistency checks; do not emulate synchronous transactions.
3. **Port authentication safely.** Workers Web Crypto does not expose Node's synchronous `crypto.scryptSync`. Choose and implement a Workers-compatible password KDF with a deliberate migration/rehash strategy; preserve hashed session tokens, expiry checks, and timing-safe administrator passcode comparison. Do not silently weaken password hashing.
4. **Move secrets to server-side bindings.** Configure `ADMIN_DEMO_PASSCODE` as a Pages secret, not a `VITE_*` variable. Add `GEMINI_API_KEY` only if code actually calls Gemini after a full-repository search. `APP_URL` should be a non-secret Preview configuration value only if the ported code requires it.
5. **Audit and isolate data.** Do not import the tracked WAL. Determine whether any database contents are user data or only generated sample data; seed a fresh, clearly identified Preview dataset instead. Rotate any credential that may have been committed.
6. **Check application semantics.** Existing routes and seeded content contain explicit simulated/demo wording and sample US banking details. Keep those semantics truthful; do not represent simulated transactions, deposits, balances, or transfers as real banking rails. Any user-facing wording changes must be separately scoped and reviewed.
7. **Validate before provisioning.** Run typecheck/build, exercise all 55 routes, verify customer/admin authorization boundaries, session expiry, D1 constraint behavior, and error handling. Only after this passes should the Pages project and D1 database be created.

## Deployment configuration target (not yet provisioned)

- Hosting: Cloudflare Pages, with the Vite build output directory `dist`.
- Build command: `npm run build` (confirm package manager/lockfile consistency first; repository currently includes `bun.lock`).
- Functions: `functions/api/**`, with a D1 binding named `DB`.
- D1 migration: `migrations/0001_initial_schema.sql`.
- Environments: configure Preview first; do not change Production settings during this stage.
- Secrets: set only through Cloudflare Pages environment secrets after the project exists. Never commit secret values or paste them into chat.

## Important implementation blockers

- Existing authentication uses Node `crypto.scryptSync` and `crypto.randomBytes`; this needs a Workers-compatible replacement.
- Existing API code uses synchronous SQLite statements and transactions in many handlers; this requires a deliberate async refactor, not a mechanical import replacement.
- The database sidecar file was tracked in the source repository. This branch removes it from the working tree and prevents new SQLite files from being committed, but a Git history cleanup and credential/data review may still be required if it contained sensitive information.
- The current sample data uses US-dollar amounts, US addresses, and simulated financial operations. Infrastructure migration does not convert this into a real bank or payment network.

## Completion gate

Do not create the Pages project until the API port, D1 adapter, authentication migration, data review, and automated checks are complete and pass on this preparation branch.
