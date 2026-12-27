import { useState } from "react";
import { Sheet, ListGroup, OptionList, Chip, Button, ConfirmDialog } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";
import { METRIC_LABELS } from "../utils/metricLabels";
import { COMMON_SYMPTOMS, COMMON_MENTAL_SYMPTOMS } from "../utils/symptomCatalog";

// Mirrors NOTE_MAX in server/lib/checkInNote.js, which is the authority.
const NOTE_MAX = 280;
const NOTE_COUNTER_FROM = 240;

// every metric the old editor offered, in its order
const FIELDS = [
  ["Pain", "painLevel", "pain"],
  ["Mood", "moodLevel", "mood"],
  ["Energy", "energyLevel", "energy"],
  ["Anxiety", "anxietyLevel", "anxiety"],
  ["Appetite", "appetiteLevel", "appetite"],
  ["Sleep", "sleepLevel", "sleep"],
];
const NOT_ANSWERED = "none";

/**
 * What this check-in already holds comes first (the saved copy, so un-ticking
 * one never makes it vanish), then the quick-picks for the tracking focus.
 */
function symptomOptions(saved, current, mode) {
  const options = [
    ...(Array.isArray(saved) ? saved : []),
    ...(current || []),
    ...(mode === "mental" ? [] : COMMON_SYMPTOMS),
    ...(mode === "physical" ? [] : COMMON_MENTAL_SYMPTOMS),
  ];
  const seen = new Set();
  return options.filter((s) => {
    const k = s.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Edit one check-in. Every metric is a list of its five METRIC_LABELS words
 * (5 = best); all but mood, the one required answer, can be set to "Not
 * answered", which saves null. `onSave(values)` resolves on success and
 * rejects with a message on failure; the message shows in the sheet, which
 * stays open. `canDelete` offers deleting it, confirmed first.
 */
export default function EditCheckInSheet({ checkIn, trackingMode, onCancel, onSave, canDelete, onDelete }) {
  const [form, setForm] = useState(() => ({ ...checkIn, symptoms: checkIn.symptoms || [] }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await onSave({
        painLevel: form.painLevel ?? null,
        moodLevel: form.moodLevel,
        energyLevel: form.energyLevel ?? null,
        anxietyLevel: form.anxietyLevel ?? null,
        appetiteLevel: form.appetiteLevel ?? null,
        sleepLevel: form.sleepLevel ?? null,
        symptoms: form.symptoms.length > 0 ? form.symptoms : null,
        // always sent, so emptying the field clears the note
        note: (form.note ?? "").trim() || null,
      });
    } catch (e) {
      setError(e?.message || "Couldn't save that change. Please try again.");
      setBusy(false);
    }
  };

  const toggleSymptom = (s) => {
    const active = form.symptoms.includes(s);
    setForm({ ...form, symptoms: active ? form.symptoms.filter((x) => x !== s) : [...form.symptoms, s] });
  };

  const note = form.note ?? "";

  return (
    <>
      <Sheet visible title="Edit check-in" onCancel={onCancel} onSave={save} busy={busy} error={error}>
        {FIELDS.map(([name, field, key]) => {
          const options = [5, 4, 3, 2, 1].map((level) => ({ value: level, label: METRIC_LABELS[key][level], level }));
          // pain's null is "No pain" (its best answer is "Very Light"); mood can't be cleared
          if (field !== "moodLevel") options.push({ value: NOT_ANSWERED, label: field === "painLevel" ? "No pain" : "Not answered", level: 0 });
          const value = form[field] ?? (field === "moodLevel" ? null : NOT_ANSWERED);
          return (
            <ListGroup key={field} label={name}>
              <OptionList
                label={name}
                options={options}
                value={value}
                onChange={(v) => setForm({ ...form, [field]: v === NOT_ANSWERED ? null : v })}
              />
            </ListGroup>
          );
        })}

        <ListGroup label="Symptoms">
          <div role="group" aria-label="Symptoms" style={{ display: "flex", flexWrap: "wrap", gap: space[3], padding: space[7] }}>
            {symptomOptions(checkIn.symptoms, form.symptoms, trackingMode || "both").map((s) => (
              <Chip key={s} label={s} selected={form.symptoms.includes(s)} onPress={() => toggleSymptom(s)} />
            ))}
          </div>
        </ListGroup>

        {/* always shown: an existing note has to be visible to be changed */}
        <ListGroup label="Note">
          <div style={{ padding: space[7] }}>
            <label htmlFor="edit-note" className="ui-visually-hidden">Note</label>
            <textarea
              id="edit-note"
              rows={2}
              maxLength={NOTE_MAX}
              value={note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
              placeholder="A few words, if you like"
              style={{
                width: "100%",
                boxSizing: "border-box",
                minHeight: size.touch * 2,
                padding: space[5],
                borderRadius: radius.button,
                border: `1px solid ${c("control")}`,
                background: c("bg"),
                color: c("ink"),
                resize: "none",
                font: "inherit",
                ...textStyle("body"),
              }}
            />
            {note.length >= NOTE_COUNTER_FROM && (
              <p aria-live="polite" style={{ ...textStyle("footnote"), color: c("ink2"), textAlign: "right", margin: `${space[1]}px 0 0` }}>
                {note.length}/{NOTE_MAX}
              </p>
            )}
          </div>
        </ListGroup>

        {canDelete ? (
          <Button kind="destructive" label="Delete this check-in" onPress={() => setConfirmDelete(true)} />
        ) : null}
      </Sheet>

      <ConfirmDialog
        visible={confirmDelete}
        title="Delete this check-in?"
        message="This can't be undone."
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false);
          try {
            await onDelete();
          } catch (e) {
            setError(e?.message || "Couldn't delete that check-in. Please try again.");
          }
        }}
      />
    </>
  );
}
