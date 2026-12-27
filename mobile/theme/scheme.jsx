// Which scheme the app renders in: the choice made in Profile, or the device's
// own setting. The choice is kept on this device only (lib/storage.js), never
// on the account. The web twin is client/src/theme/scheme.js.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Appearance, StatusBar, useColorScheme } from "react-native";
import { SystemBars } from "react-native-edge-to-edge";
import { getThemeSetting, setThemeSetting } from "../lib/storage";

export const THEME_OPTIONS = [
  { value: "system", label: "Match device", sublabel: "Follows your phone's setting" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];
export const themeLabel = (setting) => (THEME_OPTIONS.find((o) => o.value === setting) || THEME_OPTIONS[0]).label;

/** The scheme for a setting: the choice itself, or the device's, where anything but "dark" is light. */
export function resolveScheme(setting, device) {
  if (setting === "light" || setting === "dark") return setting;
  return device === "dark" ? "dark" : "light";
}

export const ThemeSettingContext = createContext({ setting: "system", setSetting: () => {} });

export const useThemeSetting = () => useContext(ThemeSettingContext);

/** "light" or "dark". A change re-renders everything that reads the theme. */
export function useScheme() {
  const { setting } = useThemeSetting();
  return resolveScheme(setting, useColorScheme());
}

/**
 * Reads the stored choice before anything is drawn, so a phone set one way
 * never flashes the other. `onReady` runs once it is known; until then
 * nothing renders and the splash screen stays up.
 */
export function ThemeProvider({ children, onReady }) {
  const [setting, setState] = useState(null);

  useEffect(() => {
    let live = true;
    getThemeSetting().then((stored) => {
      if (!live) return;
      setState(stored);
      onReady?.();
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setSetting = useCallback((next) => {
    setState(next);
    setThemeSetting(next);
  }, []);

  const value = useMemo(() => ({ setting, setSetting }), [setting, setSetting]);
  if (setting === null) return null;
  return <ThemeSettingContext.Provider value={value}>{children}</ThemeSettingContext.Provider>;
}

/**
 * What the system draws around the app: the status bar, Android's navigation
 * buttons, and, through Appearance, the keyboard, alerts and Android's date
 * dialogs, which take no colours from us. The auth screens are always light:
 * they look the same in both schemes, so what surrounds them does too.
 */
export function SystemChrome({ onAuth }) {
  const { setting } = useThemeSetting();
  const scheme = useScheme();
  const forced = onAuth ? "light" : setting === "system" ? null : setting;

  useEffect(() => { Appearance.setColorScheme(forced); }, [forced]);

  const dark = !onAuth && scheme === "dark";
  return (
    <>
      <StatusBar barStyle={dark ? "light-content" : "dark-content"} />
      <SystemBars style={{ navigationBar: dark ? "light" : "dark" }} />
    </>
  );
}
