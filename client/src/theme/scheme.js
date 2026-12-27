// Which scheme the app renders in: the choice made in Profile, or the device's
// own setting. The choice is kept in this browser only, never on the account.
// The mobile twin is mobile/theme/scheme.jsx.
import { useSyncExternalStore } from "react";
import { applyTheme } from "./applyTheme";

const KEY = "chronically_theme";

export const THEME_OPTIONS = [
  { value: "system", label: "Match device", sublabel: "Follows your device's setting" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];
export const themeLabel = (setting) => (THEME_OPTIONS.find((o) => o.value === setting) || THEME_OPTIONS[0]).label;

let setting = "system";
let scheme = "light";
let media = null;
const listeners = new Set();

// storage can throw (blocked cookies, private windows): then the choice simply
// lasts as long as the page
function read() {
  try {
    const stored = window.localStorage.getItem(KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

// the variables change before anyone re-renders, so a chart that reads the
// scheme from the page reads the new one
function apply() {
  const next = setting === "system" ? (media?.matches ? "dark" : "light") : setting;
  if (next !== scheme || document.documentElement.dataset.scheme !== next) applyTheme(next);
  scheme = next;
  listeners.forEach((tell) => tell());
}

const onDevice = () => { if (setting === "system") apply(); };

/** Before the first render (main.jsx), so the page never flashes the other scheme. */
export function initScheme() {
  media?.removeEventListener?.("change", onDevice);
  media = window.matchMedia?.("(prefers-color-scheme: dark)") ?? null;
  media?.addEventListener?.("change", onDevice);
  setting = read();
  apply();
}

export function setThemeSetting(next) {
  setting = next;
  try {
    window.localStorage.setItem(KEY, next);
  } catch {
    // not kept, but still applied
  }
  apply();
}

const subscribe = (tell) => {
  listeners.add(tell);
  return () => listeners.delete(tell);
};

/** "system", "light" or "dark": what was chosen. */
export const useThemeSetting = () => useSyncExternalStore(subscribe, () => setting);

/** "light" or "dark": what is showing. Only for what can't read a CSS variable. */
export const useScheme = () => useSyncExternalStore(subscribe, () => scheme);
