import { c, m, textStyle } from "../theme/applyTheme";
import { radius, space } from "../theme/tokens";
import { METRIC_LABELS } from "../utils/metricLabels";

const NAMES = { pain: "Pain", mood: "Mood", energy: "Energy", anxiety: "Anxiety", appetite: "Appetite", sleep: "Sleep" };

// a level becomes its word (5 = best for every metric); a word passes through
const wordFor = (metric, value) => (typeof value === "number" ? METRIC_LABELS[metric]?.[value] ?? null : value ?? null);

/**
 * One metric: dot and name, then today's word with the last seven days as thin
 * bars beside it. The bars never stretch: 5 wide, 3 apart, 53 in all, at any
 * tile width. A word too long to share the row (large text, narrow tile) wraps
 * above them; nothing truncates. An absent value is "—", never 0, and has no
 * highlighted bar. Only today's bar takes the metric colour. The tile is one
 * image to assistive tech, with a sentence about today.
 */
export default function MetricTile({ metric, value, week = [] }) {
  const name = NAMES[metric] ?? metric;
  const word = wordFor(metric, value);
  const days = Array.from({ length: 7 }, (_, i) => week[i] ?? null);
  return (
    <div
      role="img"
      aria-label={word ? `${name} today: ${word}` : `${name} today: not logged`}
      style={{ background: c("card"), borderRadius: radius.tile, padding: space[6], display: "flex", flexDirection: "column", gap: space[2] }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: space[2] }}>
        <span style={{ width: 8, height: 8, borderRadius: 4, background: m(metric) }} />
        <span style={{ ...textStyle("caption"), fontWeight: 600, color: m(metric) }}>{name}</span>
      </span>
      <span style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", columnGap: space[3], rowGap: space[2] }}>
        <span style={{ ...textStyle("metricValue"), color: word ? c("ink") : c("ink2"), maxWidth: "100%" }}>{word ?? "—"}</span>
        <span
          aria-hidden="true"
          data-testid="metric-bars"
          style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 24, flexShrink: 0, marginLeft: "auto" }}
        >
          {days.map((d, i) => (
            <span
              key={i}
              style={{
                width: 5,
                height: d == null ? 3 : 4 + d * 4,
                borderRadius: 2.5,
                background: i === 6 && d != null && word ? m(metric) : c("track"),
              }}
            />
          ))}
        </span>
      </span>
    </div>
  );
}
