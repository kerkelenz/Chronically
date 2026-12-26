// How redesigned mobile screens read the design tokens (docs/DESIGN.md).
// Components take every colour from here, never from a hex value.
import { colors, metricColors, type, space, radius, size } from "./tokens";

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
  return { c: colors[scheme], m: metricColors[scheme], type, space, radius, size, scheme };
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
