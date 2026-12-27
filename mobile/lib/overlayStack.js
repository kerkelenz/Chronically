// How many kit sheets and dialogs are open right now. Sheet and
// ConfirmDialog count themselves in while visible; first-visit tips never
// start while anything is open, so a tip can't land on top of a sheet. One
// rule in the kit instead of a flag on every screen. Web twin:
// client/src/lib/overlayStack.js.
import { useEffect, useSyncExternalStore } from "react";

let count = 0;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

export function openOverlay() {
  count += 1;
  emit();
  let open = true;
  return () => {
    if (!open) return;
    open = false;
    count = Math.max(0, count - 1);
    emit();
  };
}

// Touches on a kit Screen, reported by the Screen itself.
const touchListeners = new Set();

export function noteScreenTouch() {
  [...touchListeners].forEach((fn) => fn());
}

export function subscribeScreenTouch(fn) {
  touchListeners.add(fn);
  return () => { touchListeners.delete(fn); };
}

/**
 * Counts in something the system draws over the app (the share sheet, an
 * alert). Those don't always say when they close: on iOS a share sheet that is
 * dismissed never resolves. So this ends when the returned function is called
 * or at the next touch on a screen, which only happens once it is gone.
 */
export function openSystemOverlay() {
  const close = openOverlay();
  const done = () => { unsubscribe(); close(); };
  const unsubscribe = subscribeScreenTouch(done);
  return done;
}

export function overlayCount() {
  return count;
}

export function subscribeOverlays(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Counts the calling kit component in while `active`. */
export function useRegisterOverlay(active) {
  useEffect(() => (active ? openOverlay() : undefined), [active]);
}

export function useOverlayCount() {
  return useSyncExternalStore(subscribeOverlays, overlayCount, overlayCount);
}
