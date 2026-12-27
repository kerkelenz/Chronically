import { c } from "../theme/applyTheme";

/** Progress with its meaning as text: `label` is what assistive tech reads. */
export default function ProgressBar({ value, max, label }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) * 100 : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      style={{ height: 8, borderRadius: 4, background: c("track"), overflow: "hidden" }}
    >
      <div style={{ width: `${pct}%`, height: "100%", borderRadius: 4, background: c("accent") }} />
    </div>
  );
}
