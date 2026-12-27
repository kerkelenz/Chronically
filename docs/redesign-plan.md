# Chronically 2.0 redesign: build plan

Mockups: https://claude.ai/artifact/3F7E9JZfqFsYgh61o67k6L
Spec: `DESIGN.md` (goes into the repo at `docs/DESIGN.md`)

## What is decided

- Inside the app: light, flat, Health-style. Solid cards on a pale lavender-grey background. System font.
- Lavender is the accent. Each metric has its own colour. Pain is amber; nothing is red.
- Five tabs: Today, Trends, Meds, Spoons, Visits. Profile opens from the initials button on Today.
- The logo mark sits beside "Today", and nowhere else in the app.
- No mascot.
- Log in, register, forgot password, reset password and verify email keep the original gradient design, wordmark and logo.

## How the build runs

- Everything happens on one long-lived branch, `redesign`, cut from `develop`. Each prompt makes one local commit there. Nothing is pushed until you say so.
- While the work is in progress the branch will have new screens next to old ones. That is expected; it is never released half-done.
- Each prompt is written against the code as it stands after the one before it, so I write them one at a time: you run one, tell me, I check what landed and write the next.
- Each prompt moves one area on **both** platforms and keeps every behaviour, test and rule that is not about looks.

## The sequence

| # | Prompt | What it moves | Size | Status |
|---|---|---|---|---|
| 0 | Foundation | Tokens, theme, shared components, a dev-only gallery. No screen changes. | — | Done |
| 1 | Shell and Today | Tab bar and web sidebar (five destinations, Profile behind the initials), the Today screen, logo beside the title | Large | Done |
| 2 | Check-in | One question per screen as an option list, progress bar, review as a list, symptoms step, toasts restyled | Large | Done |
| 3 | Trends | Range switch, chart restyled with metric colours and flare band, comparison in words, pattern cards, flares sheet | Large | Done |
| 4 | Medications | Due-now card, today's schedule, as-needed, list, add and edit sheets, history sheet | Large | Done |
| 5 | Spoons | Week strip, budget card with pips, plan checklist, reflection, activity sheets | Large | Done |
| 6 | Visits | Next-visit card, coming up, past, prepare and outcome sheets, doctors sheet, report options | Large | Done |
| 7 | Profile and the rest | Profile as grouped list, support page, tips overlay, welcome flow, milestones, announcements, 404, admin page | Large | Done |
| 8 | No mascot, a plain voice | Chronicle removed, "What's new", tips, welcome, milestones, announcements, admin page | Medium | Done |
| 9 | Remove the old | Delete the old kits and unused code, move the last in-app colours into the tokens, rewrite the project rules, add the in-app style check. `ScreenBackground` and `surfaces.js` stay for the auth screens | Medium | Done |
| 10 | Dark mode | Follow the device or a choice in Profile; check every screen in dark; a contrast check in CI | Medium | Done |

Prompts 3 to 6 are independent of each other once 1 and 2 are in, so their order can change if you want one area first.

## Decisions I need from you along the way

None of these block prompt 0.

1. **What replaces Chronicle's voice** (needed for prompt 7). He currently appears in the welcome, the insights empty state, milestone celebrations, announcement cards, the tips, and the "From Chronicle" history page. My proposal: the app speaks plainly in its own voice, "From Chronicle" becomes "What's new", and milestones keep their confetti with no character. Published announcements written in his voice would need rewording or retiring.
2. **"Visits" as the name** (needed for prompt 1). The tab is "Visits" in the mockups. Push notification text, the report, and the store listing say "appointment". Either rename everywhere or keep "appointment" in sentences and use "Visits" only as the tab label. I'd do the second.
3. **"Export everything (CSV)"** in Profile is a new feature, not a restyle. In or out of 2.0?
4. **A pattern card on web Today.** Also new. In or out?
5. **Dark mode in 2.0 or 2.1.** Built (row 10), so this is settled unless you hold it back. On phones it needs a new native build.
6. **The public web pages** (landing, privacy, terms). They stay in the original style in this plan. Say if you want the landing page redone too.

## What the redesign does not fix

The audit's other findings are separate from the look and are still open: the Supabase row-level security check, offline sign-out on mobile, email-change and password-reset account safety, the missing backup procedure and alerting, and lost or doubled check-ins on a bad connection. The new `Sheet` and `ConfirmDialog` components do close the audit's screen-reader findings for dialogs as screens move onto them.

## Release

2.0 changes every screenshot, so the App Store and Play listings need new screenshots, and the description should drop any mention of Chronicle. That fits the assets plan from October. I'd also publish one announcement explaining the new look before it lands, since returning users will open a very different app.
