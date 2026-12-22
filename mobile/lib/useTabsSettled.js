import { useEffect, useState } from "react";
import { useSegments } from "expo-router";

const TICK = 100;
const QUIET_TICKS = 7; // this many on-time ticks in a row
const GIVE_UP_MS = 10000;

/**
 * Calls back once timers are running on time again, which means the app has
 * caught up with anything queued behind a busy start. A fixed delay is either
 * too short for an old phone or needlessly slow on a new one. Returns a cancel.
 */
export function whenQuiet(fn, now = Date.now) {
  const began = now();
  let last = began;
  let quiet = 0;
  const id = setInterval(() => {
    const t = now();
    quiet = t - last < TICK * 2 ? quiet + 1 : 0;
    last = t;
    if (quiet >= QUIET_TICKS || t - began >= GIVE_UP_MS) {
      clearInterval(id);
      fn();
    }
  }, TICK);
  return () => clearInterval(id);
}

/**
 * True once it's safe to switch tabs from code.
 *
 * Android's native bar announces its selected tab each time it comes on screen:
 * at launch, and when a check-in closes over it. Change tab before that message
 * lands and it arrives late, undoing the change — the screen flashes past and
 * the person is back on Home. So let things go quiet first.
 */
export function useTabsSettled() {
  const segment = useSegments()[0];
  const [settled, setSettled] = useState(null);
  useEffect(() => {
    if (segment === "(tabs)") return whenQuiet(() => setSettled(segment));
    const t = setTimeout(() => setSettled(segment), 0);
    return () => clearTimeout(t);
  }, [segment]);
  return segment !== undefined && settled === segment;
}
