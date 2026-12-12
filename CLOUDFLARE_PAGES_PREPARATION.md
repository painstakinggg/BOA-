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

## Work completed on the preparation branch

- Added `functions/_shared/d1.ts` with typed Pages environment bindings, parameterized D1 query helpers, JSON response helpers, and request-body parsing.
- Added `functions/_shared/crypto.ts` using Workers Web Crypto: PBKDF2-HMAC-SHA-256 password hashes (600,000 iterations), SHA-256 session-token hashing, cryptographically random tokens/reference suffixes, and constant-time comparison.
- Added `functions/api/health.ts`, preserving the existing `{ status: "ok", simulated: true }` response at `/api/health`.
- These are foundational building blocks only. The existing 55 Express routes have **not** yet been migrated, and no deployment is safe at this stage.

### Authentication migration constraint

The existing password format is Node scrypt (`salt:hexDigest`). The new Workers helper deliberately does not pretend those hashes are PBKDF2 and will not silently accept them. Existing scrypt accounts need an explicit password-reset/re-enrolment path before they can authenticate against the new runtime, or a separately reviewed compatible migration strategy. New/updated passwords can use the PBKDF2 format. Do not switch traffic until this transition is designed and tested.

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

- Existing authentication uses Node `crypto.scryptSync` and `crypto.randomBytes`; the new Web Crypto helper is in place, but the legacy scrypt account migration/reset path is still outstanding.
- Existing API code uses synchronous SQLite statements and transactions in many handlers; this requires a deliberate async refactor, not a mechanical import replacement.
- The database sidecar file was tracked in the source repository. This branch removes it from the working tree and prevents new SQLite files from being committed, but a Git history cleanup and credential/data review may still be required if it contained sensitive information.
- The current sample data uses US-dollar amounts, US addresses, and simulated financial operations. Infrastructure migration does not convert this into a real bank or payment network.

## Completion gate

Do not create the Pages project until the API port, D1 adapter, authentication migration, data review, and automated checks are complete and pass on this preparation branch.


## Latest migration progress

The preparation branch now also contains:

- `functions/_shared/auth.ts`: asynchronous D1-backed session creation, session validation/expiry cleanup, role checks, audit logging, and user serialization.
- `functions/api/auth/[action].ts`: Pages Function handlers for customer demo sign-in, customer password login, administrator status/login, logout, and current-user lookup.

The auth migration is intentionally incomplete. Registration, password-reset, initial administrator claim, and the remaining customer/account/transaction/admin APIs are not migrated yet. Password hashes created by the original Express server use scrypt and cannot be verified by the new Workers PBKDF2 helper; existing accounts therefore need an explicit secure migration/reset path before this branch can be considered deployable. Do not provision or deploy until the full route set, schema compatibility, tests, and legacy-account strategy are complete.


## Additional Pages Function endpoints added

The preparation branch now includes these further D1-backed endpoints:

- Authentication: `POST /api/auth/request-reset`, `POST /api/auth/reset-password`, and `POST /api/auth/admin-claim`.
- Accounts: `GET /api/accounts` and `GET /api/accounts/:id`.
- Transactions: `GET /api/transactions`, including account, date, and text filters.
- Dashboard: `GET /api/dashboard`, preserving the existing totals, spending categories, activity series, recent transactions, and notifications response structure.
- Recipients: `GET /api/recipients`, `POST /api/recipients`, and `DELETE /api/recipients/:id`.

The password-reset update uses a conditional D1 batch so a reset code can only be consumed once. Recipient and account queries are scoped to the authenticated customer.

## Verification status

These files have been committed, but a connected BOA workspace/build runner has not yet been established. Therefore TypeScript compilation, Pages route resolution, D1 migration execution, and automated route/security tests are still pending. No deployment or Cloudflare resource provisioning is authorized until those checks and the remaining API migration are complete.


## Latest route migration update

The following additional Pages Function routes have now been added on `cloudflare-pages-functions-prep`:

- Billers: `GET/POST /api/billers`, `PUT/DELETE /api/billers/:id`.
- Bill payments: `GET/POST /api/bill-payments` and `POST /api/bill-payments/:id/cancel`.
- Notifications: `GET /api/notifications`, `POST /api/notifications/:id/read`, `POST /api/notifications/read-all`, and `DELETE /api/notifications/:id`.

The biller and notification queries are scoped to the authenticated customer. Bill payment operations preserve the original simulated-payment behavior and validate ownership of the biller and funding account. These multi-step payment writes still require transaction/concurrency review and automated tests before deployment.

The current migrated surface includes health, authentication handlers, account listing/detail, transaction history, dashboard, recipients, billers, bill payments, and notifications. The full original API route set is not yet migrated; account opening, transfers, check deposits, products/cart/applications, rewards, statements, profile/settings, and administrator console routes remain outstanding, along with final route inventory reconciliation.

No build, typecheck, D1 migration execution, or automated tests have been run. No Cloudflare project/database/secrets have been provisioned and no deployment has been made. `main` remains untouched.


## Product and cart migration update

The preparation branch now also contains:

- Public product catalog: `GET /api/products`.
- Customer cart: `GET/POST /api/cart`, `PUT/DELETE /api/cart/:id`.
- Cart checkout: `POST /api/cart/checkout`, creating simulated product applications, clearing the customer's cart, and adding a notification.
- Individual product application: `POST /api/products/:id/apply`.

Cart reads and mutations are scoped to the authenticated customer. Product catalog reads remain public, matching the original Express route. Checkout groups application inserts and cart/notification writes into a D1 batch; audit logging is performed after the batch. These routes still require typechecking and integration tests, including D1 batch behavior and error handling.

Remaining route groups include transfers, check deposits, rewards/redemption, statements, profile/settings, account opening, registration, and administrator console operations. The password-hash compatibility issue and full D1 schema/runtime verification remain deployment blockers.


## Customer API migration update

The following additional endpoints have been added to the preparation branch:

- Transfers: `GET/POST /api/transfers`, including internal simulated transfers and simulated Zelle® transfers.
- Check deposits: `GET/POST /api/check-deposits`, including image data validation and simulated posting.
- Rewards: `GET /api/rewards` and `POST /api/rewards/redeem`.
- Statements: `GET /api/statements`.
- Profile: `PUT /api/profile` and `PUT /api/profile/settings`.
- Account opening: `POST /api/accounts/open`.

The new transfer and deposit handlers use D1 batches and guarded balance updates. These financial mutations remain unverified and require D1 integration tests, especially confirmation of batch statement ordering/metadata and conditional-write behavior. Check image payload size and storage impact also require review. Account opening writes the account, application, and notification through D1, then records an opening transaction when an initial deposit is present.

No build, typecheck, migration execution, or automated route tests have been run. Do not treat the endpoints as production-ready. Registration and administrator console routes remain outstanding, as do the known legacy password-hash, schema compatibility, data review, and runtime validation blockers.


## Administrator API migration update

Administrator-only Pages Functions are now present for:

- `GET /api/admin/overview`
- `GET /api/admin/customers` (including search)
- `GET /api/admin/customers/:id`
- `POST /api/admin/accounts`
- `PUT /api/admin/accounts/:id/nickname`
- `POST /api/admin/accounts/:id/adjust-balance`
- `GET /api/admin/activity`
- `POST /api/admin/notifications`
- `GET /api/admin/audit-logs`

Each handler enforces the admin role through the shared session guard. Administrator balance adjustments write the account update, transaction and customer notification through a D1 batch, then record an audit entry. These financial/admin mutations still require integration tests and concurrency review.

Registration (`POST /api/auth/register`) is still not migrated. The existing Express registration also seeds a complete demonstration portfolio; the Pages migration must preserve that behavior rather than silently creating a bare user. The full route inventory and build/test verification remain outstanding.

## Customer registration migration update

`POST /api/auth/register` is now implemented through the Pages auth action handler. It preserves the original validation, generated username pattern, demo profile fields, 201 response shape, session creation, and registration audit event. The new `functions/_shared/seed-customer.ts` recreates the original simulated customer portfolio: three accounts, the seeded transaction history, recipients, billers and bill payments, notifications, first three catalog cart items, rewards and reward events, and statements.

Portfolio seeding is performed through D1 operations. If seeding fails, registration attempts to remove the new user so the schema's cascading relationships can clean up its partial portfolio. This failure path and the D1 `INSERT ... RETURNING` behavior have not yet been exercised against a real D1 database.

## Current route inventory status

The prep branch now has Pages Function files for the original customer and administrator route groups, including product/cart/application handlers and customer registration. This is a source-tree inventory only—not evidence that every route has been typechecked or run. The original 55-route contract still needs a line-by-line comparison against the new handlers, followed by a working build/test environment and D1 integration tests.

## Remaining release blockers

- Build, TypeScript checks, Pages Functions route resolution, and automated API/security tests have not been run.
- The initial schema still needs a D1 compatibility review and a real migration dry run.
- Existing Node scrypt password hashes remain incompatible with the new PBKDF2 verifier; define and test the secure existing-account migration/reset process.
- D1 batch consistency, transaction behavior, conditional balance writes, and registration cleanup need integration testing.
- Review SQLite data and Git history before any database import; do not import the tracked WAL.
- `better-sqlite3` must remain isolated from the Cloudflare runtime build.
- No Cloudflare Pages project, D1 database, secrets, or deployment have been provisioned. `main` remains untouched.

## Fresh D1 reference-data migration

A second migration, `migrations/0002_seed_reference_data.sql`, now seeds the customer/admin roles, six catalog products, the standard demo customer and administrator profiles, and the demo customer's complete sample portfolio (accounts, transactions, recipients, billers, bill payments, notifications, cart, rewards, reward events, and statements). This addresses the fact that the original SQLite startup routine seeded reference and demo data outside the table-creation schema.

The new seed migration has not yet been applied to D1 or validated by SQLite/D1 execution. The original secondary sample customer (`alex.rivera@meridiancrest.demo`) is not included in this first D1 seed migration and should be assessed during the remaining seed-data parity review.

Customer registration and the seed-data migration are committed on `cloudflare-pages-functions-prep`. This is implementation progress only; all previously listed build, typecheck, D1 compatibility, integration, security, and legacy-password blockers remain.
## Seed parity and route inventory follow-up

The D1 seed migration now also preserves the original second sample customer (`alex.rivera@meridiancrest.demo`), including the Checking and Savings accounts, Preferred Rewards Gold balance, and the two sample transactions created by the original SQLite startup routine. The registration username suffix was aligned with the original three-digit format.

A directory-level inventory of `functions/api` confirms that the Pages Functions tree contains handlers for each original API group: health, auth, accounts, transactions, dashboard, recipients, transfers, billers, bill payments, check deposits, notifications, products, cart, product applications, rewards, statements, profile/settings, and administrator operations. This confirms route-group presence only; request/response parity and route resolution still require automated checks.

The repository currently has no package lockfile or Wrangler configuration. A reproducible dependency install and local Pages Functions/D1 test harness therefore need to be established before claiming a successful build or runtime verification. No CI workflow was added that would give a misleading green check without those prerequisites.
## Legacy password compatibility decision

The original Node server stores passwords as Node `scrypt` hashes (`salt:hexDigest`). The Cloudflare Pages implementation currently writes and verifies PBKDF2-HMAC-SHA256 hashes using Web Crypto. Rather than weaken the new verifier or pretend legacy hashes are compatible, customer login now detects the old scrypt format and directs the user to the existing simulated password-reset flow. A successful reset replaces that user's stored hash with PBKDF2.

For an administrator whose old `system_settings.admin_password_hash` is already populated with a scrypt hash, configure the new `ADMIN_DEMO_PASSCODE` as a Cloudflare Pages secret before enabling administrator login. The new admin login path checks this secret first, avoiding an unsafe public re-claim path. Do not put it in a `VITE_` variable or commit it to the repository.

This is a compatibility path, not an automatic hash migration. Validate it with imported legacy customer/admin records before production-like use. Reset codes are currently returned in `demoInboxCode` because this application is explicitly a simulated banking demonstration.
## Automated validation added

`scripts/verify-migrations.mjs` now applies both migration files to an in-memory SQLite database and checks the expected row counts for roles, products, demo users, accounts, transactions, recipients, billers, payments, notifications, cart items, rewards, reward events, and statements. It also checks foreign-key integrity and the expected passwordless initial demo/admin profiles.

`npm run verify:migrations` exposes this check. `.github/workflows/boa-prep-checks.yml` runs dependency installation, the migration smoke test, TypeScript checks (`npm run lint`), and the Vite production build on pushes and pull requests targeting `cloudflare-pages-functions-prep`.

The workflow has been triggered on the prep branch. At the time of this documentation update, dependency installation is still in progress; no migration, TypeScript, or build result is claimed yet. The migration smoke test uses SQLite via the existing `better-sqlite3` development dependency and is not a substitute for applying migrations to Cloudflare D1.
## TypeScript CI findings and corrections

The first completed CI validation run passed dependency installation and `npm run verify:migrations`, then failed `tsc --noEmit`. The errors identified six incorrect relative imports to `functions/_shared` and two Web Crypto `BufferSource` typing mismatches. The route imports were corrected in the admin customer, admin notifications, dashboard, statements, and transactions handlers. The PBKDF2 helper now copies salt bytes into a concrete `ArrayBuffer` before passing them to Web Crypto; hashing parameters and iteration counts were not weakened.

A fresh GitHub Actions run was triggered for commit `9cf8d9307f9d155714cd555d2d8454859d52f831`. Its final result has not yet been confirmed. The earlier migration smoke test remains green; frontend build and D1 integration validation are still outstanding.
## Local Cloudflare D1 validation

Added `wrangler.jsonc` for Cloudflare Pages with `dist` as the build output, the existing `DB` binding, and `migrations/` as the D1 migration directory. Its `database_id` is an all-zero local placeholder only; it is not a real Cloudflare database ID and must be replaced with the actual ID before any remote D1 operation or deployment.

Added Wrangler 4.162.x as a development dependency and `npm run verify:d1`, which applies the complete migration set to Wrangler's local D1 emulator. CI now runs this after the SQLite migration smoke test. The workflow run for commit `c51c3540f8a3db641dfdcc3b720d981c3d8089c8` completed successfully: dependency installation, SQLite migration smoke test, local D1 migration application, TypeScript checks, and Vite production build all passed.

This validates that both migration files apply under Wrangler's local D1 environment. It does not create a remote D1 database, test live Pages bindings/secrets, or prove every API handler's transactional behavior. The next verification stage remains endpoint-level D1 tests, especially money movement, registration rollback, and admin balance changes.
## Endpoint integration testing and financial consistency fixes

Added `scripts/verify-endpoints.mjs` and `npm run verify:endpoints`. CI now starts the built site with `wrangler pages dev` against the same local D1 database created by the migration step, then exercises the real Pages Functions HTTP routes.

The endpoint checks cover health, unauthenticated access rejection, demo-customer session creation, customer/admin role separation, cross-customer account isolation, invalid same-account transfer rejection, a successful internal transfer, eight concurrent transfers with exact source debits and destination credits, immediate bill payment, insufficient-funds payment rejection without a stray payment row, scheduled bill payment and cancellation, account opening with an initial deposit, and cart checkout.

The first endpoint run caught an error in the test fixture: it selected the first two accounts by ID, but the second account was a credit card rather than a savings account. The test now selects accounts by their declared account types; no production account data or behavior was changed to accommodate the test.

Two money-movement race conditions were corrected before the successful run. Transfers now update balances arithmetically inside a D1 batch, and dependent transaction/transfer/notification records are conditional on the preceding balance update. Immediate bill payments now debit the account and insert the payment, transaction, and notification within one D1 batch; failed balance updates leave no payment record. Administrator balance adjustments were also changed to atomic arithmetic updates, with a conditional debit guard for deposit accounts.

CI run `49020674524` completed successfully on the preparation branch. All steps passed: dependency installation, SQLite migration smoke test, local D1 migrations, TypeScript, Vite build, and the endpoint integration suite. The endpoint tests use a local D1 emulator and seeded synthetic accounts; they do not connect to a real bank or execute real financial transfers.

Remaining verification: administrator balance-adjustment behavior has been hardened in code but is not yet covered by an authenticated administrator integration test. Registration rollback, password reset, Zelle recipient transfer, check-deposit behavior, and additional concurrency/failure-injection cases also remain to be tested. No remote Cloudflare resources or deployments have been created.
## Security and deployment-readiness review

The security review identified a critical first-run administrator takeover risk: the original unauthenticated `POST /api/auth/admin-claim` endpoint allowed the first visitor to choose the administrator password on a fresh database. The endpoint is now disabled for public claiming. Administrator authentication requires `ADMIN_DEMO_PASSCODE` provisioned out-of-band as a Cloudflare Pages server-side secret; the sign-in UI no longer offers first-run public setup. The local endpoint test harness supplies a temporary, non-production `.dev.vars` value and removes the file when tests finish. `.dev.vars` is ignored by Git.

Password reset now revokes all existing sessions for that customer in the same D1 batch as the password update and one-time reset-code consumption. Malformed JSON now returns HTTP 400 across handlers using the shared JSON reader. The Pages middleware also converts unexpected unhandled function exceptions into a generic HTTP 500 response rather than exposing internal exception details.

Added `functions/_middleware.ts` to apply common response hardening headers, force all `/api/*` responses to be non-cacheable, and preserve same-origin camera access for the simulated check-deposit flow. The endpoint suite checks the cache, content-sniffing, frame, and referrer headers. The auth UI and `.env.example` now reflect that administrator credentials are configured privately, not through public first-run setup.

The expanded local endpoint suite also verifies that public administrator claiming remains disabled when the secret is present, administrator login uses the server-side secret, and a password reset revokes the user's earlier session token. GitHub Actions run `49022664446` passed after these security changes: dependency installation, SQLite migration checks, local D1 migrations, TypeScript, production build, and the Pages Functions endpoint integration suite.


A route-by-route source sweep covered all 35 API function files. All customer and administrator data/mutation route groups contain the shared session guard; the intentionally public groups are health, product catalog, and the explicit authentication actions. Admin routes additionally enforce the administrator role, and customer routes enforce the customer role. This source sweep complements, but does not replace, the endpoint authorization tests.

### Remaining security/release blockers

- The customer demo sign-in intentionally creates a session for the shared seeded demonstration customer. This is acceptable only for a clearly labelled, non-production simulation; it is not an identity-verification mechanism.
- Password-reset codes are returned as `demoInboxCode` to support the simulated inbox UI. This is not a production password-reset delivery design and must be replaced before any real customer use.
- Authentication and registration endpoints do not yet have an application-level rate limiter or abuse controls. Configure Cloudflare rate limiting/Turnstile or an equivalent control before exposing the Preview publicly.
- The original SQLite database/WAL are absent from the current prep-branch tree, but the previously tracked WAL may remain in Git history. A history and data-sensitivity review is still required before sharing the repository more broadly or importing any data. Do not import the old SQLite database or WAL into D1.
- Confirm every API response is covered by the new middleware and perform a full browser-level security/CSP review. A Content Security Policy has intentionally not been added yet because the frontend asset and inline-script requirements have not been audited.
- Confirm Pages Preview variables/secrets, D1 bindings, allowed deployment branch, and rollback plan before creating the remote Preview environment.

No remote Cloudflare resources, secrets, database, or deployments have been created. The all-zero D1 ID remains a local-only placeholder, and `main` remains untouched.
