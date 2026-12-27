// How the web app exposes the design tokens (docs/DESIGN.md): every colour
// metric and badge colour becomes a CSS custom property on <html>, so components
// write var(--c-ink2), var(--m-pain) or var(--b-lock) and never a hex value.
import { badge, colors, metricColors, type, wash } from "./tokens";

/** A hex token at an alpha, as rgba(): so no colour is ever written by hand. */
export function withAlpha(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** The wash as two CSS gradients, from the tokens: the veil over the brand stops. */
export function washCss(scheme = "light") {
  const bg = colors[scheme].bg;
  const veil = wash.veil[scheme].map((v) => `${withAlpha(bg, v.alpha)} ${v.at}px`).join(", ");
  const stops = wash.stops.map((s, i) => `${s} ${wash.stopAt[i] * 100}%`).join(", ");
  return {
    veil: `linear-gradient(180deg, ${veil})`,
    stops: `linear-gradient(${wash.angle}deg, ${stops})`,
    height: `${wash.height}px`,
  };
}

export function applyTheme(scheme = "light", root = document.documentElement) {
  for (const [name, value] of Object.entries(colors[scheme])) {
    root.style.setProperty(`--c-${name}`, value);
  }
  for (const [name, value] of Object.entries(metricColors[scheme])) {
    root.style.setProperty(`--m-${name}`, value);
  }
  for (const [name, value] of Object.entries(badge[scheme])) {
    root.style.setProperty(`--b-${name}`, value);
  }
  const w = washCss(scheme);
  root.style.setProperty("--wash-veil", w.veil);
  root.style.setProperty("--wash-stops", w.stops);
  root.style.setProperty("--wash-height", w.height);
  root.dataset.scheme = scheme;
}

/** `var(--c-<token>)`, for inline styles. */
export const c = (token) => `var(--c-${token})`;
/** `var(--m-<metric>)`, for inline styles. */
export const m = (metric) => `var(--m-${metric})`;
/** `var(--b-<badge token>)`, for the badge drawings. */
export const b = (token) => `var(--b-${token})`;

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
