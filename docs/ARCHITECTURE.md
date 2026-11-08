# Architecture

```
                 ┌────────────────────────┐        ┌──────────────────────────┐
 Organizers ───▶ │ apps/web (Next.js)     │        │ apps/mobile (Expo / RN)  │ ◀── Participants
                 │ dashboard, /api proxy  │        │ OTP sign-in, geofencing, │
                 │ httpOnly cookie auth   │        │ bearer tokens            │
                 └───────────┬────────────┘        └────────────┬─────────────┘
                             │  same REST API (/api/v1), same shared types (packages/shared)
                             ▼                                   ▼
                 ┌──────────────────────────────────────────────────────────────┐
                 │ apps/api (Fastify)                                           │
                 │ auth · authorization · check-in rules · clan assignment      │
                 │ SSE live feed (Postgres LISTEN/NOTIFY) · Sheets worker       │
                 └───────────┬──────────────────────────────────┬───────────────┘
                             ▼                                  ▼
                 ┌────────────────────────┐        ┌──────────────────────────┐
                 │ PostgreSQL             │        │ Google Sheets API        │
                 │ source of truth        │        │ form responses (read)    │
                 └────────────────────────┘        │ export worksheet (write) │
                                                   └──────────────────────────┘
```

## Existing code reuse

The repository contained only a README when this work started, so there was nothing to reuse.
Everything here is new. Shared logic lives in `packages/shared` so the two clients cannot drift.

## Packages

| Path | Purpose |
| --- | --- |
| `packages/shared` | Zod request schemas, DTO types, enums, geo maths, typed fetch client. Used by API, web and mobile. |
| `apps/api` | The only backend. Owns the database, all business rules, Google credentials and the background worker. |
| `apps/web` | Organizer dashboard. Talks to the API through a same-origin proxy (`/api/v1/*` rewrite). |
| `apps/mobile` | Participant app. Location permissions, geofencing, background tasks, check-in status and clan. |

## Data model (PostgreSQL, Drizzle migrations in `apps/api/drizzle`)

| Table | Notes |
| --- | --- |
| `users` | Organizers/admins (password) and participants (email code). Emails stored lower-case. |
| `events` | Venue coordinates, `checkin_radius_m`, `max_accuracy_m`, `wake_radius_m`, window, status, clan strategy. |
| `event_organizers` | Which organizers can manage which event. |
| `participants` | Registrations per event, imported from the form (`form_data` keeps every column) or added manually. Unique on (event, email). |
| `clans` | Per event, with colour and optional capacity. |
| `check_ins` | Partial unique index: one active (non-revoked) check-in per participant per event. Revoked rows are kept for audit. |
| `check_in_attempts` | Every proximity attempt with outcome, distance, accuracy, trigger and platform. |
| `clan_assignments` | Current clan per participant per event. |
| `clan_assignment_history` | Append-only log of every change (auto or manual, who, why). |
| `sheet_configs` | Spreadsheet ids, column mapping, export worksheet, sync status and the export "dirty" flag. |
| `refresh_tokens`, `otp_codes` | Auth state, stored hashed. |

## Business rules live only on the server

* **Proximity check-in** (`apps/api/src/services/checkin.ts`): registration, window, mock flag, fix
  age, accuracy and distance are evaluated on the server with the venue coordinates from the
  database. Clients only send a location fix.
* **Clan assignment** (`services/clans.ts`): runs in the same transaction as the check-in, under a
  per-event Postgres advisory lock, so concurrent arrivals see consistent counts. `balanced` picks
  the smallest clan with space (ties by sort order, then name); `random` picks among clans with
  space. Existing assignments (for example set in advance by an organizer) are kept.
* **Duplicates** are impossible at the database level (partial unique index) and are also guarded
  by the lock and by on-device checks. A concurrency test fires 15 simultaneous requests.

## Authentication and authorization

* One auth system: short-lived HS256 access JWTs (15 min) plus rotating refresh tokens (30 days,
  stored as SHA-256 hashes, reuse revokes the whole family).
* Organizers sign in with email and password (scrypt). Accounts are created with
  `pnpm --filter @lightning/api organizer:create`.
* Participants sign in with a 6-digit email code, which is only sent to addresses already present
  in a registration. Responses never reveal whether an address is registered.
* Web: tokens live in `httpOnly`, `SameSite=Strict` cookies on the dashboard's own origin. Writes
  additionally require an `X-Lightning-CSRF` header. Mobile: bearer tokens in the iOS Keychain /
  Android Keystore (`expo-secure-store`, readable after first unlock so background tasks work).
* Roles: `admin` (all events), `organizer` (only events they belong to; others return 404),
  `participant` (only their own registrations via `/me/*`).
* Rate limits on sign-in, code requests and check-in attempts.

## Google Sheets

* Credentials: a Google service account, provided to the API only (`GOOGLE_SERVICE_ACCOUNT_JSON`).
  Share both spreadsheets with the service account's email.
* **Import**: reads the form response worksheet, maps columns by header name, lower-cases emails,
  lets the latest response for an address win, and upserts. Manual or scheduled
  (`autoImportMinutes`). The response worksheet is never written to.
* **Export**: a separate worksheet (default `Check-ins`), in the same or another spreadsheet, fully
  rewritten from the database after every change (debounced ~2 s). Full rewrites are idempotent and
  self-healing. Failures are retried after 60 s and shown on the dashboard; they never block
  check-in.
* Work is claimed with `FOR UPDATE SKIP LOCKED`, so several API instances can run the worker.

## Real-time and consistency

* After a check-in or clan change commits, the API emits `pg_notify`. Each API instance listens and
  forwards a small hint over Server-Sent Events to dashboards watching that event, which refetch.
  The dashboard also polls every 15 s as a fallback.
* The mobile app refreshes on open, on foreground, every 30 s on the event screen, and immediately
  after any check-in attempt.
* Both clients read the same endpoints and the same DTOs from `packages/shared`, so they always
  show the database state.

## Deployment notes

* API: `pnpm --filter @lightning/api build && node apps/api/dist/server.js`. Runs migrations on
  start unless `MIGRATE_ON_START=false`. Needs Node 20+, `DATABASE_URL`, `JWT_SECRET`, and in
  production `SMTP_URL` and HTTPS (`COOKIE_SECURE` is forced on).
* Web: `pnpm --filter @lightning/web build && pnpm --filter @lightning/web start` with `API_URL`.
  The SSE stream needs a host that allows long-lived responses (a Node server or container, not a
  function with a short timeout).
* Mobile: EAS development builds for testing; production builds through EAS. Google Play requires a
  background-location declaration and a prominent in-app disclosure (the app shows one before asking).
