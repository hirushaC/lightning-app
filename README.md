# lightning-app

Event check-in with automatic proximity detection and clan assignment.

* **Organizer dashboard** (`apps/web`, Next.js + TypeScript): events, participants, clans, live
  attendance, Google Sheets import/export. Works on desktop and mobile browsers.
* **Participant app** (`apps/mobile`, React Native + Expo): sign in with the registration email,
  automatic check-in near the venue, check-in status and clan.
* **One backend** (`apps/api`, Fastify + PostgreSQL): auth, authorization, check-in rules, clan
  assignment, Google Sheets sync, live updates. Clients never decide check-ins or clans.
* **Shared contract** (`packages/shared`): request schemas, response types and the API client.

> **Background check-in has not been tested on real devices yet.** A 10 m OS geofence is not
> supported by either platform, so the app uses a two-stage design (wake-up geofence of at least
> 100 m, then precise GPS checked on the server against 10 m). Read
> [docs/GEOFENCING.md](docs/GEOFENCING.md) and run [docs/DEVICE_TEST_PLAN.md](docs/DEVICE_TEST_PLAN.md)
> before promising automatic check-in.

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Quick start (local)

Requirements: Node 20.19+ (22 recommended), pnpm 10, PostgreSQL 16 (or Docker).

```bash
pnpm install
docker compose up -d postgres            # or use your own Postgres

cp apps/api/.env.example apps/api/.env   # set JWT_SECRET; DEV_OTP_ECHO=true helps local testing
pnpm db:migrate
pnpm --filter @lightning/api organizer:create -- --email you@example.com --password 'a-long-password' --admin

pnpm dev:api                             # http://localhost:4000
pnpm dev:web                             # http://localhost:3000 (proxies /api/v1 to the API)
```

### Mobile

Background location needs a development build (Expo Go cannot do it).

```bash
cd apps/mobile
cp .env.example .env                     # EXPO_PUBLIC_API_URL must be reachable from the phone
npx expo run:ios                         # or: npx expo run:android, or an EAS development build
pnpm start                               # Metro for the dev client
```

### Google Sheets

1. Create a Google Cloud service account with the Sheets API enabled and download its JSON key.
2. Put the JSON (raw or base64) in `GOOGLE_SERVICE_ACCOUNT_JSON` for the API only.
3. Share the Google Form response spreadsheet with the service account email as **Editor**.
4. In the dashboard, open an event, go to **Google Sheets**, paste the spreadsheet URL, click
   **Load columns**, map email and name, and save. Import registrations; exports to the
   `Check-ins` worksheet then run automatically after every check-in or clan change.

## Checks

```bash
pnpm typecheck   # all packages
pnpm test        # API integration tests need Postgres (TEST_DATABASE_URL, default lightning_test)
pnpm build       # API bundle and Next.js production build
```
