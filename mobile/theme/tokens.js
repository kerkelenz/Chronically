// Design tokens for the 2.0 redesign. Every value comes from docs/DESIGN.md;
// change it there first, then here.
//
// Paired: this file and client/src/theme/tokens.js are byte-identical
// (CLAUDE.md, Invariants). Plain JavaScript, no imports, no platform code —
// each platform reads it through its own theme helper (mobile/theme/useTheme.js,
// client/src/theme/applyTheme.js).

// "Colour tokens" in docs/DESIGN.md. Same names, light and dark.
export const colors = {
  light: {
    bg: "#F4F2F8",
    card: "#FFFFFF",
    ink: "#1C1B22",
    ink2: "#5E5A6B",
    ink3: "#3B3846",
    line: "#E7E3EF",
    accent: "#6A57A5",
    onAccent: "#FFFFFF",
    accentSoft: "#EEEAF7",
    accentSoftInk: "#4A3B85",
    track: "#E4E0EC",
    segment: "#E6E1F0",
    control: "#8D879C",
    destructive: "#5A3A60",
    success: "#0F7B5F",
    successInk: "#0B6B52",
    caution: "#8A4208",
    scrim: "rgba(28,27,34,0.55)",
    onBg2: "#3B3846", // secondary text directly on the background, not in a card
    onBgLink: "#4A3B85", // links and text buttons directly on the background
  },
  dark: {
    bg: "#100E15",
    card: "#1C1926",
    ink: "#F3F1F8",
    ink2: "#A9A4B8",
    ink3: "#D0CCDA",
    line: "#2C2838",
    accent: "#B9AAE8",
    onAccent: "#1C1530",
    accentSoft: "#2A2440",
    accentSoftInk: "#D6CCF5",
    track: "#2C2838",
    segment: "#262233",
    control: "#8D879C",
    destructive: "#D9B8DE",
    success: "#5FD0A8",
    successInk: "#5FD0A8",
    caution: "#F0A860",
    scrim: "rgba(0,0,0,0.6)",
    onBg2: "#D0CCDA",
    onBgLink: "#D6CCF5",
  },
};

// "Metric colours". Keys are the METRIC_LABELS keys in mobile/theme/metrics.js.
export const metricColors = {
  light: {
    pain: "#B45309",
    mood: "#6A57A5",
    energy: "#0F7B5F",
    anxiety: "#1D6FB8",
    appetite: "#0E7490",
    sleep: "#4F46A5",
  },
  dark: {
    pain: "#F0A860",
    mood: "#B9AAE8",
    energy: "#5FD0A8",
    anxiety: "#7DB8EE",
    appetite: "#5CC8DC",
    sleep: "#A5A0F0",
  },
};

// "Badge colours". The achievement badges are illustrations: each tier keeps its
// own hues in both schemes. Ring is the edge and the darkest shade of the fill,
// glow its middle and the halo, light its highlight and the accents, glyph the
// icon. The unearned greys darken in the dark scheme, to sit on `card`.
const badgeTiers = {
  tier1Ring: "#5E8A72",
  tier1Glow: "#8FAF9B",
  tier1Light: "#D6E7DD",
  tier1Glyph: "#2E4A3A",
  tier2Ring: "#9A6FA6",
  tier2Glow: "#C4A8C0",
  tier2Light: "#EAD9E8",
  tier2Glyph: "#5A3A60",
  tier3Ring: "#C99A33",
  tier3Glow: "#E6C156",
  tier3Light: "#F6E9B8",
  tier3Glyph: "#6E5212",
  shine: "#FFFFFF",
};
export const badge = {
  light: {
    ...badgeTiers,
    unearnedLight: "#C9C2D6",
    unearnedDark: "#8A82A0",
    unearnedRing: "#7C7390",
    lock: "#ECE8F2",
  },
  dark: {
    ...badgeTiers,
    unearnedLight: "#5A5468",
    unearnedDark: "#3A3548",
    unearnedRing: "#6E6780",
    lock: "#BDB7CA",
  },
};

// "Type". size and line in px/pt, tracking in em (each platform converts).
// tab has no line height in the table; 13 is chosen so an 11 label sits in a
// row like the others. Its active weight is activeWeight.
export const type = {
  largeTitle: { size: 34, line: 40, weight: 700, tracking: -0.02, uppercase: false },
  title: { size: 30, line: 36, weight: 700, tracking: -0.02, uppercase: false },
  heading: { size: 20, line: 26, weight: 700, tracking: -0.01, uppercase: false },
  cardTitle: { size: 17, line: 22, weight: 700, tracking: 0, uppercase: false },
  body: { size: 16, line: 21, weight: 500, tracking: 0, uppercase: false },
  bodyStrong: { size: 16, line: 21, weight: 600, tracking: 0, uppercase: false },
  secondary: { size: 15, line: 21, weight: 400, tracking: 0, uppercase: false },
  caption: { size: 14, line: 19, weight: 400, tracking: 0, uppercase: false },
  footnote: { size: 13, line: 18, weight: 400, tracking: 0, uppercase: false },
  overline: { size: 13, line: 18, weight: 600, tracking: 0.04, uppercase: true },
  metricValue: { size: 20, line: 24, weight: 700, tracking: -0.01, uppercase: false },
  display: { size: 44, line: 46, weight: 700, tracking: -0.03, uppercase: false },
  tab: { size: 11, line: 13, weight: 500, activeWeight: 700, tracking: 0, uppercase: false },
};

// "Space, shape, size".
export const space = Object.assign([2, 4, 6, 8, 10, 12, 14, 16, 20, 28], {
  screen: 16,
  gap: 14,
  titleTop: 28,
});

export const radius = {
  card: 20,
  tile: 16,
  button: 14,
  footerButton: 16,
  pill: 22,
  chip: 16,
  segment: 12,
  segmentThumb: 9,
  sheet: 24,
  round: 22, // avatar and round icon buttons
};

export const size = {
  row: 50,
  rowTwoLine: 60,
  button: 48,
  footerButton: 52,
  pill: 44,
  touch: 44,
  tabBar: 78,
  segmented: 44,
  iconButton: 44,
  chip: 32,
  radio: 24,
};

// The wash: the brand gradient across the top of a main screen, under a veil of
// the background colour that thickens until the gradient is gone.
export const wash = {
  stops: ["#7C6BAE", "#9B8EC4", "#C4A8C0"], // left to right
  stopAt: [0, 0.55, 1],
  angle: 105, // degrees, CSS convention
  height: 430, // px from the top of the screen
  veil: { // how much of `bg` covers the gradient
    light: [{ at: 0, alpha: 0.42 }, { at: 170, alpha: 0.62 }, { at: 430, alpha: 1 }],
    dark: [{ at: 0, alpha: 0.85 }, { at: 170, alpha: 0.93 }, { at: 430, alpha: 1 }],
  },
  // The darkest and a mid point of the result, for the contrast test: stops[0]
  // under the veil at 0 and at 170 (dark mid computed: blue 31.7 rounds to 0x20).
  sample: {
    light: { top: "#AEA4CD", mid: "#C6BFDC" },
    dark: { top: "#201C2C", mid: "#181520" },
  },
};

// "Measured contrast", as [foregroundToken, backgroundToken, minimum] per theme.
// A token is looked up in colors, then in metricColors. The minimum is the WCAG
// requirement the pair has to meet — 4.5 for text, 3.0 for a shape — not the
// measured value, which the table records. Rows marked "—" for a theme are not
// listed for it; "Lowest metric colour" is every metric colour on card. The
// wash samples are named "washTop" and "washMid" (see wash.sample).
const textPairs = (pairs) => pairs.map(([fg, bg]) => [fg, bg, 4.5]);
const metricsOnCard = ["pain", "mood", "energy", "anxiety", "appetite", "sleep"].map((m) => [m, "card", 4.5]);
// text on the wash: the title (and the logo mark beside it), secondary text and
// links; onBgLink at 3.0 is for a link-coloured shape, such as an icon
const washPairs = [
  ["ink", "washTop", 4.5],
  ["onBg2", "washTop", 4.5],
  ["onBgLink", "washMid", 4.5],
  ["onBgLink", "washTop", 3.0],
];

export const contrastPairs = {
  light: [
    ...textPairs([
      ["ink", "bg"],
      ["ink2", "card"],
      ["ink2", "bg"],
      ["accent", "card"],
      ["accent", "bg"],
      ["onAccent", "accent"],
      ["accent", "accentSoft"],
      ["accentSoftInk", "accentSoft"],
      ["destructive", "card"],
      ["caution", "card"],
    ]),
    ...metricsOnCard,
    ["control", "card", 3.0],
    ...washPairs,
  ],
  dark: [
    ...textPairs([
      ["ink", "card"],
      ["ink2", "card"],
      ["ink2", "bg"],
      ["accent", "card"],
      ["onAccent", "accent"],
      ["accent", "accentSoft"],
      ["accentSoftInk", "accentSoft"],
      ["destructive", "card"],
      ["caution", "card"],
    ]),
    ...metricsOnCard,
    ...washPairs,
  ],
};
