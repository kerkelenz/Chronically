import { useState } from "react";
import axios from "axios";
import { Sheet, ConfirmDialog, ListGroup, ListRow, Card, Button } from "../ui";
import { InputRow, ActionRow } from "./FormRows";
import { c, textStyle } from "../theme/applyTheme";
import { space } from "../theme/tokens";
import { describeDoctor } from "../utils/doctorHelpers";

const API = import.meta.env.VITE_API_URL;
const EMPTY = { name: "", specialty: "", location: "" };

/**
 * Manages the saved list: rename, correct a specialty, remove someone, or add a
 * doctor without booking anything. The web twin of mobile/components/
 * DoctorsSheet.jsx.
 *
 * Only `saved: true` entries appear. The appointment form also suggests doctors
 * found in past appointments, but those are not rows the user can edit or
 * delete — they're derived from history, and the only way to change them is to
 * change the appointment.
 *
 * Removing a doctor here never touches an appointment, which is what the
 * confirmation says in as many words.
 */
export default function DoctorsModal({ onClose, doctors, loadError, token, onChanged }) {
  const [form, setForm] = useState(null); // null is the list; with an id it's an edit
  const [busy, setBusy] = useState(null); // "save" | "remove" | "load"
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const config = { headers: { Authorization: `Bearer ${token}` } };

  // alphabetical here rather than by recency: this is a list to find someone in,
  // not a shortcut ordered by likelihood
  const saved = (Array.isArray(doctors) ? doctors : [])
    .filter((d) => d.saved)
    .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));

  const show = (next) => { setError(""); setForm(next); };
  const field = (key) => ({ value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) });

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
    run(
      "save",
      () => (id ? axios.put(`${API}/api/doctors/${id}`, body, config) : axios.post(`${API}/api/doctors`, body, config)),
      "Could not save that doctor.",
    );
  };
  const remove = () => {
    setConfirming(false);
    run("remove", () => axios.delete(`${API}/api/doctors/${form.id}`, config), "Could not remove that doctor.");
  };

  if (form) {
    return (
      <>
        <Sheet
          key="form"
          visible
          title={form.id ? "Edit doctor" : "Add a doctor"}
          onCancel={() => { if (!busy) show(null); }}
          onSave={save}
          canSave={!!form.name.trim()}
          busy={!!busy}
          error={error || undefined}
        >
          <ListGroup>
            <InputRow first label="Doctor name" placeholder="Dr. Smith" {...field("name")} />
            <InputRow label="Specialty" placeholder="Neurology" {...field("specialty")} />
            <InputRow label="Location" placeholder="Hospital or clinic name" {...field("location")} />
          </ListGroup>
          {form.id ? (
            <div>
              <Button
                kind="destructive"
                label="Remove this doctor"
                busy={busy === "remove"}
                busyLabel="Removing…"
                onPress={() => setConfirming(true)}
              />
            </div>
          ) : null}
        </Sheet>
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
      </>
    );
  }

  const note = { ...textStyle("secondary"), color: c("ink3"), margin: 0 };
  return (
    <Sheet key="list" visible title="My doctors" cancelLabel="Close" onCancel={onClose}>
      {loadError ? (
        <Card>
          <p style={{ ...note, marginBottom: space[5] }}>We couldn&apos;t load your doctors. Check your connection and try again.</p>
          <Button
            kind="soft"
            label="Try again"
            busy={busy === "load"}
            busyLabel="Loading…"
            onPress={async () => { setBusy("load"); await onChanged?.(); setBusy(null); }}
          />
        </Card>
      ) : saved.length === 0 ? (
        <Card><p style={note}>Doctors you save show up here, and when you add an appointment.</p></Card>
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
