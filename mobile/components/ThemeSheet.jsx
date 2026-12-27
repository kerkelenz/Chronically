import { Sheet, OptionList } from "./ui";
import { THEME_OPTIONS, useThemeSetting } from "../theme/scheme";

/** Light, dark, or whatever the phone is set to. A tap saves, on this phone only. */
export default function ThemeSheet({ visible, onClose }) {
  const { setting, setSetting } = useThemeSetting();
  const choose = (value) => { setSetting(value); onClose(); };
  return (
    <Sheet visible={visible} title="Theme" cancelLabel="Close" onCancel={onClose}>
      <OptionList label="Theme" options={THEME_OPTIONS} value={setting} onChange={choose} />
    </Sheet>
  );
}
