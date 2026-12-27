import { useState } from "react";
import { Text } from "react-native";
import { Sheet, ConfirmDialog, ListGroup, ListRow, Card, Button } from "./ui";
import { InputRow, ActionRow } from "./FormRows";
import { useTheme, textStyle } from "../theme/useTheme";
import { describeDoctor } from "../theme/doctorHelpers";
import api from "../lib/api";

const EMPTY = { name: "", specialty: "", location: "" };

/**
 * Manages the saved list: rename, correct a specialty, remove someone, or add a
 * doctor without booking anything. The mobile twin of client/src/components/
 * DoctorsModal.jsx. One sheet with two faces, the list and the form, so iOS
 * never has to present one sheet over another.
 *
 * Only `saved: true` entries appear. The appointment form also suggests doctors
 * found in past appointments, but those are not rows the user can edit or
 * delete — they're derived from history, and the only way to change them is to
 * change the appointment.
 *
 * Removing a doctor here never touches an appointment, which is what the
 * confirmation says in as many words.
 */
export default function DoctorsSheet({ onClose, doctors, loadError, onChanged }) {
  const { c } = useTheme();
  const [form, setForm] = useState(null); // null is the list; with an id it's an edit
  const [busy, setBusy] = useState(null); // "save" | "remove" | "load"
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);

  // alphabetical here rather than by recency: this is a list to find someone in,
  // not a shortcut ordered by likelihood
  const saved = (Array.isArray(doctors) ? doctors : [])
    .filter((d) => d.saved)
    .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));

  const show = (next) => { setError(""); setForm(next); };
  const field = (key) => ({ value: form[key], onChangeText: (v) => setForm((f) => ({ ...f, [key]: v })) });

  const run = async (key, request, fallback) => {
    if (busy) return;
    setBusy(key);
    setError("");
    try {
      await request();
      await onChanged?.();
      show(null);
    } catch (err) {
      // the server's own words for a name clash; anything else stays generic
      setError(err?.response?.data?.error || fallback);
    } finally {
      setBusy(null);
    }
  };

  const save = () => {
    const { id, ...body } = form;
    if (!body.name.trim()) return;
    run("save", () => (id ? api.put(`/api/doctors/${id}`, body) : api.post("/api/doctors", body)), "Could not save that doctor.");
  };
  const remove = () => {
    setConfirming(false);
    run("remove", () => api.delete(`/api/doctors/${form.id}`), "Could not remove that doctor.");
  };

  if (form) {
    return (
      <Sheet
        visible
        title={form.id ? "Edit doctor" : "Add a doctor"}
        onCancel={() => { if (!busy) show(null); }}
        onSave={save}
        canSave={!!form.name.trim()}
        busy={!!busy}
        error={error || undefined}
      >
        <ListGroup>
          <InputRow first label="Doctor name" placeholder="Dr. Smith" autoCapitalize="words" {...field("name")} />
          <InputRow label="Specialty" placeholder="Neurology" autoCapitalize="words" {...field("specialty")} />
          <InputRow label="Location" placeholder="Hospital or clinic name" autoCapitalize="words" {...field("location")} />
        </ListGroup>
        {form.id ? (
          <Button
            kind="destructive"
            label="Remove this doctor"
            busy={busy === "remove"}
            busyLabel="Removing…"
            onPress={() => setConfirming(true)}
          />
        ) : null}
        {/* inside the sheet, so iOS can show it over the sheet */}
        <ConfirmDialog
          visible={confirming}
          title={`Remove ${saved.find((d) => d.id === form.id)?.name ?? form.name}?`}
          message="This only removes them from your saved list. Appointments you've already added aren't changed."
          confirmLabel="Remove"
          cancelLabel="Keep"
          destructive
          onCancel={() => setConfirming(false)}
          onConfirm={remove}
        />
      </Sheet>
    );
  }

  return (
    <Sheet visible title="My doctors" cancelLabel="Close" onCancel={onClose}>
      {loadError ? (
        <Card style={{ gap: 12 }}>
          <Text style={[textStyle("secondary"), { color: c.ink3 }]}>
            We couldn&apos;t load your doctors. Check your connection and try again.
          </Text>
          <Button
            kind="soft"
            label="Try again"
            busy={busy === "load"}
            busyLabel="Loading…"
            onPress={async () => { setBusy("load"); await onChanged?.(); setBusy(null); }}
          />
        </Card>
      ) : saved.length === 0 ? (
        <Card>
          <Text style={[textStyle("secondary"), { color: c.ink3 }]}>
            Doctors you save show up here, and when you add an appointment.
          </Text>
        </Card>
      ) : null}
      <ListGroup>
        {saved.map((d, i) => (
          <ListRow
            key={d.id}
            first={i === 0}
            label={d.name}
            sublabel={describeDoctor(d) || undefined}
            chevron
            onPress={() => show({ id: d.id, name: d.name || "", specialty: d.specialty || "", location: d.location || "" })}
          />
        ))}
        <ActionRow first={saved.length === 0} label="Add a doctor" onPress={() => show(EMPTY)} />
      </ListGroup>
    </Sheet>
  );
}
