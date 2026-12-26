// What the Today screen shows about recent check-ins. Pure functions, no
// imports, so both platforms run exactly the same rules.
//
// Paired: this file and client/src/utils/todayHelpers.js are byte-identical
// (CLAUDE.md, Invariants).
//
// A check-in carries `date` (the local day it belongs to, YYYY-MM-DD),
// `createdAt` (when it was saved) and one `<metric>Level` per metric, 1–5 with
// 5 = best, or null when it wasn't asked or was skipped. Null is never a zero:
// it is left out of every average and shown as "—".

export const TODAY_METRICS = ["pain", "mood", "energy", "anxiety", "appetite", "sleep"];

// the order a check-in row names its answers in: mood first, as the check-in asks it
export const SUMMARY_ORDER = ["mood", "pain", "energy", "anxiety", "appetite", "sleep"];

const levelOf = (checkIn, metric) => {
  const v = checkIn?.[`${metric}Level`];
  return typeof v === "number" ? v : null;
};

const newestFirst = (checkIns) =>
  [...(checkIns || [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

// YYYY-MM-DD → the YYYY-MM-DD `days` earlier, by calendar day (no DST drift)
function shiftYmd(ymd, days) {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d - days));
  return t.toISOString().slice(0, 10);
}

/**
 * The latest check-in and its value for each metric. `isToday` says whether it
 * belongs to `todayYmd`; values are null where the metric was skipped.
 */
export function latestValues(checkIns, todayYmd) {
  const latest = newestFirst(checkIns).find((c) => !todayYmd || c.date <= todayYmd) ?? null;
  const values = {};
  for (const metric of TODAY_METRICS) values[metric] = latest ? levelOf(latest, metric) : null;
  return { checkIn: latest, isToday: !!latest && latest.date === todayYmd, values };
}

/**
 * Which metric tiles Today shows, in TODAY_METRICS order. Pain is left out for
 * a mind-only tracking focus ("mental") unless the latest check-in answered it
 * anyway; sleep appears once it has ever been answered (it is asked only on a
 * day's first check-in).
 */
export function todayTiles(checkIns, todayYmd, trackingMode) {
  const { values } = latestValues(checkIns, todayYmd);
  const everSlept = (checkIns || []).some((c) => levelOf(c, "sleep") != null);
  return TODAY_METRICS.filter((m) => {
    if (m === "pain") return trackingMode !== "mental" || values.pain != null;
    if (m === "sleep") return everSlept;
    return true;
  });
}

/**
 * For each metric, seven numbers or nulls: the average of that day's answered
 * check-ins for each of the last 7 local days, oldest first, ending today. A
 * day with no answer is null — never 0, which would read as the worst level.
 */
export function weekSeries(checkIns, todayYmd) {
  const days = Array.from({ length: 7 }, (_, i) => shiftYmd(todayYmd, 6 - i));
  const out = {};
  for (const metric of TODAY_METRICS) {
    out[metric] = days.map((ymd) => {
      const answered = (checkIns || [])
        .filter((c) => c.date === ymd)
        .map((c) => levelOf(c, metric))
        .filter((v) => v != null);
      return answered.length ? answered.reduce((a, b) => a + b, 0) / answered.length : null;
    });
  }
  return out;
}

/** The part of the day a time falls in: 0–4 night, 5–11 morning, 12–16 afternoon, 17–23 evening. */
function partOf(date) {
  const h = new Date(date).getHours();
  if (h < 5) return "night";
  if (h < 12) return "morning";
  if (h < 17) return "afternoon";
  return "evening";
}

/** The section title for a check-in made today: "This morning" … "Last night". */
export function daypartLabel(date) {
  const part = partOf(date);
  return part === "night" ? "Last night" : `This ${part}`;
}

/**
 * When an older latest check-in was made, for the line under "Latest":
 * "From yesterday evening.", "From Tuesday morning." within the week,
 * otherwise "From Dec 20.".
 */
export function latestFromLabel(checkIn, todayYmd) {
  if (!checkIn) return "";
  const part = partOf(checkIn.createdAt);
  if (checkIn.date === shiftYmd(todayYmd, 1)) return `From yesterday ${part}.`;
  const [y, m, d] = checkIn.date.split("-").map(Number);
  const day = new Date(y, m - 1, d, 12);
  if (checkIn.date >= shiftYmd(todayYmd, 6)) {
    return `From ${day.toLocaleDateString("en-US", { weekday: "long" })} ${part}.`;
  }
  return `From ${day.toLocaleDateString("en-US", { month: "short", day: "numeric" })}.`;
}

/**
 * A short line for a check-in row, from the label words: "Mood good, pain
 * light, energy low". `labels` is METRIC_LABELS; `metrics` the tracked metrics
 * in display order. Skipped metrics are left out; at most `max` are named. A
 * check-in with a note says so (", with a note"); the note itself is not shown.
 */
export function checkInSummary(checkIn, labels, metrics = SUMMARY_ORDER, max = 3) {
  const parts = [];
  for (const metric of metrics) {
    const v = levelOf(checkIn, metric);
    const word = v == null ? null : labels?.[metric]?.[v];
    if (word) parts.push(`${metric} ${word.toLowerCase()}`);
    if (parts.length === max) break;
  }
  if (checkIn?.note && String(checkIn.note).trim()) parts.push("with a note");
  if (!parts.length) return "No answers";
  const line = parts.join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}
