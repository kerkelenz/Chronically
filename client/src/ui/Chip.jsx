import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";

/**
 * A 32-tall tag. Three uses:
 *  - plain: just `label`;
 *  - removable: `onRemove` adds a 44-square remove control over the chip's edge;
 *  - toggle: `onPress` makes the whole chip a button with `selected` exposed
 *    as aria-pressed (accent fill when selected).
 */
export default function Chip({ label, onRemove, onPress, selected = false }) {
  const base = {
    display: "inline-flex",
    alignItems: "center",
    minHeight: size.chip,
    borderRadius: radius.chip,
    ...textStyle("caption"),
    fontWeight: 600,
  };

  if (onPress) {
    return (
      <button
        type="button"
        aria-pressed={selected}
        onClick={onPress}
        style={{
          ...base,
          // the visible chip stays 32 tall; padding and margins give a 44 target
          padding: `${space[3]}px ${space[5]}px`,
          margin: `-${space[2]}px 0`,
          border: "none",
          background: "none",
          cursor: "pointer",
          color: selected ? c("onAccent") : c("accentSoftInk"),
          minHeight: size.touch,
          position: "relative",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: `${(size.touch - size.chip) / 2}px 0`,
            borderRadius: radius.chip,
            background: selected ? c("accent") : c("accentSoft"),
          }}
        />
        <span style={{ position: "relative" }}>{label}</span>
      </button>
    );
  }

  return (
    <span
      style={{
        ...base,
        padding: onRemove ? `0 0 0 ${space[5]}px` : `0 ${space[5]}px`,
        background: c("accentSoft"),
        color: c("accentSoftInk"),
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
