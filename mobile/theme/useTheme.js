// How the app's screens read the design tokens (docs/DESIGN.md).
// Components take every colour from here, never from a hex value.
import { badge, colors, metricColors, type, space, radius, size, wash } from "./tokens";

/**
 * The scheme the app renders in. Light only until dark mode ships (DESIGN.md,
 * Dark mode). Following the system setting is this one line:
 *   const scheme = useColorScheme() === "dark" ? "dark" : "light";
 * with `useColorScheme` imported from react-native.
 */
function useScheme() {
  return "light";
}

export function useTheme() {
  const scheme = useScheme();
  return { c: colors[scheme], m: metricColors[scheme], b: badge[scheme], type, space, radius, size, wash, scheme };
}

/** A hex token at an alpha, as rgba(): so no colour is ever written by hand. */
export function withAlpha(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/**
 * The wash's two gradients for expo-linear-gradient: the brand stops at the
 * wash angle (CSS convention, 0 = up, 90 = right), and the veil of `bg` that
 * thickens until the gradient is gone. `extra` is height added above the
 * wash (the status bar), so the veil's stops keep their distance from the top.
 */
export function washLayers(scheme, extra = 0) {
  const rad = (wash.angle * Math.PI) / 180;
  const dx = Math.sin(rad) / 2;
  const dy = -Math.cos(rad) / 2;
  const total = wash.height + extra;
  const bg = colors[scheme].bg;
  return {
    height: total,
    stops: {
      colors: wash.stops,
      locations: wash.stopAt,
      start: { x: 0.5 - dx, y: 0.5 - dy },
      end: { x: 0.5 + dx, y: 0.5 + dy },
    },
    veil: {
      colors: wash.veil[scheme].map((v) => withAlpha(bg, v.alpha)),
      locations: wash.veil[scheme].map((v) => Math.min(1, (v.at + (v.at === 0 ? 0 : extra)) / total)),
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
    },
  };
}

/**
 * A React Native text style for one row of the Type table. Tracking is stored
 * in em, so it becomes points here (em × size). No fontFamily: the system font
 * is the default, and font scaling stays on so rows grow with the text size.
 */
export function textStyle(name, { active = false } = {}) {
  const t = type[name];
  if (!t) throw new Error(`no type style "${name}"`);
  const weight = active && t.activeWeight ? t.activeWeight : t.weight;
  return {
    fontSize: t.size,
    lineHeight: t.line,
    fontWeight: String(weight),
    letterSpacing: t.tracking * t.size,
    ...(t.uppercase ? { textTransform: "uppercase" } : null),
  };
}
