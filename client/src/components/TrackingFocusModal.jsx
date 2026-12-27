import { useState } from "react";
import axios from "axios";
import { Sheet, OptionList } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { space } from "../theme/tokens";
import { TRACKING_OPTIONS } from "../utils/trackingFocus";

/**
 * Chooses what the app puts front and centre. It only changes what's offered
 * first and whether pain is asked — search always covers the whole catalog,
 * so nothing is ever out of reach. A click saves; there is no separate Save,
 * and the arrow keys only look through the choices.
 */
export default function TrackingFocusModal({ open, current, token, onClose, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [looking, setLooking] = useState(null); // where the arrow keys are

  const close = () => {
    if (saving) return;
    setLooking(null);
    setError("");
    onClose();
  };

  const choose = async (value) => {
    if (saving) return;
    if (value === current) { close(); return; }
    setSaving(true);
    setError("");
    try {
      const res = await axios.put(
        `${import.meta.env.VITE_API_URL}/api/users/tracking-mode`,
        { trackingMode: value },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      onSaved(res.data.trackingMode);
      setLooking(null);
      onClose();
    } catch {
      setLooking(null);
      setError("Couldn't save that. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet visible={open} title="Tracking focus" cancelLabel="Close" onCancel={close} busy={saving} error={error || undefined}>
      <p style={{ ...textStyle("secondary"), color: c("ink2"), margin: 0, paddingInline: space[2] }}>
        What would you like to keep track of? You can change this anytime. Everything stays searchable either way.
      </p>
      <OptionList
        label="Tracking focus"
        options={TRACKING_OPTIONS.map((o) => ({ value: o.value, label: o.label, sublabel: o.hint }))}
        value={looking ?? current}
        onPreview={setLooking}
        onChange={choose}
      />
    </Sheet>
  );
}
