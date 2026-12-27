import { useState } from "react";
import { Text, View } from "react-native";
import { Sheet, ListGroup, ListRow, OptionList, SegmentedControl, InputRow, PickerRow, SwitchRow } from "./ui";
import { useTheme, textStyle } from "../theme/useTheme";
import { atNoon, formComplete, formatApptDate, formatApptTime, toDateOnly, toTimeOnly } from "../theme/appointments";
import {
  describeDoctor, isAlreadySaved, matchDoctors, matchesExactly, normalizeName, suggestionLabel,
} from "../theme/doctorHelpers";

const STATUS_OPTIONS = [
  { value: "upcoming", label: "Upcoming" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];
const SOMEONE_ELSE = "someone-else";

/**
 * Add or edit an appointment; the screen owns the form and the save. The saved
 * doctors are a list to choose from, and "Someone else" opens the name and
 * specialty fields. With nobody saved, the fields are simply there. The web
 * twin is client/src/components/ApptEditSheet.jsx.
 */
export default function ApptEditSheet({
  form, setForm, editing, doctors, saveDoctor, onSaveDoctorChange, onSave, onCancel, busy, error,
}) {
  const { c, space } = useTheme();
  const [someoneElse, setSomeoneElse] = useState(false);
  const [picker, setPicker] = useState(null); // the one wheel open on iOS

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const field = (key) => ({ value: form[key], onChangeText: (v) => set({ [key]: v }) });
  const wheel = (key) => ({ open: picker === key, onToggle: () => setPicker((p) => (p === key ? null : key)) });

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
        <View style={{ gap: space[2] }}>
          <Text style={[textStyle("overline"), { color: c.onBg2, paddingHorizontal: space[7] }]}>Doctor</Text>
          <OptionList
            label="Doctor"
            options={[...saved.map((d) => ({ value: d.id, label: d.name })), { value: SOMEONE_ELSE, label: "Someone else" }]}
            value={chosen ? chosen.id : showFields ? SOMEONE_ELSE : null}
            onChange={choose}
          />
        </View>
      ) : null}
      {showFields ? (
        <ListGroup label={saved.length === 0 ? "Doctor" : undefined}>
          <InputRow
            first
            label="Doctor name"
            placeholder="Dr. Smith"
            autoCapitalize="words"
            value={form.doctorName}
            onChangeText={(v) => { setSomeoneElse(true); set({ doctorName: v }); }}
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
          <InputRow label="Specialty" placeholder="Neurology" autoCapitalize="words" {...field("specialty")} />
          {!editing && !isAlreadySaved(doctors, form.doctorName) ? (
            <SwitchRow label="Save this doctor" value={saveDoctor} onChange={onSaveDoctorChange} />
          ) : null}
        </ListGroup>
      ) : chosen && form.specialty ? (
        <ListGroup><ListRow first label="Specialty" value={form.specialty} /></ListGroup>
      ) : null}

      <ListGroup>
        <PickerRow
          first
          mode="date"
          label="Date"
          placeholder="Choose a date"
          value={form.day ? atNoon(form.day) : null}
          display={form.day ? formatApptDate(atNoon(form.day)) : ""}
          onChange={(d) => set({ day: toDateOnly(d) })}
          {...wheel("day")}
        />
        <PickerRow
          mode="time"
          label="Time"
          placeholder="Choose a time"
          value={form.time ? new Date(`${form.day || toDateOnly(new Date())}T${form.time}`) : null}
          display={form.time ? formatApptTime(`2000-01-01T${form.time}`) : ""}
          onChange={(d) => set({ time: toTimeOnly(d) })}
          {...wheel("time")}
        />
        <InputRow label="Location" placeholder="Hospital or clinic name" autoCapitalize="words" {...field("location")} />
      </ListGroup>

      <ListGroup>
        <InputRow first label="Reason for visit" placeholder="Annual checkup, follow-up, etc." {...field("reason")} />
        <InputRow label="Notes before" multiline placeholder="Questions to ask, things to mention..." {...field("notesBefore")} />
      </ListGroup>

      <View style={{ gap: space[2] }}>
        <Text style={[textStyle("overline"), { color: c.onBg2, paddingHorizontal: space[7] }]}>Status</Text>
        <SegmentedControl label="Status" options={STATUS_OPTIONS} value={form.status} onChange={(status) => set({ status })} />
      </View>
      {form.status === "completed" ? (
        <ListGroup>
          <InputRow first label="Notes after" multiline placeholder="What was discussed, next steps..." {...field("notesAfter")} />
          <PickerRow
            mode="date"
            label="Follow-up date"
            placeholder="Choose a date"
            value={form.followUpDate ? atNoon(form.followUpDate) : null}
            display={form.followUpDate ? formatApptDate(atNoon(form.followUpDate)) : ""}
            onChange={(d) => set({ followUpDate: toDateOnly(d) })}
            {...wheel("followUp")}
          />
        </ListGroup>
      ) : null}
    </Sheet>
  );
}
