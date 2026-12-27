import { useState } from "react";
import { Sheet, Card, ListGroup, ListRow, Button, ConfirmDialog } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { space } from "../theme/tokens";
import { formatApptDate, formatApptLongDate, formatApptTime } from "../lib/appointments";

const text = (name, color, extra) => ({ ...textStyle(name), color: c(color), margin: 0, ...extra });
const own = { whiteSpace: "pre-wrap", overflowWrap: "anywhere" }; // their words, their line breaks
const STATUS_WORDS = { completed: "Completed", cancelled: "Cancelled" };

/** One block of the person's own words, with a way to change them. */
function NotesCard({ title, words, footer, editLabel, onEdit }) {
  return (
    <Card>
      <div style={{ display: "flex", alignItems: "center", gap: space[3] }}>
        <h3 style={text("cardTitle", "ink", { flex: 1 })}>{title}</h3>
        <Button kind="text" label="Edit" accessibilityLabel={editLabel} onPress={onEdit} />
      </div>
      {words ? <p style={text("secondary", "ink3", own)}>{words}</p> : null}
      {footer ? <p style={text("caption", "ink2", { marginTop: words ? space[3] : 0 })}>{footer}</p> : null}
    </Card>
  );
}

/**
 * Everything about one appointment, and what can be done with it. `past` is the
 * screen's own split, so an appointment offers here exactly what its place in
 * the lists implies. `on` is the screen's handlers; `busy` names the one that is
 * running. The mobile twin is mobile/components/ApptDetailSheet.jsx.
 */
export default function ApptDetailSheet({ appt, past, on, busy, exporting, summaryBusy, error }) {
  const [confirming, setConfirming] = useState(null); // "cancel" | "delete"

  const completed = appt.status === "completed";
  const cancelled = appt.status === "cancelled";
  const pastDue = past && appt.status === "upcoming"; // its day went by, unanswered
  const followUp = completed && appt.followUpDate ? `Follow-up around ${formatApptDate(appt.followUpDate)}` : null;

  const rows = [
    { label: "Edit appointment", go: on.edit },
    !past && { label: appt.notesBefore ? "Edit notes" : "Prepare", go: on.prep },
    (pastDue || completed) && { label: appt.notesAfter ? "Edit what happened" : "Add what happened", go: on.outcome },
    (!past || completed) && { label: "Visit summary", go: on.summary, value: summaryBusy ? "Preparing…" : undefined, off: exporting },
    followUp && { label: "Schedule the follow-up", go: on.followUp },
    pastDue && { label: "Mark as completed", go: on.complete, value: busy === "complete" ? "Saving…" : undefined },
    (!past || pastDue) && { label: "Cancel appointment", go: () => setConfirming("cancel"), value: busy === "cancel" ? "Saving…" : undefined },
    cancelled && { label: "Reopen", go: on.reopen, value: busy === "reopen" ? "Saving…" : undefined },
  ].filter(Boolean);

  return (
    <>
      <Sheet visible title={appt.doctorName} cancelLabel="Close" onCancel={on.close} error={error || undefined}>
        <Card style={{ display: "flex", flexDirection: "column", gap: space[1] }}>
          <p style={text("bodyStrong", "ink")}>{formatApptLongDate(appt.date)}</p>
          <p style={text("secondary", "ink2")}>{formatApptTime(appt.date)}</p>
          {appt.specialty ? <p style={text("secondary", "ink2")}>{appt.specialty}</p> : null}
          {appt.location ? <p style={text("secondary", "ink2")}>{appt.location}</p> : null}
          {STATUS_WORDS[appt.status] ? <p style={text("secondary", "ink2", { fontWeight: 600 })}>{STATUS_WORDS[appt.status]}</p> : null}
          {appt.reason ? <p style={text("secondary", "ink3", { ...own, marginTop: space[2] })}>{`Reason: ${appt.reason}`}</p> : null}
        </Card>

        {appt.notesBefore ? (
          <NotesCard title="What you want to bring up" words={appt.notesBefore} editLabel="Edit what you want to bring up" onEdit={on.prep} />
        ) : null}
        {appt.notesAfter || followUp ? (
          <NotesCard title="What happened" words={appt.notesAfter} footer={followUp} editLabel="Edit how it went" onEdit={on.outcome} />
        ) : null}

        <ListGroup>
          {rows.map((r, i) => (
            <ListRow key={r.label} first={i === 0} label={r.label} value={r.value} chevron disabled={!!busy || !!r.off} onPress={r.go} />
          ))}
        </ListGroup>
        <div>
          <Button
            kind="destructive"
            label="Delete this appointment"
            busy={busy === "delete"}
            busyLabel="Deleting…"
            disabled={!!busy}
            onPress={() => setConfirming("delete")}
          />
        </div>
      </Sheet>

      <ConfirmDialog
        visible={confirming === "cancel"}
        title="Mark this appointment as cancelled?"
        confirmLabel="Cancel it"
        cancelLabel="Keep"
        destructive
        onCancel={() => setConfirming(null)}
        onConfirm={() => { setConfirming(null); on.cancel(); }}
      />
      <ConfirmDialog
        visible={confirming === "delete"}
        title="Delete appointment?"
        message="This cannot be undone."
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirming(null)}
        onConfirm={() => { setConfirming(null); on.remove(); }}
      />
    </>
  );
}
