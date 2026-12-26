// Today's scheduled doses and how one is logged as taken. The one
// implementation, shared by Medications and Today, so the two screens can
// never disagree about what is due or how a dose is recorded.
//
// Missed doses are computed from the schedule at read time and never written
// (CLAUDE.md, Invariants): a dose with no log is simply not logged yet.
import api from "./api";
import { track } from "./analytics";
import { resolvePattern, expectedDosesOn } from "../theme/medications";

// Morning < 12:00 · Afternoon 12:00–16:59 · Evening ≥ 17:00 · null = anytime
export function slotGroup(slot) {
  if (!slot) return "anytime";
  const hour = Number(slot.split(":")[0]);
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

/**
 * Every scheduled dose expected on `today` from active, non-as-needed
 * medications, each with its log for today if there is one, in time order
 * (anytime doses last). `logs` may span several days; only today's are read.
 */
export function buildTodayDoses(medications, logs, today) {
  const todayLogs = (logs || []).filter((l) => l.date === today);
  const scheduledMeds = (medications || []).filter(
    (m) => m.active && resolvePattern(m).kind !== "as_needed",
  );
  const doses = [];
  scheduledMeds.forEach((med) => {
    expectedDosesOn(med, today).forEach((slot) => {
      const doseKey = `${med.id}-${slot || "anytime"}`;
      const log = todayLogs.find((l) => l.medicationId === med.id && l.scheduledTime === slot);
      doses.push({ med, slot, doseKey, log, group: slotGroup(slot) });
    });
  });
  doses.sort((a, b) => (a.slot || "99:99").localeCompare(b.slot || "99:99"));
  return doses;
}

/** Logs `dose` as taken now. Resolves to the server's response ({ log, medication }). */
export async function logDoseTaken(dose, today) {
  const res = await api.post("/api/medications/logs", {
    medicationId: dose.med.id,
    date: today,
    scheduledTime: dose.slot,
    takenAt: new Date().toISOString(),
    status: "taken",
  });
  track("medication_logged", { status: "taken" });
  return res;
}
