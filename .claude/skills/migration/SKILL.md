---
name: migration
description: Make a database schema change safely with an umzug migration. Use whenever a Sequelize model in server/models changes, a column or index is added, renamed or dropped, or a task mentions the schema or a migration.
---

# Migrations

The rules are in CLAUDE.md under **Layout** — read them there; this is the
procedure. Every stage (local, staging, production) applies pending migrations
at boot, while the old code is still serving.

## Steps
1. Create the file (from `server/`):
   ```
   npm run db:migration -- <short-kebab-name>
   ```
   It lands in `server/migrations/` with a UTC timestamp prefix. Fill `up` and
   `down`.
2. Write a change that is safe against a live table:
   - new columns are **nullable or have a default**;
   - a column is **renamed or dropped only in a later release**, after the code
     stopped using it — this change stops using it; a later one removes it;
   - add indexes rather than relying on `sync`. Never use `sequelize.sync` in
     the app.
3. Update the model in `server/models/` **in the same change**.
4. Apply and check locally (Docker):
   ```
   npm run db:up
   npm run db:migrate
   npm run db:migrate:status
   npm run db:check
   ```
   `db:check` must say the migrations match the models.
5. Run the rest of the gates (the `gates` skill).

## Never
- **Never edit a migration that exists on `origin/develop` or `origin/main`** —
  it has already run beyond this machine. Write a new one. A hook blocks such
  edits (`.claude/hooks/guard-edits.mjs`).
- Never edit the baseline SQL in `server/migrations/sql/`.
- Never point a migration at staging or production from this machine
  (`ALLOW_REMOTE_DB` exists for Kevin, not for routine work; CLAUDE.md,
  Invariants: local never touches real data).

## Reporting
Flag **every** migration in the report, with its file name and what it does
to which table: production applies it automatically at the next deploy.
Say whether `down` was exercised (`npm run db:migrate:down`, local only).
