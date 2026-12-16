---
name: cross-platform-change
description: Land a UI or behaviour change on both web and mobile so they behave and read identically. Use for any user-facing change unless the task is explicitly one-platform, and whenever a paired helper file changes.
---

# Cross-platform changes

CLAUDE.md, Workflow: changes land on **both platforms**. Brand, Tone and
accessibility rules are in CLAUDE.md — follow them there.

## Where each screen lives
| Screen | Web (`client/src/`) | Mobile (`mobile/`) |
| --- | --- | --- |
| Dashboard | `pages/DashboardPage.jsx` | `app/(tabs)/index.jsx` |
| Check-in | `components/CheckInModal.jsx` | `app/checkin.jsx` |
| Trends | `pages/TrendsPage.jsx` | `app/(tabs)/trends.jsx` |
| Medications | `pages/MedicationsPage.jsx` | `app/(tabs)/medications.jsx` |
| Appointments | `pages/AppointmentsPage.jsx` | `app/(tabs)/appointments.jsx` |
| Spoons | `pages/SpoonCenterPage.jsx` | `app/(tabs)/spoons.jsx` |
| Profile | `pages/ProfilePage.jsx` | `app/(tabs)/profile.jsx` |
| From Chronicle | `pages/ChroniclePage.jsx` | `app/chronicle.jsx` |
| Support | `pages/SupportPage.jsx` | `app/support.jsx` |
| Report | `utils/generateReport.js` | `lib/reportHtml.js` (+ `lib/reportData.js`) |

Modals ↔ sheets: `components/XModal.jsx` ↔ `components/XSheet.jsx` for Flares,
Doctors, MedHistory, ReportOptions, TrackingFocus, WeatherLocation.
`TipsOverlay`, `WelcomeModal`, `ChronicleMark`, `MilestoneCelebration` exist on
both sides under the same name.

## Paired files
The authoritative list is `PAIRS` in `.github/scripts/check-paired-files.mjs`
(mirrored in CLAUDE.md, Invariants). Edit one side, then copy it byte for byte:
```
cp client/src/utils/tips.js mobile/theme/tips.js
node .github/scripts/check-paired-files.mjs
```
Watch line endings: `core.autocrlf` can turn one side CRLF. A hook re-runs the
check after every edit to a paired file and before the session ends.

**Adding a new pair:** add it to `PAIRS` in the CI script **and** to the list
in CLAUDE.md, Invariants, in the same change.

## UI kits
Web `FormModal` / `ModalFooter` / `ConfirmDialog` (`components/FormModal.jsx`);
mobile `FormSheet` / `SheetHeader` / `SheetFooter`, `ConfirmDialog`,
`BottomSheet`. Fix spacing or behaviour in the kit, never per screen.

## Tests on both sides
- Web: Vitest + Testing Library, next to the page (`pages/*.test.jsx`).
- Mobile: jest-expo + RNTL in `mobile/__tests__/`.
- Find elements by **role and accessible name** (`getByRole("button", { name })`),
  which also proves the labels are real. Fake only `Date`.
- Write the same cases on both sides, then run the `gates` skill.
- For a review of drift outside the paired files, use the `parity-reviewer` agent.
