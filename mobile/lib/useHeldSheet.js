import { useState } from "react";

/**
 * For a sheet that only exists while something is selected. Removing a native
 * sheet from the tree doesn't close it on iOS: it leaves a dead picture of
 * itself on screen. So keep it mounted, with its last value, and let `visible`
 * close it. Each opening gets a new `key`, so the sheet still starts fresh.
 *
 *   const history = useHeldSheet(historyFor);
 *   {history.value ? <Sheet key={history.key} visible={history.visible} … /> : null}
 */
export function useHeldSheet(current) {
  const open = !!current;
  const [held, setHeld] = useState({ value: current || null, key: 0, open });
  const next = {
    value: current || held.value,
    key: open && !held.open ? held.key + 1 : held.key,
    open,
  };
  if (next.value !== held.value || next.open !== held.open) setHeld(next);
  return { key: next.key, value: next.value, visible: open };
}
