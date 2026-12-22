import { requestShortcut, shortcutFromUrl } from "../lib/shortcuts";

/**
 * Every link that opens the app passes through here first. Widget links aren't
 * screens: note what was asked for and let ShortcutRouter open it once the
 * session has loaded. Everything else goes to the router untouched.
 */
export function redirectSystemPath({ path, initial }) {
  const shortcut = shortcutFromUrl(path);
  if (!shortcut) return path;
  requestShortcut(shortcut);
  // a cold start still needs somewhere to begin; a running app stays put
  return initial ? "/" : null;
}
