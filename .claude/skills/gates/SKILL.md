---
name: gates
description: Run Chronically's full verification gate, in CI order, and report each gate as pass/fail with counts. Use before any commit, before saying a task is done, and whenever a spec says "gates" or "verify".
---

# Gates

The same checks CI runs (`.github/workflows/`), in the same order, from the
right folders. Run all of them; don't stop at the first failure — report every
result. "It builds" is not verification (CLAUDE.md, Workflow).

## 1. Server
```
cd server && npm test
```
Report: `Tests: N passed, N total`.

## 2. Migrations (needs Docker)
```
cd server && npm run db:up
cd server && npm run db:check
```
`db:up` starts the local Postgres from `docker-compose.yml` and waits for it.
If Docker isn't running or isn't installed, **say plainly that `db:check` was
skipped and why** — never report it as passed. On Windows the Docker CLI may
need `C:\Users\kevin\AppData\Local\Programs\DockerDesktop\resources\bin` on PATH.
Report: "Migrations match the models (N columns, N indexes)" or the mismatch.

## 3. Web
```
cd client && npm run build
cd client && npm test
node eslint-rules/accessible-names.test.cjs
node .github/scripts/lint-ratchet.mjs client
```
Report: build ok/failed, `Tests N passed (N)`, lint-rule test ok, ratchet.

## 4. Mobile
```
cd mobile && npm test
node .github/scripts/lint-ratchet.mjs mobile
```
Report: `Tests: N passed, N total`, ratchet. (`npx expo-doctor` is advisory in
CI; run it only when dependencies changed.)

## 5. Paired files
```
node .github/scripts/check-paired-files.mjs
```
Must print "every paired file is in sync" (CLAUDE.md, Invariants).

## The lint bar
The ratchet's bar is **no new errors**, not zero errors: the baseline in
`.github/lint-baseline.json` records existing debt. If a count drops, the script
prints a new baseline — mention it, don't write it unless asked.

## Reporting
One line per gate, for example:

| Gate | Result |
| --- | --- |
| server tests | pass, 441/441 |
| db:check | skipped: Docker not running |
| web build | pass |
| web tests | pass, 107/107 |
| … | … |

Then list any failure's first relevant output lines. Don't fix a failing gate
by weakening a test or a threshold (CLAUDE.md, Invariants).
