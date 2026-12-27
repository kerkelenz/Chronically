import { useState } from "react";
import { Sheet, OptionList } from "../ui";
import { THEME_OPTIONS, setThemeSetting, useThemeSetting } from "../theme/scheme";

/**
 * Light, dark, or whatever the device is set to. A click saves, on this device
 * only; the arrow keys only look through the choices.
 */
export default function ThemeSheet({ open, onClose }) {
  const setting = useThemeSetting();
  const [looking, setLooking] = useState(null); // where the arrow keys are

  const close = () => { setLooking(null); onClose(); };
  const choose = (value) => { setThemeSetting(value); close(); };

  return (
    <Sheet visible={open} title="Theme" cancelLabel="Close" onCancel={close}>
      <OptionList label="Theme" options={THEME_OPTIONS} value={looking ?? setting} onPreview={setLooking} onChange={choose} />
    </Sheet>
  );
}
