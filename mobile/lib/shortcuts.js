// "Check in" and "Log a dose", reached from outside the app: the home-screen
// widgets and the menu on a long-pressed app icon. Both only ask for a place in
// the app here; ShortcutRouter (app/_layout.jsx) decides when it's safe to go.
import { useSyncExternalStore } from "react";
import * as QuickActions from "expo-quick-actions";
import { Platform } from "react-native";

export const SHORTCUTS = ["checkin", "dose"];

let pending = null;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

export function requestShortcut(name) {
  if (!SHORTCUTS.includes(name)) return;
  pending = name;
  emit();
}

export function clearShortcut() {
  if (pending === null) return;
  pending = null;
  emit();
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const getPending = () => pending;

export function usePendingShortcut() {
  return useSyncExternalStore(subscribe, getPending, getPending);
}

/** "chronically://quick/checkin" → "checkin"; null for every other link. */
export function shortcutFromUrl(url) {
  const m = /^(?:[a-z][a-z0-9+.-]*:\/\/)?\/?quick\/([a-z]+)\/?(?:[?#].*)?$/i.exec(String(url || ""));
  const name = m?.[1]?.toLowerCase();
  return SHORTCUTS.includes(name) ? name : null;
}

/**
 * What to do with a pending shortcut: "wait", "drop", or where to go. Anything
 * half-finished comes first — an open form or a check-in in progress is never
 * thrown away by a tap on the home screen.
 */
export function resolveShortcut(name, { loading, signedIn, segment, overlays, settled }) {
  if (!name) return "wait";
  if (loading) return "wait";
  if (!signedIn) return "drop"; // the sign-in screen is what they see instead
  if (segment === "(auth)" || segment === undefined) return "wait";
  if (segment === "checkin") return name === "checkin" ? "drop" : "wait"; // already there
  if (overlays > 0 || !settled) return "wait";
  return name === "checkin"
    ? { pathname: "/(tabs)", params: { quick: "checkin" } }
    : { pathname: "/(tabs)/medications" };
}

/** The long-press menu. Offered only while signed in; neither works otherwise. */
export function syncQuickActions(signedIn) {
  const ios = Platform.OS === "ios";
  const items = signedIn
    ? [
        { id: "checkin", title: "Check in", icon: ios ? "symbol:heart" : "shortcut_checkin" },
        { id: "dose", title: "Log a dose", icon: ios ? "symbol:pills" : "shortcut_dose" },
      ]
    : [];
  try {
    Promise.resolve(QuickActions.setItems(items)).catch(() => {});
  } catch {
    // this launcher has no long-press menu
  }
}

let launchUsed = false;

/** The menu action that launched the app, once; it never clears by itself. */
export function takeLaunchAction() {
  if (launchUsed) return null;
  launchUsed = true;
  const id = QuickActions.initial?.id;
  return SHORTCUTS.includes(id) ? id : null;
}

/** Calls back for each menu action chosen while the app is running. */
export function listenForQuickActions(fn) {
  return QuickActions.addListener((action) => { if (action?.id) fn(action.id); });
}
