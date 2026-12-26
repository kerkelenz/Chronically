import { Pressable, Text } from "react-native";
import { useTheme } from "../../theme/useTheme";

/**
 * The four button kinds. `busy` disables it and swaps the label for
 * `busyLabel` ("Saving…"), so the change is read out as text, not a spinner.
 * `footer` is the full-width 52 button at the bottom of a screen; `fill`
 * stretches an ordinary 48 button to its container (two side by side).
 * `accessibilityLabel` replaces the spoken name when the visible label alone
 * would be unclear ("It's eased" → "End this flare").
 * `accessibilityRole` is "button" unless the press opens somewhere else
 * ("link", as the support link on a check-in toast does).
 */
export default function Button({
  kind = "primary", label, onPress, busy = false, busyLabel, disabled = false, footer = false,
  fill = false, accessibilityLabel, accessibilityRole = "button", tone,
}) {
  const { c, radius, size, space } = useTheme();
  const kinds = {
    primary: { bg: c.accent, fg: c.onAccent },
    soft: { bg: c.accentSoft, fg: c.accent },
    text: { bg: "transparent", fg: c.accent },
    destructive: { bg: "transparent", fg: c.destructive },
  };
  const { bg } = kinds[kind];
  // a text button directly on the screen background uses onBgLink (docs/DESIGN.md)
  const fg = tone === "onBackground" && kind === "text" ? c.onBgLink : kinds[kind].fg;
  const off = disabled || busy;
  const text = busy && busyLabel ? busyLabel : label;
  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={busy && busyLabel ? busyLabel : accessibilityLabel ?? text}
      accessibilityState={{ disabled: off, busy }}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => ({
        minHeight: kind === "text" ? size.touch : footer ? size.footerButton : size.button,
        alignSelf: footer || fill ? "stretch" : "flex-start",
        paddingHorizontal: space[8],
        borderRadius: footer ? radius.footerButton : radius.button,
        backgroundColor: bg,
        alignItems: "center",
        justifyContent: "center",
        opacity: off ? 0.55 : pressed ? 0.8 : 1,
      })}
    >
      <Text style={{ color: fg, fontSize: 16, lineHeight: 21, fontWeight: "600" }}>{text}</Text>
    </Pressable>
  );
}
