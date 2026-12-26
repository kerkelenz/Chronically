// How the web app exposes the design tokens (docs/DESIGN.md): every colour
// and metric colour becomes a CSS custom property on <html>, so components
// write var(--c-ink2) or var(--m-pain) and never a hex value.
import { colors, metricColors, type } from "./tokens";

export function applyTheme(scheme = "light", root = document.documentElement) {
  for (const [name, value] of Object.entries(colors[scheme])) {
    root.style.setProperty(`--c-${name}`, value);
  }
  for (const [name, value] of Object.entries(metricColors[scheme])) {
    root.style.setProperty(`--m-${name}`, value);
  }
  root.dataset.scheme = scheme;
}

/** `var(--c-<token>)`, for inline styles. */
export const c = (token) => `var(--c-${token})`;
/** `var(--m-<metric>)`, for inline styles. */
export const m = (metric) => `var(--m-${metric})`;

/**
 * An inline style for one row of the Type table. Tracking is in em, which CSS
 * takes as is.
 */
export function textStyle(name, { active = false } = {}) {
  const t = type[name];
  if (!t) throw new Error(`no type style "${name}"`);
  const weight = active && t.activeWeight ? t.activeWeight : t.weight;
  return {
    fontSize: t.size,
    lineHeight: `${t.line}px`,
    fontWeight: weight,
    letterSpacing: t.tracking ? `${t.tracking}em` : undefined,
    textTransform: t.uppercase ? "uppercase" : undefined,
  };
}
