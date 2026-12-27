import { useRef } from "react";
import { c } from "../theme/applyTheme";
import { radius, size } from "../theme/tokens";

/**
 * A row of mutually exclusive choices. Each segment is a button that reports
 * aria-pressed; the arrow keys move the selection and the focus with it.
 */
export default function SegmentedControl({ options, value, onChange, label }) {
  const refs = useRef([]);
  const index = options.findIndex((o) => o.value === value);

  const onKeyDown = (e) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const from = index === -1 ? 0 : index;
    const next = (from + step + options.length) % options.length;
    onChange?.(options[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="group"
      aria-label={label}
      style={{
        display: "flex",
        height: size.segmented,
        padding: 3,
        gap: 2,
        borderRadius: radius.segment,
        background: c("segment"),
        boxSizing: "border-box",
      }}
    >
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange?.(o.value)}
            onKeyDown={onKeyDown}
            style={{
              flex: 1,
              border: "none",
              borderRadius: radius.segmentThumb,
              background: selected ? c("card") : "transparent",
              color: c("ink"),
              fontSize: 15,
              lineHeight: "21px",
              fontWeight: selected ? 700 : 500,
              cursor: "pointer",
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
