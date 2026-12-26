import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";

/** A 32-tall tag. The remove control is 44 wide and tall, overlapping the chip's edge. */
export default function Chip({ label, onRemove }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        height: size.chip,
        padding: onRemove ? `0 0 0 ${space[5]}px` : `0 ${space[5]}px`,
        borderRadius: radius.chip,
        background: c("accentSoft"),
        color: c("accentSoftInk"),
        ...textStyle("caption"),
        fontWeight: 600,
      }}
    >
      {label}
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${label}`}
          style={{
            width: size.touch,
            height: size.touch,
            margin: `0 -${space[2]}px 0 -${space[3]}px`,
            border: "none",
            background: "none",
            color: "inherit",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      ) : null}
    </span>
  );
}
