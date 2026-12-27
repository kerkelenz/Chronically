import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";

/**
 * A 32-tall tag. Three uses:
 *  - plain: just `label`;
 *  - removable: `onRemove` adds a 44-square remove control over the chip's edge;
 *  - toggle: `onPress` makes the whole chip a button with `selected` exposed
 *    as aria-pressed (accent fill when selected).
 *
 * `variant="outline"` is the check-in's symptom chip: 36 tall, `card` with a
 * 1px `control` border and `ink` text, or `accentSoft` with an `accent` border,
 * `accentSoftInk` and a tick when selected; 4px above and below make the 44 target. With it,
 * `onRemove` can sit beside a toggle, named by `removeLabel`.
 *
 * `variant="metric"` is a chart series toggle: selected, `accentSoft` with an `accent`
 * border, `ink` text and a short line swatch in `swatchColor` (the metric's colour);
 * unselected, a 1px `control` border, `ink2` text and no swatch. 44 target.
 * `accessibilityLabel` names a toggle whose visible label is short ("Mon" → "Monday").
 */
export default function Chip({
  label, onRemove, onPress, selected = false, variant = "filled", removeLabel, swatchColor, accessibilityLabel,
}) {
  const base = {
    display: "inline-flex",
    alignItems: "center",
    minHeight: size.chip,
    borderRadius: radius.chip,
    ...textStyle("caption"),
    fontWeight: 600,
  };

  if (variant === "metric" && onPress) {
    const H = 32;
    return (
      <button
        type="button"
        aria-pressed={selected}
        aria-label={accessibilityLabel}
        onClick={onPress}
        style={{
          ...base,
          position: "relative",
          minHeight: size.touch,
          padding: `0 ${space[5]}px`,
          gap: space[2],
          border: "none",
          background: "none",
          cursor: "pointer",
          color: selected ? c("ink") : c("ink2"),
        }}
      >
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: `${(size.touch - H) / 2}px 0`,
            borderRadius: radius.chip,
            background: selected ? c("accentSoft") : "transparent",
            border: `1px solid ${selected ? c("accent") : c("control")}`,
          }}
        />
        {selected ? (
          <span aria-hidden="true" style={{ position: "relative", width: 14, height: 3, borderRadius: 2, background: swatchColor }} />
        ) : null}
        <span style={{ position: "relative" }}>{label}</span>
      </button>
    );
  }

  if (variant === "outline" && onPress) {
    const H = 36;
    const slop = (size.touch - H) / 2;
    const plain = { border: "none", background: "none", color: "inherit", font: "inherit", cursor: "pointer", minHeight: size.touch };
    return (
      <span style={{ ...base, position: "relative", minHeight: size.touch, color: selected ? c("accentSoftInk") : c("ink"), ...textStyle("secondary"), fontWeight: selected ? 600 : 500 }}>
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: `${slop}px 0`,
            borderRadius: H / 2,
            background: selected ? c("accentSoft") : c("card"),
            border: `1px solid ${selected ? c("accent") : c("control")}`,
          }}
        />
        <button
          type="button"
          aria-pressed={selected}
          aria-label={accessibilityLabel}
          onClick={onPress}
          style={{ ...plain, position: "relative", display: "inline-flex", alignItems: "center", gap: space[2], padding: `0 ${onRemove ? space[2] : space[6]}px 0 ${space[6]}px` }}
        >
          {selected ? (
            <svg width="12" height="10" viewBox="0 0 12 10" aria-hidden="true">
              <path d="M1 5l3.5 3.5L11 1.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : null}
          {label}
        </button>
        {onRemove ? (
          <button
            type="button"
            onClick={onRemove}
            aria-label={removeLabel ?? `Remove ${label}`}
            style={{ ...plain, position: "relative", width: size.touch, marginLeft: -space[2], display: "inline-flex", alignItems: "center", justifyContent: "center" }}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        ) : null}
      </span>
    );
  }

  if (onPress) {
    return (
      <button
        type="button"
        aria-pressed={selected}
        aria-label={accessibilityLabel}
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
