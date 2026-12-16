---
name: verify-landed
description: Check a commit, branch or pull request against the spec it came from, item by item. Use when asked whether something "landed", to review finished work against its prompt, or before Kevin merges a PR.
---

# Verify landed

Compare what the spec asked for with what the change actually does, and give
evidence for every item. Read-only: report, don't fix, unless asked.

## 1. Pin down the change
```
git fetch origin
git log --oneline <base>..<head>
git diff --stat <base>...<head>
git diff <base>...<head> -- <path>
```
Base is normally `origin/develop` for a feature branch, `origin/main` for a
release. For a single commit: `git show --stat <sha>`.

## 2. Turn the spec into a checklist
Number every concrete requirement: copy strings, behaviours, files, tests,
"never" rules, out-of-scope items. Exact copy is an item on its own.

## 3. Find evidence for each item
- Grep the changed files for exact strings and identifiers:
  `git grep -n "<exact copy>" <head> -- client mobile server`
- Read the surrounding code to confirm the behaviour, not just the string.
- Both platforms: every user-facing item needs a web **and** a mobile location
  (see the `cross-platform-change` skill for the screen map).
- Out-of-scope items: confirm nothing changed there
  (`git diff --stat <base>...<head> -- server/models server/migrations`).

## 4. Run the gates
Use the `gates` skill on the head. Report counts.

## 5. Report
Shape (example rows):

| # | Spec item | Status | Evidence |
| --- | --- | --- | --- |
| 1 | "Having a flare?" removed from dashboard | landed | `client/src/pages/DashboardPage.jsx` (no match), `mobile/app/(tabs)/index.jsx` (no match) |
| 2 | checkbox copy | partial | web `CheckInModal.jsx:412`; mobile missing helper text |

Status is **landed**, **partial** (say what's missing) or **missing**. Give
`file:line` evidence for every landed or partial item. End with the gate table
and anything the spec asked for that can't be checked from code (device
testing, store fields).
