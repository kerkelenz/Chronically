import { useSyncExternalStore } from "react";

/** Whether a media query matches now, following changes (resizes, rotation). */
export function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === "undefined" || !window.matchMedia) return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener?.("change", onChange);
      return () => mql.removeEventListener?.("change", onChange);
    },
    () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(query).matches : false),
    () => false,
  );
}

/** Whether the window is wide enough for the sidebar; below it, the tab bar. */
export const useHasSidebar = () => useMediaQuery("(min-width: 768px)");
