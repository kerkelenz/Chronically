import { c } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";

const KINDS = {
  primary: { background: c("accent"), color: c("onAccent") },
  soft: { background: c("accentSoft"), color: c("accent") },
  text: { background: "transparent", color: c("accent") },
  destructive: { background: "transparent", color: c("destructive") },
};

/**
 * The four button kinds. `busy` disables it and swaps the label for
 * `busyLabel` ("Saving…"), so the change is announced as text, not a spinner.
 * `footer` is the full-width 52 button at the bottom of a screen; `fill`
 * stretches an ordinary 48 button to its container (two side by side).
 * `accessibilityLabel` replaces the accessible name when the visible label
 * alone would be unclear ("It's eased" → "End this flare"). `pressed` makes it a
 * toggle (aria-pressed); a pressed soft button fills with the accent.
 */
export default function Button({
  kind = "primary", label, onPress, busy = false, busyLabel, disabled = false, footer = false,
  fill = false, accessibilityLabel, tone, pressed,
}) {
  const off = disabled || busy;
  const height = kind === "text" ? size.touch : footer ? size.footerButton : size.button;
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={off}
      aria-busy={busy || undefined}
      aria-pressed={pressed === undefined ? undefined : !!pressed}
      aria-label={busy && busyLabel ? undefined : accessibilityLabel}
      style={{
        ...KINDS[kind],
        // a text button directly on the screen background uses onBgLink (docs/DESIGN.md)
        ...(tone === "onBackground" && kind === "text" ? { color: c("onBgLink") } : null),
        ...(pressed && kind === "soft" ? KINDS.primary : null),
        height,
        width: footer || fill ? "100%" : undefined,
        padding: `0 ${space[8]}px`,
        borderRadius: footer ? radius.footerButton : radius.button,
        border: "none",
        fontSize: 16,
        lineHeight: "21px",
        fontWeight: 600,
        cursor: off ? "default" : "pointer",
        opacity: off ? 0.55 : 1,
      }}
    >
      {busy && busyLabel ? busyLabel : label}
    </button>
  );
}
