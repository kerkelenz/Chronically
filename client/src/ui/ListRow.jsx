import { c, textStyle } from "../theme/applyTheme";
import { size, space } from "../theme/tokens";

export function Chevron() {
  return (
    <svg width="8" height="14" viewBox="0 0 8 14" aria-hidden="true" style={{ flexShrink: 0, color: c("control") }}>
      <path d="M1 1l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * One row of a ListGroup. With onPress or href the whole row is a single
 * button or link; its minimum height (50, or 60 with a sublabel) is above the
 * 44 target. `accessibilityLabel` replaces the row's accessible name when the
 * visible text alone would be ambiguous ("Edit the 9:40 AM check-in"); a row
 * with one and no onPress or href is a single element (role="group", its
 * visible parts hidden from assistive tech). `leading` sits before the label
 * (a metric dot on the check-in review). `disabled` turns the row off: not
 * pressable, exposed as disabled, label and value in ink2. `sublabelTone`
 * "caution" draws the sublabel in caution at 600 (low supply); "default" is ink2.
 * `expanded` marks a row that opens something in place beneath it, and says
 * whether it is open. `newTab` opens an `href` in a new tab.
 */
export default function ListRow({
  label, value, sublabel, onPress, href, chevron, trailing, destructive, first, accessibilityLabel, leading,
  disabled = false, sublabelTone = "default", expanded, newTab = false,
}) {
  const labelColor = disabled ? c("ink2") : destructive ? c("destructive") : c("ink");
  const body = (
    <>
      {leading ?? null}
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <span style={{ ...textStyle("body"), color: labelColor }}>{label}</span>
        {sublabel ? (
          <span
            style={{
              ...textStyle("caption"),
              ...(sublabelTone === "caution" ? { color: c("caution"), fontWeight: 600 } : { color: c("ink2") }),
            }}
          >
            {sublabel}
          </span>
        ) : null}
      </span>
      {value != null && value !== "" ? (
        <span style={{ ...textStyle("secondary"), color: c("ink2"), textAlign: "right", maxWidth: "60%" }}>{value}</span>
      ) : null}
      {trailing ?? null}
      {chevron ? <Chevron /> : null}
    </>
  );
  const style = {
    display: "flex",
    alignItems: "center",
    gap: space[5],
    width: "100%",
    minHeight: sublabel ? size.rowTwoLine : size.row,
    padding: `${space[3]}px ${space[7]}px`,
    // a hairline between rows, never around the group
    borderStyle: "solid",
    borderColor: c("line"),
    borderWidth: first ? 0 : "1px 0 0 0",
    background: "none",
    color: "inherit",
    font: "inherit",
    textAlign: "left",
    textDecoration: "none",
    boxSizing: "border-box",
  };
  if (href && !disabled) {
    return (
      <a href={href} aria-label={accessibilityLabel} style={style} {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : null)}>
        {body}
      </a>
    );
  }
  if (onPress) {
    return (
      <button
        type="button"
        onClick={onPress}
        disabled={disabled}
        aria-expanded={expanded}
        aria-label={accessibilityLabel}
        style={{ ...style, cursor: disabled ? "default" : "pointer" }}
      >
        {body}
      </button>
    );
  }
  // a row that only shows something can still have one accessible name
  if (accessibilityLabel) {
    return (
      <div role="group" aria-label={accessibilityLabel} aria-disabled={disabled || undefined} style={style}>
        <span aria-hidden="true" style={{ display: "contents" }}>{body}</span>
      </div>
    );
  }
  return <div style={style}>{body}</div>;
}
