---
name: release
description: Prepare a mobile app store release — version bump, the EAS build and submit commands, and the App Store copy checklist. Use when Kevin says he's releasing, shipping a new app version, or Apple rejects a build for a closed version.
---

# Release

This skill **prepares** the work and hands Kevin the commands. It never runs
`eas build` or `eas submit` itself unless Kevin asks for that in the current
session. Pushing and PRs stay Kevin's (CLAUDE.md, Workflow).

## 1. Version
- Bump `version` in `mobile/app.json` (e.g. `1.3.0` → `1.4.0`). Apple rejects a
  build whose version train is already closed, so every submission after an
  approved release needs a new version.
- Build numbers are managed by EAS; don't hand-edit them.
- Commit the bump locally on a `release/x.y.z` branch if asked; Kevin opens the
  PR (`develop` → `main` is the normal route; see `docs/DEPLOYMENT.md`).

## 2. Commands for Kevin
```
cd mobile && eas build --platform ios --profile production
cd mobile && eas submit --platform ios --latest
```
Android, if this release includes it:
```
cd mobile && eas build --platform android --profile production
cd mobile && eas submit --platform android --latest
```

## 3. App Store copy checklist
Draft each in the Tone of CLAUDE.md (warm, brief, never salesy, no pressure):
- [ ] **What's New**: what changed for the person, in plain words.
- [ ] **Description**: only if features changed.
- [ ] **Promotional text**.
- [ ] **Review notes**: the demo account is App Review's — say what to try, and
      never create check-ins on it ourselves (CLAUDE.md, Constraints).
- [ ] **Privacy label**: re-check if any data collection changed.

App Store Connect fields reject emoji like 💜 — **plain text only** in all of
the above.

## 4. After release
Chronicle announcements are published from the admin page
(`client/src/pages/AdminAnnouncementsPage.jsx`) once the build is live. Draft
the text in Chronicle's voice (CLAUDE.md, Tone): a companion who noticed
something, never a product announcing features.

## Report
Version before/after, files changed, the exact commands to run, and the copy
drafts. Say what was not done (builds, submissions) because it's Kevin's step.
