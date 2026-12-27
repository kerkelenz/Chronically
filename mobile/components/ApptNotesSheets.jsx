import { useState } from "react";
import { Text } from "react-native";
import { Sheet, ListGroup } from "./ui";
import { InputRow, PickerRow } from "./FormRows";
import { useTheme, textStyle } from "../theme/useTheme";
import { atNoon, formatApptDate, joinParts, toDateOnly } from "../theme/appointments";

// The two notes an appointment can have: what to bring up, and how it went.
// Both are what an appointment notification opens. Opening changes nothing;
// only Save does. The web twin is client/src/components/ApptNotesSheets.jsx.

function Who({ appt }) {
  const { c, space } = useTheme();
  return (
    <Text style={[textStyle("secondary"), { color: c.ink2, paddingHorizontal: space[7] }]}>
      {joinParts(appt.doctorName, appt.specialty)}
    </Text>
  );
}

export function PrepSheet({ appt, onSave, onCancel, busy, error }) {
  const [text, setText] = useState(appt.notesBefore || "");
  return (
    <Sheet visible title="Before this appointment" onCancel={onCancel} onSave={() => onSave(text)} busy={busy} error={error || undefined}>
      <Who appt={appt} />
      <ListGroup>
        <InputRow
          first
          multiline
          label="What you want to bring up"
          placeholder="Questions to ask, symptoms to mention, refills to request…"
          autoCapitalize="sentences"
          value={text}
          onChangeText={setText}
        />
      </ListGroup>
    </Sheet>
  );
}

export function OutcomeSheet({ appt, onSave, onCancel, busy, error }) {
  const { c, space } = useTheme();
  const [text, setText] = useState(appt.notesAfter || "");
  const [followUp, setFollowUp] = useState(toDateOnly(appt.followUpDate));
  const [picking, setPicking] = useState(false);
  return (
    <Sheet
      visible
      title="After this appointment"
      cancelLabel="Skip"
      onCancel={onCancel}
      onSave={() => onSave(text, followUp)}
      busy={busy}
      error={error || undefined}
    >
      <Who appt={appt} />
      <ListGroup>
        <InputRow
          first
          multiline
          label="How it went"
          placeholder="What was said, decisions, next steps…"
          autoCapitalize="sentences"
          value={text}
          onChangeText={setText}
        />
        <PickerRow
          mode="date"
          label="Follow-up date (optional)"
          placeholder="Choose a date"
          value={followUp ? atNoon(followUp) : null}
          display={followUp ? formatApptDate(atNoon(followUp)) : ""}
          onChange={(d) => setFollowUp(toDateOnly(d))}
          open={picking}
          onToggle={() => setPicking((v) => !v)}
        />
      </ListGroup>
      {appt.status === "upcoming" ? (
        <Text style={[textStyle("footnote"), { color: c.ink2, paddingHorizontal: space[7] }]}>
          Saving marks this appointment as done.
        </Text>
      ) : null}
    </Sheet>
  );
}
