import { useState } from "react";
import { Sheet, ListGroup, ListRow, OptionList, SegmentedControl, InputRow, SwitchRow } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { space } from "../theme/tokens";
import { formComplete } from "../lib/appointments";
import {
  describeDoctor, isAlreadySaved, matchDoctors, matchesExactly, normalizeName, suggestionLabel,
} from "../utils/doctorHelpers";

const STATUS_OPTIONS = [
  { value: "upcoming", label: "Upcoming" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];
const SOMEONE_ELSE = "someone-else";

/**
 * Add or edit an appointment; the screen owns the form and the save. The saved
 * doctors are a list to choose from, and "Someone else" opens the name and
 * specialty fields. With nobody saved, the fields are simply there. The mobile
 * twin is mobile/components/ApptEditSheet.jsx.
 */
export default function ApptEditSheet({
  form, setForm, editing, doctors, saveDoctor, onSaveDoctorChange, onSave, onCancel, busy, error,
}) {
  const [someoneElse, setSomeoneElse] = useState(false);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const field = (key) => ({ value: form[key], onChange: (e) => set({ [key]: e.target.value }) });

  // ── Who ─────────────────────────────────────────────────────────────────
  const saved = doctors.filter((d) => d.saved);
  const chosen = someoneElse ? null : saved.find((d) => normalizeName(d.name) === normalizeName(form.doctorName)) ?? null;
  // typed names stay in their field when the list arrives late
  const showFields = saved.length === 0 || someoneElse || (!chosen && form.doctorName !== "");
  // names from past appointments that were never saved: a quicker way to fill the field
  const known = doctors.filter((d) => !d.saved);
  const suggestions = showFields && !matchesExactly(doctors, form.doctorName) ? matchDoctors(known, form.doctorName) : [];

  const fillFrom = (d) => set({ doctorName: d.name, specialty: d.specialty || "", location: d.location || "" });
  const choose = (value) => {
    if (value !== SOMEONE_ELSE) {
      setSomeoneElse(false);
      fillFrom(saved.find((d) => d.id === value));
      return;
    }
    setSomeoneElse(true);
    // a new appointment starts clean; an edit keeps what it has, to correct it
    if (chosen && !editing) {
      set({ doctorName: "", specialty: "", ...(form.location === (chosen.location || "") ? { location: "" } : null) });
    }
  };

  return (
    <Sheet
      visible
      title={editing ? "Edit appointment" : "Add an appointment"}
      onCancel={onCancel}
      onSave={onSave}
      canSave={formComplete(form)}
      busy={busy}
      error={error || undefined}
    >
      {saved.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: space[2] }}>
          <p style={{ ...textStyle("overline"), color: c("onBg2"), margin: 0, paddingInline: space[7] }}>Doctor</p>
          <OptionList
            label="Doctor"
            options={[...saved.map((d) => ({ value: d.id, label: d.name })), { value: SOMEONE_ELSE, label: "Someone else" }]}
            value={chosen ? chosen.id : showFields ? SOMEONE_ELSE : null}
            onChange={choose}
          />
        </div>
      ) : null}
      {showFields ? (
        <ListGroup label={saved.length === 0 ? "Doctor" : undefined}>
          <InputRow
            first
            label="Doctor name"
            placeholder="Dr. Smith"
            value={form.doctorName}
            onChange={(e) => { setSomeoneElse(true); set({ doctorName: e.target.value }); }}
          />
          {suggestions.map((d) => (
            <ListRow
              key={d.name}
              label={d.name}
              sublabel={describeDoctor(d) || undefined}
              accessibilityLabel={suggestionLabel(d)}
              onPress={() => fillFrom(d)}
            />
          ))}
          <InputRow label="Specialty" placeholder="Neurology" {...field("specialty")} />
          {!editing && !isAlreadySaved(doctors, form.doctorName) ? (
            <SwitchRow label="Save this doctor" value={saveDoctor} onChange={onSaveDoctorChange} />
          ) : null}
        </ListGroup>
      ) : chosen && form.specialty ? (
        <ListGroup><ListRow first label="Specialty" value={form.specialty} /></ListGroup>
      ) : null}

      <ListGroup>
        <InputRow first type="date" label="Date" {...field("day")} />
        <InputRow type="time" label="Time" {...field("time")} />
        <InputRow label="Location" placeholder="Hospital or clinic name" {...field("location")} />
      </ListGroup>

      <ListGroup>
        <InputRow first label="Reason for visit" placeholder="Annual checkup, follow-up, etc." {...field("reason")} />
        <InputRow label="Notes before" multiline placeholder="Questions to ask, things to mention..." {...field("notesBefore")} />
      </ListGroup>

      <div style={{ display: "flex", flexDirection: "column", gap: space[2] }}>
        <p style={{ ...textStyle("overline"), color: c("onBg2"), margin: 0, paddingInline: space[7] }}>Status</p>
        <SegmentedControl label="Status" options={STATUS_OPTIONS} value={form.status} onChange={(status) => set({ status })} />
      </div>
      {form.status === "completed" ? (
        <ListGroup>
          <InputRow first label="Notes after" multiline placeholder="What was discussed, next steps..." {...field("notesAfter")} />
          <InputRow type="date" label="Follow-up date" {...field("followUpDate")} />
        </ListGroup>
      ) : null}
    </Sheet>
  );
}
