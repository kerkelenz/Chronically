import { useState } from "react";
import { Text } from "react-native";
import { Sheet, OptionList } from "./ui";
import api from "../lib/api";
import { useTheme, textStyle } from "../theme/useTheme";

// Kept identical to the web TrackingFocusModal and the welcome step.
export const TRACKING_OPTIONS = [
  { value: "physical", label: "My body", hint: "Physical symptoms lead." },
  { value: "mental", label: "My mind", hint: "Mood and mind symptoms lead, and the pain question is skipped." },
  { value: "both", label: "Both", hint: "Everything, physical first." },
];

export const trackingLabel = (mode) =>
  (TRACKING_OPTIONS.find((o) => o.value === mode) || TRACKING_OPTIONS[2]).label;

/**
 * Chooses what the app puts front and centre. It only changes what's offered
 * first and whether pain is asked — search always covers the whole catalog,
 * so nothing is ever out of reach. A tap saves; there is no separate Save.
 */
export default function TrackingFocusSheet({ visible, current, onClose, onSaved }) {
  const { c, space } = useTheme();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const close = () => { if (!saving) onClose(); };

  const choose = async (value) => {
    if (saving) return;
    if (value === current) { onClose(); return; }
    setSaving(true);
    setError("");
    try {
      const res = await api.put("/api/users/tracking-mode", { trackingMode: value });
      onSaved(res.data.trackingMode);
      onClose();
    } catch {
      setError("Couldn't save that. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet visible={visible} title="Tracking focus" cancelLabel="Close" onCancel={close} busy={saving} error={error || undefined}>
      <Text style={[textStyle("secondary"), { color: c.ink2, paddingHorizontal: space[2] }]}>
        What would you like to keep track of? You can change this anytime. Everything stays searchable either way.
      </Text>
      <OptionList
        label="Tracking focus"
        options={TRACKING_OPTIONS.map((o) => ({ value: o.value, label: o.label, sublabel: o.hint }))}
        value={current}
        onChange={choose}
      />
    </Sheet>
  );
}
