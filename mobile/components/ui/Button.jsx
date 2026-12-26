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
 * ("link", as the support link on a check-in toast does). `pressed` makes it
 * a toggle that is on: selected state exposed, and a soft button fills with
 * the accent (one of a few choices, such as a reflection's answer).
 */
export default function Button({
  kind = "primary", label, onPress, busy = false, busyLabel, disabled = false, footer = false,
  fill = false, accessibilityLabel, accessibilityRole = "button", tone, pressed: on,
}) {
  const { c, radius, size, space } = useTheme();
  const kinds = {
    primary: { bg: c.accent, fg: c.onAccent },
    soft: { bg: c.accentSoft, fg: c.accent },
    text: { bg: "transparent", fg: c.accent },
    destructive: { bg: "transparent", fg: c.destructive },
  };
  const filled = on && kind === "soft";
  const bg = filled ? c.accent : kinds[kind].bg;
  // a text button directly on the screen background uses onBgLink (docs/DESIGN.md)
  const fg = filled ? c.onAccent : tone === "onBackground" && kind === "text" ? c.onBgLink : kinds[kind].fg;
  const off = disabled || busy;
  const text = busy && busyLabel ? busyLabel : label;
  return (
    <Pressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={busy && busyLabel ? busyLabel : accessibilityLabel ?? text}
      accessibilityState={on === undefined ? { disabled: off, busy } : { disabled: off, busy, selected: !!on }}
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
      <Text style={{ color: fg, fontSize: 16, lineHeight: 21, fontWeight: "600", textAlign: "center" }}>{text}</Text>
    </Pressable>
  );
}
