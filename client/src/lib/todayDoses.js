// Today's scheduled doses and logging one as taken — the one implementation,
// used by the Medications page's checklist and by Today. Missed doses are
// worked out here at read time (a slot with no log); they are never written.
import axios from "axios";
import { track } from "./analytics";
import { resolvePattern, expectedDosesOn } from "../utils/medicationHelpers";

const API = () => import.meta.env.VITE_API_URL;

/** The medication list and the logs for a date range, in one round trip. */
export async function fetchMedsAndLogs({ token, startDate, endDate }) {
  const headers = { Authorization: `Bearer ${token}` };
  const [medsRes, logsRes] = await Promise.all([
    axios.get(`${API()}/api/medications`, { headers }),
    axios.get(`${API()}/api/medications/logs?startDate=${startDate}&endDate=${endDate}`, { headers }),
  ]);
  return { medications: medsRes.data.medications, logs: logsRes.data.logs };
}

/**
 * One entry per expected dose today for each active, scheduled (not as-needed)
 * medication: { med, slot, doseKey, log }. `log` is today's taken or skipped
 * log for that slot, if any. Sorted by time, "anytime" last.
 */
export function buildTodayDoses(medications, logs, today) {
  const todayLogs = (logs || []).filter((l) => l.date === today);
  const scheduled = (medications || []).filter((m) => m.active && resolvePattern(m).kind !== "as_needed");
  const doses = [];
  scheduled.forEach((med) => {
    expectedDosesOn(med, today).forEach((slot) => {
      const doseKey = `${med.id}-${slot || "anytime"}`;
      const log = todayLogs.find((l) => l.medicationId === med.id && l.scheduledTime === slot);
      doses.push({ med, slot, doseKey, log });
    });
  });
  doses.sort((a, b) => (a.slot || "99:99").localeCompare(b.slot || "99:99"));
  return doses;
}

/**
 * Logs `dose` as taken now. Resolves with the response, whose `log` is the new
 * row and whose `medication` (from newer servers) carries the recomputed supply.
 */
export async function logTakenDose({ token, dose, today }) {
  const { med, slot } = dose;
  const res = await axios.post(
    `${API()}/api/medications/logs`,
    { medicationId: med.id, date: today, scheduledTime: slot, takenAt: new Date().toISOString(), status: "taken" },
    { headers: { Authorization: `Bearer ${token}` } },
  );
  track("medication_logged", { status: "taken" });
  return res;
}
