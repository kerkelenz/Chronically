// How one of today's scheduled doses reads on the Medications screen. Pure
// functions, no imports, so both platforms say exactly the same thing.
//
// Paired: this file and client/src/utils/doseDisplay.js are byte-identical
// (CLAUDE.md, Invariants).
//
// A dose stays answerable all day. Up to an hour past its time it is "Due now";
// after that the due card calls it "Earlier today", and four hours past its
// time a row still unanswered reads "Not logged" — computed from the schedule
// at read time, never stored, never a warning. Any row can still be answered.

export const DUE_NOW_MINUTES = 60;
export const NOT_LOGGED_AFTER_MINUTES = 4 * 60;

// what one dose is, in the form's own unit: "1 pill", "2 patches"
const UNIT_WORDS = {
  pill: ["pill", "pills"],
  injection: ["injection", "injections"],
  infusion: ["infusion", "infusions"],
  supplement: ["supplement", "supplements"],
  sublingual: ["tablet", "tablets"],
  topical: ["application", "applications"],
  patch: ["patch", "patches"],
  gummy: ["gummy", "gummies"],
  drops: ["drop", "drops"],
};

/** "1 pill", "2 drops": the medication's stored units per dose, in its form's word. */
export function doseAmount(med) {
  const n = Number(med?.unitsPerDose) || 1;
  const [one, many] = UNIT_WORDS[med?.type] || ["dose", "doses"];
  return `${n} ${n === 1 ? one : many}`;
}

/** "HH:MM" → minutes since midnight. */
export function minutesOf(slot) {
  const [h, m] = String(slot).split(":").map(Number);
  return h * 60 + m;
}

/**
 * taken | skipped | due | later | missed, for one of today's scheduled doses
 * ({ slot, log }) at `nowMinutes` past local midnight. A dose with no set time
 * is due all day and is never "missed".
 */
export function doseState(dose, nowMinutes) {
  if (dose?.log?.status === "taken") return "taken";
  if (dose?.log) return "skipped";
  if (!dose?.slot) return "due";
  const since = nowMinutes - minutesOf(dose.slot);
  if (since < 0) return "later";
  return since >= NOT_LOGGED_AFTER_MINUTES ? "missed" : "due";
}

/** The due card's overline: "Due now", or "Earlier today" once past the hour. */
export function dueOverline(dose, nowMinutes) {
  if (!dose?.slot) return "Due now";
  return nowMinutes - minutesOf(dose.slot) > DUE_NOW_MINUTES ? "Earlier today" : "Due now";
}
