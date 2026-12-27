import { useId, useRef } from "react";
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
 *
 * `onPreview` is for lists where choosing commits at once (the check-in moves
 * on as soon as an answer is picked). With it, the arrow keys only move the
 * selection, reported through onPreview, so a keyboard user can look through
 * the answers without being carried past them; a click, Space or Enter
 * commits through onChange. Without it, every change is onChange, as before.
 *
 * An option's `sublabel` is a second line, read after its label.
 */
export default function OptionList({ options, value, onChange, onPreview, label }) {
  const name = useId();
  // set by an arrow key, read by the change event the browser fires for it
  const arrowed = useRef(false);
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
                aria-label={o.sublabel ? `${o.label}. ${o.sublabel}` : undefined}
                value={String(o.value)}
                checked={checked}
                onKeyDown={(e) => {
                  if (!onPreview) return;
                  if (e.key.startsWith("Arrow")) arrowed.current = true;
                  else if (e.key === "Enter") { e.preventDefault(); onChange?.(o.value); }
                }}
                onClick={() => {
                  // Space on, or a click of, the already-checked answer fires no change
                  if (onPreview && checked && !arrowed.current) onChange?.(o.value);
                }}
                onChange={() => {
                  if (onPreview && arrowed.current) { arrowed.current = false; onPreview(o.value); return; }
                  onChange?.(o.value);
                }}
              />
              {o.level != null ? <LevelGlyph level={o.level} /> : null}
              <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                <span style={{ ...textStyle("body"), fontWeight: checked ? 700 : 500, color: c("ink") }}>{o.label}</span>
                {o.sublabel ? <span style={{ ...textStyle("caption"), color: c("ink2") }}>{o.sublabel}</span> : null}
              </span>
              <Radio checked={checked} />
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
