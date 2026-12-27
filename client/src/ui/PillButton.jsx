import { c } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";

/** A small row action: Take, Log a dose, Open, Call. */
export default function PillButton({ label, onPress, kind = "primary", accessibilityLabel }) {
  const primary = kind === "primary";
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={accessibilityLabel}
      style={{
        height: size.pill,
        minWidth: size.touch,
        padding: `0 ${space[7]}px`,
        borderRadius: radius.pill,
        border: "none",
        background: primary ? c("accent") : c("accentSoft"),
        color: primary ? c("onAccent") : c("accent"),
        fontSize: 15,
        lineHeight: "21px",
        fontWeight: 600,
        cursor: "pointer",
        flexShrink: 0,
      }}
    >
      {label}
    </button>
  );
}
