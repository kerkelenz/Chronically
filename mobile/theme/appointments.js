// The words and the sorting behind the Visits screen: dates, how soon, which
// appointments are coming up and which are past. No colours, no platform code;
// client/src/lib/appointments.js is the same file.

const DAY_MS = 86400000;
const pad = (n) => String(n).padStart(2, "0");
const midnight = (val) => { const d = new Date(val); d.setHours(0, 0, 0, 0); return d; };

export const WEEKDAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"];

/** "Jan 14, 2026" */
export const formatApptDate = (val) =>
  val ? new Date(val).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";

/** "9:30 AM", in the device's own 12 or 24 hour style */
export const formatApptTime = (val) =>
  val ? new Date(val).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";

/** "Wednesday, January 14, 2026" */
export const formatApptLongDate = (val) =>
  new Date(val).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });

/** "Jan 14" */
export const formatApptShortDate = (val) =>
  new Date(val).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export const weekdayName = (val, style = "long") => new Date(val).toLocaleDateString("en-US", { weekday: style });

/** The local calendar date, "YYYY-MM-DD"; "" for nothing. */
export const toDateOnly = (val) => {
  if (!val) return "";
  const d = new Date(val);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** The local wall time, "HH:mm"; "" for nothing. */
export const toTimeOnly = (val) => {
  if (!val) return "";
  const d = new Date(val);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** "YYYY-MM-DD" at local noon, the safe hour to read a calendar date from. */
export const atNoon = (ymd) => new Date(`${ymd}T12:00:00`);

/** "Today", "Tomorrow", "In 3 days", "In 2 weeks", "In 3 months". */
export function howSoon(val, now = new Date()) {
  // rounded, so a clock change between the two midnights can't lose a day
  const days = Math.round((midnight(val) - midnight(now)) / DAY_MS);
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 14) return `In ${days} days`;
  if (days < 63) return `In ${Math.floor(days / 7)} weeks`;
  return `In ${Math.round(days / 30.44)} months`;
}

/**
 * Coming up: still "upcoming" and today or later, soonest first. Past:
 * everything else, newest first — which includes one still marked upcoming
 * whose day has gone by, waiting to hear how it went.
 */
export function splitAppointments(appointments, now = new Date()) {
  const today = midnight(now);
  const isComing = (a) => a.status === "upcoming" && new Date(a.date) >= today;
  return {
    upcoming: appointments.filter(isComing).sort((a, b) => new Date(a.date) - new Date(b.date)),
    past: appointments.filter((a) => !isComing(a)).sort((a, b) => new Date(b.date) - new Date(a.date)),
  };
}

/** A past appointment still waiting to hear whether it happened, or how it went. */
export const awaitsOutcome = (a) => a.status === "upcoming" || (a.status === "completed" && !a.notesAfter);

export const firstLine = (text) =>
  String(text || "").split(/\r?\n/).map((l) => l.trim()).find((l) => l !== "") || "";

/** "Rheumatology · 10:30 AM", or just whichever there is. */
export const joinParts = (...parts) => parts.filter(Boolean).join(" · ");

export const appointmentCount = (n) => (n === 0 ? "no appointments" : `${n} ${n === 1 ? "appointment" : "appointments"}`);

/** A month's days, Sunday first, padded with nulls so every week has seven. */
export function monthWeeks(year, month) {
  const cells = Array(new Date(year, month, 1).getDay()).fill(null);
  const days = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= days; d++) cells.push(`${year}-${pad(month + 1)}-${pad(d)}`);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** What the add and edit form holds: the date and the time as two fields. */
export const EMPTY_APPT_FORM = {
  doctorName: "", specialty: "", day: "", time: "", location: "",
  reason: "", notesBefore: "", notesAfter: "", followUpDate: "", status: "upcoming",
};

export const apptToForm = (a) => ({
  doctorName: a.doctorName || "",
  specialty: a.specialty || "",
  day: toDateOnly(a.date),
  time: toTimeOnly(a.date),
  location: a.location || "",
  reason: a.reason || "",
  notesBefore: a.notesBefore || "",
  notesAfter: a.notesAfter || "",
  followUpDate: toDateOnly(a.followUpDate),
  status: a.status || "upcoming",
});

export const formComplete = (f) => !!f.doctorName.trim() && !!f.day && !!f.time;

/** The request body the form has always sent. */
export function formToPayload({ day, time, ...rest }) {
  return {
    ...rest,
    date: new Date(`${day}T${time}`).toISOString(),
    followUpDate: rest.followUpDate ? atNoon(rest.followUpDate).toISOString() : null,
  };
}
