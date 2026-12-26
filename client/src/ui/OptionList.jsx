import { useId } from "react";
import { c, textStyle } from "../theme/applyTheme";
import { size, space } from "../theme/tokens";

/** Five bars, `level` of them filled: how much the answer is, at a glance. */
export function LevelGlyph({ level }) {
  return (
    <span aria-hidden="true" style={{ display: "inline-flex", alignItems: "flex-end", gap: 2, height: 18, flexShrink: 0 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          style={{ width: 4, height: 6 + n * 2.4, borderRadius: 2, background: n <= (level ?? 0) ? c("accent") : c("track") }}
        />
      ))}
    </span>
  );
}

function Radio({ checked }) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: size.radio,
        height: size.radio,
        borderRadius: size.radio / 2,
        boxSizing: "border-box",
        border: checked ? "none" : `2px solid ${c("control")}`,
        background: checked ? c("accent") : "transparent",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {checked ? (
        <svg width="12" height="10" viewBox="0 0 12 10">
          <path d="M1 5l3.5 3.5L11 1.5" fill="none" stroke={c("onAccent")} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null}
    </span>
  );
}

/**
 * The check-in answer list: real radio inputs, one name per list, drawn as
 * rows. The inputs stay in the page for keyboards and screen readers.
 */
export default function OptionList({ options, value, onChange, label }) {
  const name = useId();
  return (
    <fieldset style={{ border: "none", margin: 0, padding: 0, minWidth: 0 }}>
      <legend className="ui-visually-hidden">{label}</legend>
      <div style={{ background: c("card"), borderRadius: 20, overflow: "hidden" }}>
        {options.map((o, i) => {
          const checked = o.value === value;
          return (
            <label
              key={o.value}
              className="ui-option"
              style={{
                display: "flex",
                alignItems: "center",
                gap: space[5],
                minHeight: size.row + 6,
                padding: `${space[3]}px ${space[7]}px`,
                borderTop: i === 0 ? "none" : `1px solid ${c("line")}`,
                cursor: "pointer",
                position: "relative",
              }}
            >
              <input
                type="radio"
                className="ui-visually-hidden"
                name={name}
                value={String(o.value)}
                checked={checked}
                onChange={() => onChange?.(o.value)}
              />
              <LevelGlyph level={o.level} />
              <span style={{ ...textStyle("body"), fontWeight: checked ? 700 : 500, color: c("ink"), flex: 1 }}>{o.label}</span>
              <Radio checked={checked} />
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
