# Chronically

A health-tracking app for people living with chronic illness. Live on web
(mychronically.app), iOS and Android. Solo developer. Real users — treat `main`
accordingly.

The product's whole proposition is **honest tracking without pressure**. Most
rules below exist to protect that, not out of style preference.

## Layout

```
client/   React + Vite web app
server/   Express + Sequelize + PostgreSQL (Supabase), hosted on Render
mobile/   Expo SDK 54 + expo-router (iOS + Android)
```

| Task                | Command                                      |
| ------------------- | -------------------------------------------- |
| Web dev / build     | `cd client && npm run dev` / `npm run build` |
| Server dev          | `cd server && npm run dev`                   |
| Server tests        | `cd server && npm test`                      |
| Mobile dev          | `cd mobile && npx expo start`                |
| Mobile health check | `cd mobile && npx expo-doctor`               |
| Local database      | `cd server && npm run db:reset` (Docker)     |
| New migration       | `cd server && npm run db:migration -- <name>` |

Three stages: local (Docker Postgres) → staging (`develop`) → production
(`main`). See `docs/DEPLOYMENT.md`. Work reaches `main` only by way of
`develop` and a green staging deploy; the one exception is a hotfix branched
from `main`, which is then merged back into `develop`. Local work runs against
the Docker database (`npm run db:reset` gives two test accounts), never a
Supabase one.

Schema changes are **migrations** in `server/migrations/`, applied at boot on
every stage. A model change without a migration fails `npm run db:check` and
CI. Never use `sequelize.sync` in the app, and never edit the baseline SQL.
Migrations run against a live table while the old code is still serving, so:
new columns are nullable or have a default; a column is renamed or dropped
only in a release after the code stopped using it; never edit a migration
that has run anywhere but your machine — write a new one.

## Workflow

- **Commit locally when asked; never push.** Implement, verify, then report: files changed (path
  - one-line purpose), verification results, and anything that didn't land.
    The developer tests on web + Android + iOS and pushes himself.
- Verification means observable outcomes, not "it builds". Say plainly when
  something is untested or couldn't be checked.
- Changes land on **both platforms** unless the task is explicitly one-platform.
  Web and mobile are expected to behave and read identically.

## Invariants — breaking these is a bug, not a style choice

- **Paired files are byte-identical.** Diff them; don't trust that they match.
  - `mobile/theme/medications.js` ↔ `client/src/utils/medicationHelpers.js`
  - `mobile/theme/symptomCatalog.js` ↔ `client/src/utils/symptomCatalog.js`
  - `mobile/theme/metrics.js` METRIC_LABELS ↔ `client/src/utils/metricLabels.js`
  - `mobile/theme/weatherFormat.js` ↔ `client/src/utils/weatherFormat.js`
  - `mobile/theme/supportResources.js` ↔ `client/src/utils/supportResources.js`
  - `mobile/theme/doctorHelpers.js` ↔ `client/src/utils/doctorHelpers.js`
  - `mobile/theme/flareHelpers.js` ↔ `client/src/utils/flareHelpers.js`
  - `mobile/theme/reportOptions.js` ↔ `client/src/utils/reportOptions.js`
  - `mobile/theme/reportChart.js` ↔ `client/src/utils/reportChart.js`
  - `mobile/theme/trendHelpers.js` ↔ `client/src/utils/trendHelpers.js`
  - `mobile/theme/tips.js` ↔ `client/src/utils/tips.js`
  - `mobile/theme/checkinCopy.js` ↔ `client/src/utils/checkinCopy.js`
  - `mobile/theme/tokens.js` ↔ `client/src/theme/tokens.js`
  - `mobile/theme/todayHelpers.js` ↔ `client/src/utils/todayHelpers.js`
  - `mobile/theme/doseDisplay.js` ↔ `client/src/utils/doseDisplay.js`
- **Missed medication doses are computed at read time, never written as rows.**
  A `MedicationLog` row only ever means "taken" or "skipped".
- **All six metrics use a 5 = best scale**, pain and anxiety included. Never
  label a value with a generic magnitude scale — pain 1 is "Very Severe", not
  "Very Low". Use `METRIC_LABELS`.
- **Sleep is asked once per day**, on the first check-in only, always skippable,
  stored nullable. Null means not asked or skipped: never a fake zero, never
  included in an average.
- **Pure server logic lives in `server/lib/` and is unit-tested** —
  `insights.js`, `medSchedule.js`, `spoonCalendar.js`. Keep new computation
  there, keep it pure, add tests.
- **Insights honesty constants are load-bearing**: 90-day window, both buckets
  ≥5 days, effect ≥0.5 (0.4 for the composite), ≤5 cards, ≤2 per family, sample
  counts always shown, worsening correlations only. Never causal language,
  never advice. Loosening a threshold to surface more cards is never the fix.
- **The server is the source of truth.** Never trust a client-supplied flag.
  Admin endpoints re-read `isAdmin` from the database and fail closed.
- **Local never touches real data.** A local server refuses a remote
  `DATABASE_URL`, runs no jobs and sends no email (`server/lib/environment.js`).
  Don't weaken those guards, and never point local work at staging or
  production.
- **Notifications must not double-send.** The unique constraint on
  `NotificationLog` is what guarantees it; `DeviceNotRegistered` receipts delete
  the token.
- **Two separate report generators exist** (`mobile/lib/reportHtml.js` and
  `client/src/utils/generateReport.js`). Report changes land in both.

## UI kits — use them, don't bypass them

Same names and props on both platforms; the exceptions are listed in
`docs/DESIGN.md`.

- Mobile, `mobile/components/ui/`: `Screen`, `LargeTitle`, `BackButton`, `Card`,
  `ListGroup`, `ListRow`, `FormRows` (`InputRow`, `SwitchRow`, `ActionRow`,
  `PickerRow`), `SectionHeading`, `Button`, `PillButton`, `SegmentedControl`,
  `OptionList`, `MetricTile`, `ProgressBar`, `Chip`, `Sheet`, `ConfirmDialog`
- Web, `client/src/ui/`: the same, without `PickerRow` (`InputRow` takes a
  `type`), plus `AppShell`, the sidebar and tab bar around every signed-in page

Fix spacing, behaviour or layout **in the kit**, never as a per-screen override.
If one screen needs an exception, that's a signal the kit is wrong.

## Design

The app follows `docs/DESIGN.md`.

- Colours, type, spacing and radii come only from the paired `theme/tokens.js`.
  Screens are built from `client/src/ui/` and `mobile/components/ui/`.
- A hex colour, `rgba(` or font family in an in-app screen or component is a
  bug. `.github/scripts/check-in-app-style.mjs` fails on one, in CI too.
- Dark mode is live: check a visual change in both schemes. A colour that is
  hard to read is fixed in the token; `.github/scripts/check-contrast.mjs`
  fails on one, in CI too. Auth, public pages and the report never go dark.
- **Never red** in-app either: destructive actions use the `destructive` token.
- The auth screens, the public web pages and the printed report keep the
  original brand, and are the only places the Brand section applies.

## Brand (auth screens, public web pages and the report only)

- Lavender gradient `#7C6BAE` → `#9B8EC4` → `#C4A8C0`
- No panels: on the signed-out screens, content sits directly on the gradient.
- Text on the gradient is white by the owner's decision; it does not meet 4.5:1 everywhere, so keep it large, 600 or heavier, and never smaller than 15.
- Playfair Display for headings, Lato for body
- Primary action: white pill, `#7C6BAE` bold text
- **Never red.** Destructive actions use plum `#5A3A60` on a white pill
- Respect reduce-motion (confetti, floating petals already do)

## Tone

Warm, brief, never salesy, never guilt-driven. No streak-shaming, no pressure
language, no apologising empty states — explain what's coming instead. Gentle
emoji sparingly; hearts only on the hardest days (💜 on worst-tier toasts only).

Honesty over polish: no fake data, no placeholder numbers, no overclaimed
insights, no causal language about correlations.

There is no mascot. The app speaks plainly, with no narrator: never 'I', 'me' or
'my' from the app.

## Constraints

- **Public repo.** No secrets in files, ever. `server/scripts/seedDemo.js` is
  gitignored and holds demo credentials — never commit it or suggest doing so.
- **The seed scripts write to whatever `DATABASE_URL` is set** — they don't go
  through the local-only guard. With the local `.env` that's Docker. The demo
  account lives in production, so reseeding it means deliberately pointing a
  one-off run at production; never do that as part of routine work.
- **The demo account is App Review's account.** It is seeded to 89 distinct
  check-in days so a reviewer's first check-in triggers the 90-day milestone,
  with correlations engineered so all five insight families appear. Never create
  a check-in on it.
- Core tracking is free forever. Premium (planned) sells understanding —
  insights, weather — never access to a user's own data or exports.
- Accessibility is specced, not assumed: real labels, real hit targets.
