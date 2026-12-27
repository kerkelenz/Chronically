import { useState } from "react";
import { Text, View } from "react-native";
import { Sheet, Card, ListGroup, ListRow, Button, ConfirmDialog } from "./ui";
import { useTheme, textStyle } from "../theme/useTheme";
import { formatApptDate, formatApptLongDate, formatApptTime } from "../theme/appointments";

const STATUS_WORDS = { completed: "Completed", cancelled: "Cancelled" };

/** One block of the person's own words, with a way to change them. */
function NotesCard({ title, text, footer, editLabel, onEdit }) {
  const { c, space } = useTheme();
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
        <Text style={[textStyle("cardTitle"), { color: c.ink, flex: 1 }]}>{title}</Text>
        <Button kind="text" label="Edit" accessibilityLabel={editLabel} onPress={onEdit} />
      </View>
      {text ? <Text style={[textStyle("secondary"), { color: c.ink3 }]}>{text}</Text> : null}
      {footer ? <Text style={[textStyle("caption"), { color: c.ink2, marginTop: text ? space[3] : 0 }]}>{footer}</Text> : null}
    </Card>
  );
}

/**
 * Everything about one appointment, and what can be done with it. `past` is the
 * screen's own split, so an appointment offers here exactly what its place in
 * the lists implies. `on` is the screen's handlers; `busy` names the one that is
 * running. The web twin is client/src/components/ApptDetailSheet.jsx.
 */
export default function ApptDetailSheet({ appt, past, on, busy, exporting, summaryBusy, error }) {
  const { c, space } = useTheme();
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

  const line = [textStyle("secondary"), { color: c.ink2 }];
  return (
    <Sheet visible title={appt.doctorName} cancelLabel="Close" onCancel={on.close} error={error || undefined}>
      <Card style={{ gap: space[1] }}>
        <Text style={[textStyle("bodyStrong"), { color: c.ink }]}>{formatApptLongDate(appt.date)}</Text>
        <Text style={line}>{formatApptTime(appt.date)}</Text>
        {appt.specialty ? <Text style={line}>{appt.specialty}</Text> : null}
        {appt.location ? <Text style={line}>{appt.location}</Text> : null}
        {STATUS_WORDS[appt.status] ? <Text style={[line, { fontWeight: "600" }]}>{STATUS_WORDS[appt.status]}</Text> : null}
        {appt.reason ? <Text style={[textStyle("secondary"), { color: c.ink3, marginTop: space[2] }]}>{`Reason: ${appt.reason}`}</Text> : null}
      </Card>

      {appt.notesBefore ? (
        <NotesCard title="What you want to bring up" text={appt.notesBefore} editLabel="Edit what you want to bring up" onEdit={on.prep} />
      ) : null}
      {appt.notesAfter || followUp ? (
        <NotesCard title="What happened" text={appt.notesAfter} footer={followUp} editLabel="Edit how it went" onEdit={on.outcome} />
      ) : null}

      <ListGroup>
        {rows.map((r, i) => (
          <ListRow key={r.label} first={i === 0} label={r.label} value={r.value} chevron disabled={!!busy || !!r.off} onPress={r.go} />
        ))}
      </ListGroup>
      <Button
        kind="destructive"
        label="Delete this appointment"
        busy={busy === "delete"}
        busyLabel="Deleting…"
        disabled={!!busy}
        onPress={() => setConfirming("delete")}
      />

      {/* inside the sheet, so iOS can show them over the sheet */}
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
    </Sheet>
  );
}
