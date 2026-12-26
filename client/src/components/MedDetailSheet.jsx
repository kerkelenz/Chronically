import { Sheet, Card, ListGroup, ListRow, Button } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { space } from "../theme/tokens";
import { resolvePattern, expectedDosesOn, describeSchedule, supplyLine, helpedLine } from "../utils/medicationHelpers";

const p = (name, color, extra) => ({ ...textStyle(name), color: c(color), margin: 0, ...extra });

function ymdToDate(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Each of the last seven days for one medication: what was expected and what
 * was logged. A day with nothing due draws nothing. Missed is computed here at
 * read time (an expected dose with no log), never stored.
 */
function weekDots(med, weekDates, weekLogs) {
  const isPrn = resolvePattern(med).kind === "as_needed";
  const counts = { taken: 0, skipped: 0, notLogged: 0 };
  const days = weekDates.map((day) => {
    const logs = weekLogs.filter((l) => l.medicationId === med.id && l.date === day);
    const taken = logs.filter((l) => l.status === "taken").length;
    const skipped = logs.filter((l) => l.status === "skipped").length;
    if (isPrn) {
      // as-needed: nothing is ever due; a day with a dose taken shows it
      counts.taken += taken;
      return { day, state: taken > 0 ? "taken" : "none" };
    }
    const expected = expectedDosesOn(med, day).length;
    if (expected === 0) return { day, state: "none" };
    const t = Math.min(taken, expected);
    const s = Math.min(skipped, expected - t);
    const n = expected - t - s;
    counts.taken += t;
    counts.skipped += s;
    counts.notLogged += n;
    return { day, state: n > 0 ? "notLogged" : s > 0 ? "skipped" : "taken" };
  });
  return { days, counts };
}

function Dot({ state }) {
  const base = { width: 14, height: 14, borderRadius: 7, boxSizing: "border-box" };
  if (state === "taken") return <span style={{ ...base, background: c("success") }} />;
  if (state === "skipped") return <span style={{ ...base, border: `2px solid ${c("control")}` }} />;
  if (state === "notLogged") return <span style={{ ...base, background: c("track") }} />;
  return <span style={base} />;
}

/** Everything a medication's card used to show and do, in one sheet. */
export default function MedDetailSheet({
  med, weekDates, weekLogs, today, nextLabel, error,
  onClose, onEdit, onRefill, onHistory, onSetActive, onDelete,
}) {
  const paused = !med.active;
  const isPrn = resolvePattern(med).kind === "as_needed";
  // computed on the server: the client only holds seven days of logs
  const supply = supplyLine(med.supply, isPrn);
  const rated = helpedLine(med.helped);
  const { days, counts } = weekDots(med, weekDates, weekLogs);
  const summary = `Last 7 days: taken ${counts.taken}, skipped ${counts.skipped}, not logged ${counts.notLogged}`;

  return (
    <Sheet visible title={med.name} cancelLabel="Close" onCancel={onClose} error={error}>
      <Card>
        <div style={{ display: "flex", flexDirection: "column", gap: space[2] }}>
          {med.dosage ? <p style={p("bodyStrong", "ink")}>{med.dosage}</p> : null}
          <p style={p("secondary", "ink3")}>{describeSchedule(med)}</p>
          {!paused && nextLabel ? <p style={p("caption", "ink2")}>{nextLabel}</p> : null}
          {supply ? (
            <p style={p("caption", med.supply?.low ? "caution" : "ink2", med.supply?.low ? { fontWeight: 600 } : null)}>{supply}</p>
          ) : null}
          {rated ? <p style={p("caption", "ink2")}>{rated}</p> : null}
          {med.notes && med.notes.trim() !== "" ? (
            <p style={p("secondary", "ink3", { whiteSpace: "pre-line" })}>{med.notes}</p>
          ) : null}
        </div>
        {!paused ? (
          <div role="img" aria-label={summary} style={{ display: "flex", gap: space[3], marginTop: space[7] }}>
            {days.map(({ day, state }) => (
              <span key={day} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: space[1], flex: 1 }}>
                <Dot state={state} />
                <span style={p("footnote", day === today ? "ink" : "ink2", { fontWeight: day === today ? 700 : 400 })}>
                  {ymdToDate(day).toLocaleDateString("en-US", { weekday: "narrow" })}
                </span>
              </span>
            ))}
          </div>
        ) : null}
      </Card>

      <ListGroup>
        <ListRow first label="Edit" chevron onPress={() => onEdit(med)} />
        {med.supply ? <ListRow label="Refill" chevron onPress={() => onRefill(med)} /> : null}
        <ListRow label="History" chevron onPress={() => onHistory(med)} />
        <ListRow label={paused ? "Resume" : "Pause"} chevron onPress={() => onSetActive(med, paused)} />
      </ListGroup>

      <Button kind="destructive" label="Delete this medication" onPress={() => onDelete(med.id)} />
    </Sheet>
  );
}
