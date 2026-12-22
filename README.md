# Chronically

A calm, private health-tracking app for people living with chronic illness — track symptoms, energy, medications, and appointments, and walk into doctor visits prepared.

Chronically turns the daily reality of managing a chronic condition into something gentle: quick check-ins, honest tracking, and clear reports, with no ads, no third-party trackers, and no judgment. It ships as a web app, an iOS/Android mobile app, and a shared REST API — all in this monorepo.

**Live:** [mychronically.app](https://mychronically.app) · [iOS App Store](https://apps.apple.com/app/id0000000000) · Android

---

## Features

- **Daily check-ins** — log pain, mood, energy, anxiety, appetite and symptoms in under a minute; sleep is asked once a day and is always skippable. Multiple check-ins per day are supported, because a body can change by lunchtime. Gentle streaks encourage showing up without guilting rest days.
- **A symptom catalog that adapts to you** — 60+ icon-backed symptoms, searchable, with your own recent symptoms surfaced first and anything you type added permanently. Remove suggestions you don't want; history is never rewritten.
- **Insights** — plain-spoken correlations drawn from your own data ("Lower energy on Brain fog days", "Rough nights and the day after"), with minimum sample sizes, effect thresholds, and visible day counts. Nothing is claimed as causal, and weak patterns stay quiet.
- **Spoon Center** — plan the day around available energy using spoon theory, with pinnable routines, a copy-yesterday shortcut, and a month calendar for revisiting past days and planning future ones.
- **Medications** — a Today checklist (grouped by time of day, plus an as-needed lane) and a Medicine Cabinet with human-readable schedules, 7-day adherence dots, six scheduling patterns, and nine dosage forms including patches, topicals, gummies and drops. Missed doses are _computed_, never written, so history stays honest.
- **Appointments** — a lightweight visit lifecycle: prep notes, mark-completed prompts, outcome capture, and follow-up chaining.
- **Doctor reports** — export a PDF summary of metrics, symptoms, medications, adherence and observed patterns to bring to a visit.
- **Trends** — six metrics over time with press-and-hold value inspection on mobile, plus medication adherence breakdowns.
- **Private by design** — first-party usage events only (no third-party analytics, no ad SDKs, no data sold), data stays on the project's own servers, and full account + data deletion is available in-app.

---

## Architecture

A single monorepo with three deployables sharing one backend and database:

```
chronically/
├── server/   Express + Sequelize REST API (PostgreSQL)
├── client/   React + Vite web app  ->  mychronically.app
└── mobile/   Expo / React Native app (iOS + Android)
```

- **server** exposes a JSON REST API with JWT auth; `client` and `mobile` are independent front ends that both consume it.
- Medication scheduling logic is shared as a **byte-identical** helper between web (`client/src/utils/medicationHelpers.js`) and mobile (`mobile/theme/medications.js`) so both platforms compute schedules and adherence identically. The same discipline applies to the symptom catalog and metric label maps — paired files are diffed, not trusted.
- The **insights engine** (`server/lib/insights.js`) is a pure function computed server-side, so correlation logic exists exactly once and is unit-testable without a database.

### Tech stack

| Layer  | Stack                                                                                                                                 |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| API    | Node.js, Express, Sequelize, PostgreSQL, JWT (`jsonwebtoken`), `bcrypt`, `helmet`, `express-rate-limit`, Resend (transactional email) |
| Web    | React, Vite, React Router, Tailwind CSS, Axios, Recharts                                                                              |
| Mobile | Expo (SDK 54), React Native, Expo Router, `expo-secure-store`, `react-native-svg`, `expo-web-browser`, `healthicons-react-native`     |
| Shared | Sentry (errors only, no PII beyond a numeric user id) on all three deployables                                                        |

---

## Getting started

### Prerequisites

- Node.js 18+ and npm
- [Docker Desktop](https://www.docker.com/products/docker-desktop/), for the local database
- For mobile: the [Expo](https://docs.expo.dev/get-started/set-up-your-environment/) toolchain (and Xcode / Android Studio for native builds)

Local development runs against its own Docker Postgres, never a hosted
database. Deployment (local → staging → production), migrations and the full
environment reference are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

### 1. Backend — `server/`

```bash
cd server
npm install
cp .env.example .env   # local defaults: Docker database, emails print to the terminal
npm run db:reset       # start Postgres, apply migrations, seed test accounts
npm run dev            # http://localhost:3001
```

Test accounts: `new@chronically.local` and `settled@chronically.local`, password `chronically`.

### 2. Web — `client/`

```bash
cd client
npm install
cp .env.example .env   # VITE_API_URL=http://localhost:3001
npm run dev            # Vite dev server
npm run build          # production build -> dist/
```

### 3. Mobile — `mobile/`

```bash
cd mobile
npm install
cp .env.example .env   # set EXPO_PUBLIC_API_URL to your computer's LAN address
npx expo start         # then press i (iOS), a (Android), or scan with Expo Go
```

Expo Go opens the app, but without the native sheets, widgets or app-icon menu. To see those, use `npx expo run:ios` / `npx expo run:android`, or an EAS build.

EAS `preview` builds talk to staging and `production` builds to production (`mobile/eas.json`).

---

## Project structure

```
server/
  models/          Sequelize models (User, CheckIn, Medication, MedicationLog,
                   Appointment, SpoonActivity, SpoonDay, SpoonEntry, Event)
  controllers/     Route handlers
  routes/          Express routers
  middleware/      Auth, etc.
  lib/             Insights engine + spoon calendar helpers (pure, unit-tested)
  config/          DB connection
client/
  src/
    pages/         Route-level screens (Dashboard, Medications, Appointments, ...)
    components/    Reusable UI (icons, wordmark, modals, charts)
    utils/         Report generation, medication schedule helpers
    context/       Auth context
mobile/
  app/             Expo Router routes (tabs + auth stack)
  components/      Shared RN components
  theme/           Design tokens + medication schedule helpers
  lib/             API client, analytics
```

---

## Notes

- **Privacy:** Chronically collects only first-party usage events (feature usage, app opens) stored on its own database, never shared or sold, and deleted with the user's account. It is a personal wellness journal — not a medical device — and does not provide medical advice or diagnosis.
- **Deployment:** the API and web app deploy independently; the database is hosted PostgreSQL. Mobile builds are produced with EAS.
- **Status:** actively developed and live on web, iOS and Android.

## License

All rights reserved © 2026 Kevin Erkelenz. The source is public for reference and
portfolio purposes only; no rights to copy, modify, distribute, or use it are
granted without prior written permission. See [`LICENSE`](LICENSE) for the full terms.
