# Chronically design system

The reference for the app's look since 2.0. Mockups: https://claude.ai/artifact/3F7E9JZfqFsYgh61o67k6L

This file describes the look of every screen **inside** the app. The front door keeps the original brand and is described at the end.

## Principles

1. **Calm, with one soft wash.** Main screens have the brand gradient as a wash across the top 430px, fading into a plain, faintly lavender-grey background. Cards are solid. No frosted glass, no blur, no shadows on cards.
2. **Lavender is the accent, not the surface.** It marks the one primary action on a screen, links, and the selected state.
3. **One sans-serif family, the platform's own.** Hierarchy comes from size and weight.
4. **Every colour is a named token** with a light and a dark value. No hex values in screen files.
5. **Readable first.** Text that carries information meets 4.5:1 against its background. Nothing informational is below 13px, except tab labels at 11.
6. **Every tap target is at least 44 by 44.**
7. **Never red.** Destructive actions are plum. Pain is amber.
8. **No mascot.** The app speaks in its own plain voice.

Unchanged from before: copy is warm, brief, never salesy, never guilt-driven; no causal language about patterns; an empty value is never shown as 0 and never averaged.

## Colour tokens

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | `#F4F2F8` | `#100E15` | Screen background |
| `card` | `#FFFFFF` | `#1C1926` | Cards, list groups, tab bar, sheets' inner groups |
| `ink` | `#1C1B22` | `#F3F1F8` | Primary text |
| `ink2` | `#5E5A6B` | `#A9A4B8` | Secondary text, captions, inactive tabs |
| `ink3` | `#3B3846` | `#D0CCDA` | Long body text inside cards |
| `line` | `#E7E3EF` | `#2C2838` | Hairlines between list rows, tab bar border |
| `accent` | `#6A57A5` | `#B9AAE8` | Primary buttons, links, selected state, active tab |
| `onAccent` | `#FFFFFF` | `#1C1530` | Text and icons on `accent` |
| `accentSoft` | `#EEEAF7` | `#2A2440` | Secondary buttons, chips, avatar, date tile |
| `accentSoftInk` | `#4A3B85` | `#D6CCF5` | Text on `accentSoft` when it is a label, not a link |
| `track` | `#E4E0EC` | `#37324A` | Empty part of progress bars, pips, sparkline bars |
| `segment` | `#E6E1F0` | `#3A3450` | Segmented control trough |
| `control` | `#8D879C` | `#8D879C` | Chevrons, unselected radio rings, sheet grabber, the border of a text field or an unselected outlined chip, the track of a switch that is off |
| `destructive` | `#5A3A60` | `#D9B8DE` | Delete, remove |
| `success` | `#0F7B5F` | `#5FD0A8` | "Taken" tick fill |
| `successInk` | `#0B6B52` | `#5FD0A8` | "Taken" text |
| `caution` | `#8A4208` | `#F0A860` | Low supply, things worth a look. Never an error colour |
| `scrim` | `rgba(28,27,34,0.55)` | `rgba(0,0,0,0.6)` | Behind sheets and dialogs |
| `onBg2` | `#3B3846` | `#D0CCDA` | Secondary text sitting directly on the background (not in a card) |
| `onBgLink` | `#403275` | `#D6CCF5` | Links and text buttons sitting directly on the background |

### The wash

The brand gradient `#7C6BAE` → `#9B8EC4` → `#C4A8C0` (left to right, at 0, 55% and 100%, angled 105°) across the top 430px of a main screen, under a veil of `bg` that thickens until the gradient is gone: 42% at the top, 62% at 170px, 100% at 430px in light; 92%, 96% and 100% in dark, so a card stays lighter than the wash behind it. It is decorative only. On mobile it belongs to the screen, not the content: it stays still while content scrolls over it. On the web it scrolls away with the page. Main destinations have it; the check-in, sheets and dialogs do not. Every value is `wash` in `theme/tokens.js`.

Measured against the darkest point (`#AEA4CD` light, `#191521` dark) and the 170px point (`#C6BFDC`, `#14121B`):

| Pair | Light | Dark | Needs |
|---|---|---|---|
| `ink` on the top | 7.3 | 16.0 | 4.5 |
| `onBg2` on the top | 4.9 | 11.4 | 4.5 |
| `onBgLink` on the 170px point | 6.2 | 12.2 | 4.5 |
| `onBgLink` on the top | 4.7 | 11.8 | 4.5 |

**Text on the background.** Anything rendered directly on a screen's background, not inside a card, list group or sheet, uses the on-background tokens, washed or not, so there is one rule: secondary text, captions and footnotes are `onBg2`; links and text buttons are `onBgLink` (`Button` `tone="onBackground"`). The logo mark on Today takes the title's `ink`, so the two read as one. The `LargeTitle` overline and the `SectionHeading` action follow it. Inside a card nothing changes: `ink2` and `accent` are right there.

### Metric colours

Each of the six metrics has one colour, used for its label, its dot, its chart line and its "today" sparkline bar.

| Metric | Light | Dark |
|---|---|---|
| Pain | `#B45309` | `#F0A860` |
| Mood | `#6A57A5` | `#B9AAE8` |
| Energy | `#0F7B5F` | `#5FD0A8` |
| Anxiety | `#1D6FB8` | `#7DB8EE` |
| Appetite | `#0E7490` | `#5CC8DC` |
| Sleep | `#4F46A5` | `#8A84FF` |

Colour is never the only signal: every metric is also named in text, and chart lines for metrics shown together differ in lightness.

### Badge colours

The achievement badges are illustrations, not interface, so they keep a palette of their own: the `badge` group in `theme/tokens.js`. Each tier has the same hues in light and dark; the greys of a badge not earned yet darken to sit on `card`.

| Tier | Ring | Glow | Light | Glyph |
|---|---|---|---|---|
| `tier1` (3, 7, 14 days) | `#5E8A72` | `#8FAF9B` | `#D6E7DD` | `#2E4A3A` |
| `tier2` (30, 60, 90 days) | `#9A6FA6` | `#C4A8C0` | `#EAD9E8` | `#5A3A60` |
| `tier3` (100, 180, 365 days) | `#C99A33` | `#E6C156` | `#F6E9B8` | `#6E5212` |

| Token | Light | Dark | Use |
|---|---|---|---|
| `shine` | `#FFFFFF` | `#FFFFFF` | The highlight on an earned badge |
| `unearnedLight` | `#C9C2D6` | `#5A5468` | Unearned fill, lit side |
| `unearnedDark` | `#8A82A0` | `#3A3548` | Unearned fill, far side |
| `unearnedRing` | `#7C7390` | `#6E6780` | Unearned edge |
| `lock` | `#ECE8F2` | `#BDB7CA` | The lock on an unearned badge |

### Measured contrast

Computed with the WCAG formula. Text needs 4.5; the outline of a control needs 3.0. The full list is `contrastPairs` in `theme/tokens.js`; `.github/scripts/check-contrast.mjs` prints it for both schemes and fails, in CI too, when a pair drops below its minimum. The fix is always the token, never the component.

| Pair | Light | Dark |
|---|---|---|
| `ink` on `card` | 17.1 | 15.4 |
| `ink` on `bg` | 15.4 | 17.1 |
| `ink2` on `card` | 6.7 | 7.1 |
| `ink2` on `bg` | 6.0 | 7.9 |
| `accent` on `card` | 6.0 | 8.2 |
| `accent` on `bg` | 5.4 | 9.1 |
| `onAccent` on `accent` | 6.0 | 8.3 |
| `accent` on `accentSoft` | 5.0 | 7.0 |
| `accentSoftInk` on `accentSoft` | 7.9 | 9.7 |
| `ink` on `segment` | 13.3 | 10.5 |
| `destructive` on `card` | 9.5 | 9.8 |
| `caution` on `card` | 7.3 | 8.6 |
| Lowest metric colour on `card` | 5.0 (pain) | 5.6 (sleep) |
| `control` on `card` (outline) | 3.5 | 5.0 |
| `control` on `bg` (outline) | 3.1 | 5.6 |

## Type

Font: the system sans-serif. iOS gets San Francisco, Android gets Roboto, web uses `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`. No font files are loaded for in-app screens.

| Style | Size / line | Weight | Tracking | Use |
|---|---|---|---|---|
| `largeTitle` | 34 / 40 | 700 | -0.02em | Tab screen titles: Today, Trends, Medications, Spoons, Visits, Profile |
| `title` | 30 / 36 | 700 | -0.02em | Check-in question, pushed-screen titles |
| `heading` | 20 / 26 | 700 | -0.01em | Section headings on the background; a card's lead line |
| `cardTitle` | 17 / 22 | 700 | 0 | Titles inside cards; sheet titles |
| `body` | 16 / 21 | 500 | 0 | List row labels |
| `bodyStrong` | 16 / 21 | 600 | 0 | Names: a medication, a doctor |
| `secondary` | 15 / 21 | 400 | 0 | Supporting lines, row values |
| `caption` | 14 / 19 | 400 | 0 | Second line of a two-line row |
| `footnote` | 13 / 18 | 400 | 0 | Notes under a group; sample counts are `caption`, not this |
| `overline` | 13 / 18 | 600 | 0.04em, uppercase | Date above a title; group labels in Profile and sheets |
| `metricValue` | 20 / 24 | 700 | -0.01em | The word on a metric tile |
| `display` | 44 / 46 | 700 | -0.03em | The spoon count |
| `tab` | 11 / 13 | 500, active 700 | 0 | Tab bar labels |

Mobile respects the system text size. Never disable font scaling; let rows grow.

## Space, shape, size

- **Spacing scale:** 2, 4, 6, 8, 10, 12, 14, 16, 20, 28.
- **Screen padding:** 16 left and right; 28 above the title on tab screens.
- **Gap between cards:** 14. A section heading has 6 extra above it.
- **Radii:** card 20, metric tile 16, primary button 14 (16 for the full-width footer button), pill button 22, chip 16, segmented trough 12 and thumb 9, sheet top corners 24, avatar and round icon buttons 22.
- **Heights:** list row at least 50 (two-line rows at least 60), button 48 (footer button 52), pill button 44, segmented control 44 overall, tab bar 78 including the home indicator area, round icon button 44.
- **Hairlines:** 1px `line`, between rows inside a card, never around a card.
- **Web:** content max width 980, sidebar 220 to 240. Below 768 wide the sidebar becomes the bottom tab bar.

## Components

Each exists once per platform, in `client/src/ui/` and `mobile/components/ui/`.

Mobile styles are plain React Native style objects. NativeWind is not used and must not be reintroduced: it drops function styles on `Pressable`, so on a device buttons lose their fill and height. `check-in-app-style.mjs` fails if it comes back.

- **Screen.** `bg` background, safe areas, 16 padding, 14 gap. Scrolls. On mobile the scrolling area starts below the top safe area, so nothing passes behind the clock.
- **LargeTitle.** Optional overline above, optional trailing control (avatar or a round add button). On Today, the logo mark (42 by 44) sits to the left of the date and title, in the title's `ink`. On the web it shows only below 768 wide, since the sidebar already has the wordmark. The logo appears on no other in-app screen.
- **Card.** `card` background, radius 20, padding 16. No border, no shadow.
- **ListGroup and ListRow.** A card with zero vertical padding holding rows divided by hairlines. A row has a label, an optional value in `ink2`, and an optional chevron in `control`. The whole row is the tap target.
- **Form rows.** What a form's ListGroup is made of, in `FormRows.jsx`: `InputRow` (a labelled field), `SwitchRow` (label, optional second line, a switch: `accent` on, `control` off) and `ActionRow` (a row that does something, in `accent`).
- **BackButton.** A 44px round `card` button with a chevron, above the title of a pushed screen (Support, What's new).
- **SectionHeading.** `heading` text on the background, with an optional text link at the right.
- **Button.** Four kinds:
  - `primary`: `accent` fill, `onAccent` text, 16/600. One per screen or card.
  - `soft`: `accentSoft` fill, `accent` text.
  - `text`: no fill, `accent` text, 44 tall.
  - `destructive`: no fill or `card` fill, `destructive` text. Never red.
  - Busy state: disabled, label changes to a present participle ("Saving…"). A busy Save reads "Saving…".
- **PillButton.** 44 tall, radius 22, for row actions: Take, Log a dose, Open, Call.
- **SegmentedControl.** Trough in `segment`, selected thumb in `card` with 700 text. Exposes pressed state to assistive tech.
- **OptionList.** The check-in answer list: rows with a five-bar level glyph, a label, and a 24px radio. Selected: `accent` fill with a white tick, label 700. Unselected ring: 2px `control`. Rows expose radio role and checked state. An option may carry a `sublabel`, a second line under its label.
- **MetricTile.** Coloured dot and label, value word in `metricValue`, and beside it at the right, bottom-aligned, a seven-bar sparkline where only today's bar takes the metric colour. Bars are 5 wide with a 3 gap (53 in all, never stretched), radius 2.5, `4 + value × 4` tall in a 24 area; a day with no value is 3 tall in `track`. The word and the bars always share one row: a long word shrinks to fit, to 60% at the least (13px on a 375 phone). Only at accessibility text sizes do the bars go below it. Tiles in a row are the same height, with the value at the bottom. An absent value shows "—" and no highlighted bar.
- **ProgressBar and Pips.** `track` behind, `accent` in front. Always paired with the same information as text.
- **Chip.** 32 tall, `accentSoft` fill, `accentSoftInk` text. The outlined kinds (a symptom, a chart series) have a 1px border: `control`, or `accent` when selected.
- **Sheet.** Slides up over `scrim`. Background `bg`, top radius 24, grabber in `control`. Header row: Cancel (text) left, title centre, Save (text, 700) right. Body is ListGroups. Web shows the same content as a centred dialog 480 wide. `busyLabel` replaces "Saving…" where the action isn't a save.
- **ConfirmDialog.** Card on `scrim`, title, one line, two buttons. Destructive confirm is plum. On the web it is `role="alertdialog"`, described by its message. `busy`, `busyLabel` and `error` keep it open while its action runs or when it fails.
- **TabBar.** Five tabs: Today, Trends, Meds, Spoons, Visits. Outline icons at 24. Active: `accent` and 700. Inactive: `ink2`. Profile is not a tab; it opens from the initials button on Today.
- **Sidebar (web).** Wordmark at top, the same five destinations with full names, the user at the bottom. Active row: `accentSoft` fill, `accentSoftInk` text.
- **Status text.** "Taken" is a `success` tick plus `successInk` text. "Due now" and "Later" are `ink2`. Low supply is `caution` at 600.

### Platform-only props

The components have the same names and props on both platforms. These are the
deliberate exceptions, each because one platform has no equivalent:

- `Screen` (mobile): `scrollRef`, `onScroll` and `refreshControl` reach the
  ScrollView, for first-visit tips and pull to refresh; `footer` pins a footer
  above the safe area and keeps it clear of the keyboard. The web page scrolls
  as a document and pins nothing.
- `Button` (mobile): `accessibilityRole`, for a button that opens a link.
  The web renders a real `<a>` instead.
- `ListRow` (web): `href`, a row that is a link, and `newTab` to open it in a new
  tab. Mobile navigates with `onPress`.
- `PickerRow` (mobile): a date or time row. The web uses `InputRow` with
  `type="date"` or `type="time"`.
- `SwitchRow` (mobile): `onPress`, so the words open the system settings when the
  switch can't be turned on from inside the app.
- `ConfirmDialog` (mobile): `scrimCancels={false}`, for the notification question,
  which is asked once: a stray tap must not answer it.
- `Screen` (web): `maxWidth`, 640 on Profile, Support and What's new. A phone is narrower.
- `ListRow`: `expanded`, for a row that opens content beneath it (Calendar on Visits). It tells a screen reader whether that content is showing.
- `OptionList` (web): `onPreview`, so arrow keys move the choice without
  committing it. Mobile has no arrow keys.
- `useModal` (web only): the focus trap, Escape and focus return behind
  `Sheet` and `ConfirmDialog`. Mobile gets these from the native `Modal`.

## Voice in the interface

- Screen titles are one word where possible.
- Buttons say what happens: "Check in", "Taken", "Skip", "Prepare", "Add what happened".
- Comparisons use words next to the number: "a little better", "about the same", "a little lower".
- Every pattern card ends with its sample counts in `caption` size, and the list ends with "Patterns from your own check-ins, not medical advice."

## Voice

There is no mascot. The app speaks plainly, with no narrator: never "I", "me" or "my" from the app. It is still warm and brief, never salesy, never guilt-driven. A label that is the user's own words ("My doctors", "Remind me before I run out") is theirs, not the app's.

**Announcement card.** On Today, one at a time: a Card with the overline "What's new" in `accent`, the title in `cardTitle`, the body in `secondary` `ink3`, and a 44px dismiss button. Dismissing it only clears Today.

**What's new.** Opened from Profile, on the wash: every past update as a Card, with its date in `caption` `ink2` above the title and body.

## The front door keeps the original brand

Log in, register, forgot password, reset password and verify email keep the design they have today:

- Lavender gradient `#7C6BAE` → `#9B8EC4` → `#C4A8C0`.
- The Chronically wordmark: the logo mark as the C, then "hronically" in Playfair Display 500.
- The tagline "your daily companion for the chronic life."
- White inputs, a white button with `#7C6BAE` bold text.
- Lato for body text.

No panels: on the signed-out screens, content sits directly on the gradient, with nothing behind it. Fields are solid white with a `#5E5A6B` placeholder. Links are always underlined. Privacy, terms and delete account hold long text, so there the gradient and wordmark are a page header and the text is ink `#1C1B22` on plain white, with links in `#4A3B85`.

**Text on the gradient is white by the owner's decision.** It does not meet 4.5:1 everywhere, so keep it large, 600 or heavier, and never smaller than 15, with the soft shadow `rgba(40,28,72,0.35)` 0/1/3. Errors are white too, so a warning glyph marks them. This exception is for these screens only. The contrast of each text at the furthest, lightest point it reaches, on the smallest and largest screens:

| Text | Phone size | 320×568 | 440×956 | Web size | 320×568 | 2560×1440 |
|---|---|---|---|---|---|---|
| Landing tagline | 15 | 3.15 | 3.12 | 15 | 3.01 | 3.07 |
| Landing legal line | 15 | 2.19 | 2.24 | 15 | 2.23 | 2.43 |
| Tagline | 15 | 3.19 | 3.12 | 15 | 3.04 | 3.07 |
| Form title | 20 | 3.19 | 3.16 | 20 | 3.00 | 3.06 |
| Helper text | 15 | 2.72 | 2.87 | 15 | 2.86 | 3.03 |
| Confirmation title | 28 | 2.93 | 3.00 | – | – | – |
| Error | 15 | 2.38 | 2.76 | 15 | 2.63 | 2.94 |
| Resend line | 15 | 2.50 | 2.79 | 15 | 2.87 | 3.03 |
| Links | 15 | 2.22 | 2.44 | 15 | 2.44 | 2.85 |
| Legal line | 15 | 2.33 | 2.50 | 15 | 2.28 | 2.79 |

`.github/scripts/check-contrast.mjs` fails if any of these gets worse. It knows where text sits only from the places written in it, so measure again when text moves.

These screens do not use the tokens above, and neither do the public web pages (landing, privacy, terms, delete account) or the printed report: they keep the original brand permanently. `.github/scripts/check-in-app-style.mjs` lists the files and fails if the original style appears in any other.

## Dark mode

Every token has a dark value and components read colours only through the theme, so the scheme is one switch: `mobile/theme/scheme.jsx` and `client/src/theme/scheme.js`.

- **The choice.** Profile, Appearance, Theme: Match device (the default), Light or Dark. It applies at once and is kept on the device, never on the account, so it survives signing out and is separate on each device. It is read before the first screen is drawn, so nothing flashes.
- **What never follows it.** The auth screens, the public web pages and the printed report look the same in both. On mobile the status bar and keyboard stay light around the auth screens as well.
- **What the system draws.** Date wheels, keyboards and switches are given the scheme; alerts and Android's date dialogs follow the app's own appearance, set in `SystemChrome`. On the web, `color-scheme` on `.ui` covers scrollbars, selects and date fields, and the browser's bar takes `bg`.
- **Depth.** Dark relies on `card` against `bg`, and on `line`. There are no shadows or glows.
- **Reading a colour in JavaScript** on the web (a chart) needs `useScheme()`, so it redraws on a change. Everything else uses the CSS variables and needs nothing.

