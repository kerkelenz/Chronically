import { useEffect, useRef, useState } from "react";
import { Sheet, ListGroup } from "../ui";
import { InputRow } from "./FormRows";
import { c, textStyle } from "../theme/applyTheme";
import { space } from "../theme/tokens";
import { joinParts, toDateOnly } from "../lib/appointments";

// The two notes an appointment can have: what to bring up, and how it went.
// Opening changes nothing; only Save does. The mobile twin is
// mobile/components/ApptNotesSheets.jsx.

function Who({ appt }) {
  return (
    <p style={{ ...textStyle("secondary"), color: c("ink2"), margin: 0, paddingInline: space[7] }}>
      {joinParts(appt.doctorName, appt.specialty)}
    </p>
  );
}

/** The cursor starts in the notes; Sheet itself focuses its first control. */
function useStartHere() {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return ref;
}

export function PrepSheet({ appt, onSave, onCancel, busy, error }) {
  const [text, setText] = useState(appt.notesBefore || "");
  const inputRef = useStartHere();
  return (
    <Sheet visible title="Before this appointment" onCancel={onCancel} onSave={() => onSave(text)} busy={busy} error={error || undefined}>
      <Who appt={appt} />
      <ListGroup>
        <InputRow
          first
          multiline
          inputRef={inputRef}
          label="What you want to bring up"
          placeholder="Questions to ask, symptoms to mention, refills to request…"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </ListGroup>
    </Sheet>
  );
}

export function OutcomeSheet({ appt, onSave, onCancel, busy, error }) {
  const [text, setText] = useState(appt.notesAfter || "");
  const [followUp, setFollowUp] = useState(toDateOnly(appt.followUpDate));
  const inputRef = useStartHere();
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
          inputRef={inputRef}
          label="How it went"
          placeholder="What was said, decisions, next steps…"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <InputRow type="date" label="Follow-up date (optional)" value={followUp} onChange={(e) => setFollowUp(e.target.value)} />
      </ListGroup>
      {appt.status === "upcoming" ? (
        <p style={{ ...textStyle("footnote"), color: c("ink2"), margin: 0, paddingInline: space[7] }}>Saving marks this appointment as done.</p>
      ) : null}
    </Sheet>
  );
}
