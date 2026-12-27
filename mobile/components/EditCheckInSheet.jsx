import { useState } from "react";
import { View, Text, TextInput } from "react-native";
import { Sheet, ListGroup, OptionList, Chip, Button, ConfirmDialog } from "./ui";
import { useTheme, textStyle } from "../theme/useTheme";
import { METRIC_LABELS } from "../theme/metrics";
import { COMMON_SYMPTOMS, COMMON_MENTAL_SYMPTOMS } from "../theme/symptomCatalog";

// Mirrors NOTE_MAX in server/lib/checkInNote.js, which is the authority.
export const NOTE_MAX = 280;
const NOTE_COUNTER_FROM = 240;

const METRICS = [
  { key: "pain", name: "Pain" },
  { key: "mood", name: "Mood" },
  { key: "energy", name: "Energy" },
  { key: "anxiety", name: "Anxiety" },
  { key: "appetite", name: "Appetite" },
  { key: "sleep", name: "Sleep" },
];

// The five answers, best first, then "Not answered" (null) — "No pain" for pain —
// except for mood, the one required answer, which can't be cleared.
function optionsFor(key) {
  const levels = [5, 4, 3, 2, 1].map((v) => ({ value: v, label: METRIC_LABELS[key][v], level: v }));
  return key === "mood" ? levels : [...levels, { value: null, label: key === "pain" ? "No pain" : "Not answered", level: 0 }];
}

// What the check-in already holds comes first (read from the saved copy, so
// un-ticking one never makes it vanish), then the quick-picks for the user's
// tracking focus, de-duplicated case-insensitively.
function symptomOptions(saved, draft, mode) {
  const seen = new Set();
  return [
    ...(Array.isArray(saved) ? saved : []),
    ...(draft || []),
    ...(mode === "mental" ? [] : COMMON_SYMPTOMS),
    ...(mode === "physical" ? [] : COMMON_MENTAL_SYMPTOMS),
  ].filter((s) => {
    const k = s.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Edit a saved check-in. `checkIn` is the working copy and `setCheckIn` its
 * updater; `savedSymptoms` the symptoms as last saved. A failed save shows in
 * the sheet's error slot and the sheet stays open. Delete is offered only when
 * `onDelete` is given, and confirms first.
 */
export default function EditCheckInSheet({
  checkIn, setCheckIn, savedSymptoms, trackingMode = "both", onSave, onCancel, saving, error, onDelete,
}) {
  const { c, radius, size, space, scheme } = useTheme();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const note = checkIn?.note ?? "";
  const selected = checkIn?.symptoms || [];

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await onDelete();
    } finally {
      setDeleting(false);
      setConfirming(false);
    }
  };

  return (
    <Sheet
      visible={!!checkIn}
      title="Edit check-in"
      onCancel={onCancel}
      onSave={onSave}
      busy={saving}
      error={error}
    >
      {checkIn
        ? METRICS.map(({ key, name }) => (
            <ListGroup key={key} label={name}>
              <OptionList
                label={name}
                options={optionsFor(key)}
                value={checkIn[`${key}Level`] ?? null}
                onChange={(v) => setCheckIn((prev) => ({ ...prev, [`${key}Level`]: v }))}
              />
            </ListGroup>
          ))
        : null}

      <ListGroup label="Symptoms">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3], padding: space[7] }}>
          {symptomOptions(savedSymptoms, checkIn?.symptoms, trackingMode).map((s) => {
            const on = selected.includes(s);
            return (
              <Chip
                key={s}
                label={s}
                selected={on}
                onPress={() =>
                  setCheckIn((prev) => {
                    const cur = prev.symptoms || [];
                    return { ...prev, symptoms: on ? cur.filter((x) => x !== s) : [...cur, s] };
                  })
                }
              />
            );
          })}
        </View>
      </ListGroup>

      {/* Always shown here: an existing note has to be visible to be changed.
          Emptying the field and saving clears it. */}
      <ListGroup label="Note">
        <View style={{ padding: space[7], gap: space[2] }}>
          <TextInput
            keyboardAppearance={scheme}
            value={note}
            onChangeText={(v) => setCheckIn((prev) => ({ ...prev, note: v }))}
            multiline
            maxLength={NOTE_MAX}
            blurOnSubmit
            returnKeyType="done"
            placeholder="A few words, if you like"
            placeholderTextColor={c.ink2}
            accessibilityLabel="Note"
            style={[
              textStyle("secondary"),
              {
                minHeight: size.touch * 2,
                padding: space[5],
                borderRadius: radius.button,
                borderWidth: 1,
                borderColor: c.control,
                backgroundColor: c.bg,
                color: c.ink,
                textAlignVertical: "top",
              },
            ]}
          />
          {note.length >= NOTE_COUNTER_FROM ? (
            <Text style={[textStyle("footnote"), { color: c.ink2, textAlign: "right" }]} accessibilityLiveRegion="polite">
              {note.length}/{NOTE_MAX}
            </Text>
          ) : null}
        </View>
      </ListGroup>

      {onDelete ? <Button kind="destructive" label="Delete this check-in" onPress={() => setConfirming(true)} /> : null}

      {/* inside the sheet, so iOS stacks it over the sheet's own modal */}
      <ConfirmDialog
        visible={confirming && !deleting}
        title="Delete check-in?"
        message="This can't be undone."
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirming(false)}
        onConfirm={confirmDelete}
      />
    </Sheet>
  );
}
