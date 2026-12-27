import { useId } from "react";
import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";

// The rows a form's ListGroup is made of. The mobile twin is
// mobile/components/ui/FormRows.jsx.

const hairline = (first) => (first ? "none" : `1px solid ${c("line")}`);

/** A labelled field; the label wraps it, so it is the field's name. */
export function InputRow({ label, first, multiline = false, inputRef, ...input }) {
  const style = {
    width: "100%", boxSizing: "border-box", minHeight: size.touch,
    padding: multiline ? `${space[3]}px ${space[5]}px` : `0 ${space[5]}px`,
    borderRadius: radius.button, border: `1px solid ${c("line")}`, background: c("bg"), color: c("ink"),
    fontSize: 16, fontFamily: "inherit", resize: multiline ? "vertical" : undefined,
  };
  return (
    <div style={{ padding: `${space[5]}px ${space[7]}px`, borderTop: hairline(first) }}>
      <label>
        <span style={{ ...textStyle("caption"), fontWeight: 600, color: c("ink2"), display: "block", marginBottom: space[2] }}>{label}</span>
        {multiline ? <textarea rows={4} {...input} ref={inputRef} style={style} /> : <input type="text" {...input} ref={inputRef} style={style} />}
      </label>
    </div>
  );
}

/**
 * The whole row toggles; a checkbox with role="switch" underneath. Disabled
 * stays focusable and says so, rather than vanishing from the tab order. An
 * optional second line is the switch's description, not part of its name.
 */
export function SwitchRow({ label, sublabel, value, onChange, disabled = false, first }) {
  const hintId = useId();
  return (
    <label
      className="ui-option"
      style={{
        display: "flex", alignItems: "center", gap: space[5], minHeight: sublabel ? size.rowTwoLine : size.row, position: "relative",
        padding: `${space[2]}px ${space[7]}px`, boxSizing: "border-box", borderTop: hairline(first),
        cursor: disabled ? "default" : "pointer",
      }}
    >
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <span style={{ ...textStyle("body"), color: disabled ? c("ink2") : c("ink") }}>{label}</span>
        {sublabel ? <span id={hintId} style={{ ...textStyle("caption"), color: c("ink2") }}>{sublabel}</span> : null}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="ui-visually-hidden"
        aria-label={label}
        aria-describedby={sublabel ? hintId : undefined}
        checked={value}
        aria-disabled={disabled || undefined}
        onChange={(e) => { if (!disabled) onChange(e.target.checked); }}
      />
      <span
        aria-hidden="true"
        style={{
          width: 51, height: 31, borderRadius: 16, flexShrink: 0, position: "relative", opacity: disabled ? 0.55 : 1,
          background: value ? c("accent") : c("track"),
        }}
      >
        <span style={{ position: "absolute", top: 2, left: value ? 22 : 2, width: 27, height: 27, borderRadius: 14, background: c("card") }} />
      </span>
    </label>
  );
}

/** A row that does something rather than going somewhere: "Add a doctor". */
export function ActionRow({ label, onPress, first }) {
  return (
    <button
      type="button"
      onClick={onPress}
      style={{
        ...textStyle("body"), fontWeight: 600, color: c("accent"), background: "none", fontFamily: "inherit",
        display: "block", width: "100%", minHeight: size.row, padding: `${space[3]}px ${space[7]}px`, textAlign: "left",
        border: "none", borderTop: hairline(first), cursor: "pointer",
      }}
    >
      {label}
    </button>
  );
}
