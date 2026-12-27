import { useLayoutEffect, useRef } from "react";
import { c, m, textStyle } from "../theme/applyTheme";
import { radius, space, type } from "../theme/tokens";
import { METRIC_LABELS } from "../utils/metricLabels";

const NAMES = { pain: "Pain", mood: "Mood", energy: "Energy", anxiety: "Anxiety", appetite: "Appetite", sleep: "Sleep" };

// a level becomes its word (5 = best for every metric); a word passes through
const wordFor = (metric, value) => (typeof value === "number" ? METRIC_LABELS[metric]?.[value] ?? null : value ?? null);

const BARS_W = 53;
// how far a long word may shrink to stay beside the bars, as on the phone
const MIN_SCALE = 0.6;

/**
 * Keeps the word and the bars on one row: the word takes what the bars leave
 * and shrinks to fit it. Only when even the smallest size is too wide (a page
 * zoomed until a tile is tiny) do the bars go below. CSS can't fit text to a
 * box, so it is measured, again whenever the tile changes width.
 */
function useFitWord(word) {
  const row = useRef(null);
  const text = useRef(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = text.current;
      const base = type.metricValue.size;
      el.style.fontSize = `${base}px`;
      const need = el.scrollWidth;
      const room = row.current.clientWidth - BARS_W - space[3];
      const scale = need > room ? room / (need + 1) : 1; // widths are rounded, so leave one over
      const stacked = scale < MIN_SCALE;
      row.current.style.flexWrap = stacked ? "wrap" : "nowrap";
      el.style.flexBasis = stacked ? "100%" : "0px";
      if (!stacked) el.style.fontSize = `${base * scale}px`;
    };
    fit();
    if (typeof ResizeObserver === "undefined") return undefined;
    const seen = new ResizeObserver(fit);
    seen.observe(row.current);
    return () => seen.disconnect();
  }, [word]);
  return [row, text];
}

/**
 * One metric: dot and name, then today's word with the last seven days as thin
 * bars beside it. The bars never stretch: 5 wide, 3 apart, 53 in all, at any
 * tile width. The word has the rest of the row and shrinks to fit it on one
 * line. The value sits at the tile's bottom, so tiles side by side match. An
 * absent value is "—", never 0, and has no
 * highlighted bar. Only today's bar takes the metric colour. The tile is one
 * image to assistive tech, with a sentence about today.
 */
export default function MetricTile({ metric, value, week = [] }) {
  const name = NAMES[metric] ?? metric;
  const word = wordFor(metric, value);
  const [rowRef, wordRef] = useFitWord(word);
  const days = Array.from({ length: 7 }, (_, i) => week[i] ?? null);
  return (
    <div
      role="img"
      aria-label={word ? `${name} today: ${word}` : `${name} today: not logged`}
      // minWidth 0: a grid column would otherwise grow to the word instead of the word shrinking
      style={{ minWidth: 0, background: c("card"), borderRadius: radius.tile, padding: space[6], display: "flex", flexDirection: "column", gap: space[2] }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: space[2] }}>
        <span style={{ width: 8, height: 8, borderRadius: 4, background: m(metric) }} />
        <span style={{ ...textStyle("caption"), fontWeight: 600, color: m(metric) }}>{name}</span>
      </span>
      <span
        ref={rowRef}
        data-testid="metric-value"
        style={{ display: "flex", alignItems: "flex-end", columnGap: space[3], rowGap: space[2], marginTop: "auto" }}
      >
        <span
          ref={wordRef}
          style={{ ...textStyle("metricValue"), color: word ? c("ink") : c("ink2"), flexGrow: 1, flexShrink: 1, minWidth: 0, whiteSpace: "nowrap" }}
        >
          {word ?? "—"}
        </span>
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
