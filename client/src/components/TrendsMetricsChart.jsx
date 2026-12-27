import { useEffect, useMemo, useRef, useState } from "react";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceArea, ReferenceLine, CartesianGrid,
} from "recharts";
import { curveCatmullRom } from "d3-shape";
import { METRIC_LABELS } from "../utils/metricLabels";
import { flareDay } from "../utils/flareHelpers";
import { axisTicks, clusterMarkers, annotationSummary } from "../utils/trendHelpers";
import { colors, metricColors, radius, space } from "../theme/tokens";
import { c, textStyle } from "../theme/applyTheme";
import { useScheme } from "../theme/scheme";
import { CHART_METRICS, seriesSentence } from "../lib/chartSeries";

const NAMES = { energy: "Energy", mood: "Mood", pain: "Pain", anxiety: "Anxiety", appetite: "Appetite", sleep: "Sleep" };
// lines shown together differ by more than hue: the first is solid, the rest dashed
const DASHES = [undefined, "6 4", "2 4", "8 3 2 3", "1 3", "10 4"];

// Recharts writes colours into SVG attributes, where CSS variables are not
// resolved everywhere, so the chart reads the token values themselves.
const scheme = () => (typeof document !== "undefined" && document.documentElement.dataset.scheme) || "light";
const tok = (name) => colors[scheme()][name];
const metricTok = (key) => metricColors[scheme()][key];

// The plot's own box inside the chart: YAxis width 32 + margin left 0, and
// margin right 5. The marker lane lines up to the same x scale.
const PLOT_LEFT = 32;
const PLOT_RIGHT = 5;
const LANE_H = 28;
const MIN_GAP_PX = 24;
const POPOVER = { background: c("card"), color: c("ink"), border: `1px solid ${c("line")}`, borderRadius: radius.button };

function reducedMotion() {
  try {
    return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** A cluster's glyph: shape carries the type, so colour is never the only signal. */
function Glyph({ items }) {
  if (items.length > 1) {
    return (
      <span
        style={{
          ...textStyle("footnote"), fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center",
          minWidth: 16, height: 16, padding: "0 4px", borderRadius: 8, background: c("ink"), color: c("card"),
        }}
      >
        {items.length}
      </span>
    );
  }
  if (items[0].type === "med") {
    return <span style={{ display: "inline-block", width: 9, height: 9, background: c("ink"), transform: "rotate(45deg)" }} />;
  }
  return <span style={{ display: "inline-block", width: 11, height: 11, borderRadius: "50%", border: `2px solid ${c("ink")}` }} />;
}

const SWATCH = {
  flares: <span style={{ display: "inline-block", width: 14, height: 10, background: c("accentSoft"), border: `1px solid ${c("accentSoftInk")}`, borderRadius: 2 }} />,
  med: <span style={{ display: "inline-block", width: 8, height: 8, background: c("ink"), transform: "rotate(45deg)" }} />,
  appt: <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: "50%", border: `2px solid ${c("ink")}` }} />,
};

/**
 * The metrics chart on an honest calendar x-axis, with flares as bands behind
 * the lines and medication changes / appointments as markers in a lane under
 * the plot. `rows` come from /api/trends/summary (logged days only); `win` is
 * the window they belong to; `metrics` the series to draw (all by default).
 */
export default function TrendsMetricsChart({ rows, win, annotations, metrics = CHART_METRICS }) {
  useScheme(); // the colours below are read from the page, so a change has to redraw
  const days = win.days;
  const [show, setShow] = useState({ flares: true, med: true, appt: true });
  const [openAt, setOpenAt] = useState(null); // the open cluster's dayIdx
  const [width, setWidth] = useState(0);
  const wrapRef = useRef(null);
  const laneRef = useRef(null);
  const animate = !reducedMotion();

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // until measured, cluster against a nominal width rather than zero
  const plotWidth = Math.max(1, (width || 600) - PLOT_LEFT - PLOT_RIGHT);
  const xPx = (idx) => PLOT_LEFT + ((idx + 0.5) / days) * plotWidth;

  const counts = {
    flares: annotations.bands.length,
    med: annotations.markers.filter((m) => m.type === "med").length,
    appt: annotations.markers.filter((m) => m.type === "appt").length,
  };
  const bands = show.flares ? annotations.bands : [];
  const markers = annotations.markers.filter((m) => show[m.type]);
  // hidden types don't count towards a badge
  const clusters = useMemo(
    () => clusterMarkers(markers, { days, plotWidth, minGapPx: MIN_GAP_PX }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [annotations, show, days, plotWidth],
  );
  const open = clusters.find((cl) => cl.dayIdx === openAt) || null;

  const ticks = axisTicks(win);
  const tickLabel = Object.fromEntries(ticks.map((t) => [t.idx, t.label]));

  // close the popover on Escape or a tap outside it
  useEffect(() => {
    if (openAt === null) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpenAt(null); };
    const onDown = (e) => { if (laneRef.current && !laneRef.current.contains(e.target)) setOpenAt(null); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [openAt]);

  // the shown series in the fixed order, so a metric's dash follows its rank
  const shown = CHART_METRICS.filter((k) => metrics.includes(k));
  const summary = annotationSummary({ bands, markers, days }) + seriesSentence(rows, shown);
  const axisTick = { fontSize: 12, fill: tok("ink2") };

  const tooltip = ({ active, payload }) => {
    if (!active || !payload || payload.length === 0) return null;
    const row = payload[0].payload;
    const band = bands.find((b) => row.x >= b.startIdx && row.x <= b.endIdx);
    const dayMarkers = markers.filter((m) => m.dayIdx === row.x);
    return (
      <div style={{ ...POPOVER, ...textStyle("footnote"), padding: `${space[3]}px ${space[5]}px` }}>
        <p style={{ margin: `0 0 ${space[1]}px`, fontWeight: 700 }}>{row.label}</p>
        {payload.filter((p) => p.value != null).map((p) => (
          <p key={p.dataKey} style={{ margin: 0 }}>
            <span aria-hidden="true" style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: p.color, marginRight: space[2] }} />
            {NAMES[p.dataKey] ?? p.dataKey}: {METRIC_LABELS[p.dataKey]?.[Math.round(p.value)] ?? p.value}
          </p>
        ))}
        {band && <p style={{ margin: `${space[1]}px 0 0` }}>Flare · day {flareDay(band.startDate, row.date)}</p>}
        {dayMarkers.map((m) => <p key={m.text} style={{ margin: `${space[0]}px 0 0`, color: c("ink2") }}>{m.text}</p>)}
      </div>
    );
  };

  // a dot on the last point only when that point is today
  const endDot = (color) => function EndDot(p) {
    if (p.payload?.date !== win.endDate || p.value == null) return <g key={`end-${p.index}`} />;
    return <circle key={`end-${p.index}`} cx={p.cx} cy={p.cy} r={4} fill={color} stroke={tok("card")} strokeWidth={2} />;
  };

  return (
    <div>
      <div ref={wrapRef} role="group" aria-label={summary} style={{ position: "relative" }}>
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={rows} margin={{ top: 5, right: PLOT_RIGHT, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={tok("line")} />
            <XAxis
              type="number"
              dataKey="x"
              domain={[-0.5, days - 0.5]}
              allowDataOverflow
              ticks={ticks.map((t) => t.idx)}
              tickFormatter={(v) => tickLabel[v] ?? ""}
              tick={axisTick}
              stroke={tok("line")}
            />
            <YAxis
              domain={[1, 5]}
              ticks={[1, 3, 5]}
              width={PLOT_LEFT}
              tick={axisTick}
              stroke={tok("line")}
              tickFormatter={(v) => ({ 1: "Bad", 3: "Mid", 5: "Good" })[v] ?? ""}
            />
            {/* behind the lines: drawn first */}
            {bands.map((b) => (
              <ReferenceArea
                key={`band-${b.startDate}`}
                x1={b.startIdx - 0.5}
                x2={b.endIdx + 0.5}
                fill={tok("accentSoft")}
                fillOpacity={1}
                strokeOpacity={0}
                ifOverflow="hidden"
                label={{ value: "Flare", position: "insideTopLeft", fontSize: 11, fill: tok("accentSoftInk") }}
              />
            ))}
            {clusters.map((cl) => (
              <ReferenceLine key={`tick-${cl.dayIdx}`} x={cl.dayIdx} stroke={tok("control")} strokeDasharray="3 3" />
            ))}
            <Tooltip content={tooltip} />
            {shown.map((key, rank) => {
              const color = metricTok(key);
              return (
                <Line
                  key={key}
                  type={curveCatmullRom.alpha(0.5)}
                  dataKey={key}
                  stroke={color}
                  strokeWidth={2}
                  strokeDasharray={DASHES[rank]}
                  dot={endDot(color)}
                  activeDot={{ r: 4, fill: color }}
                  isAnimationActive={animate}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>

        {/* the marker lane, on the plot's x scale */}
        <div ref={laneRef} style={{ position: "relative", height: LANE_H }}>
          {clusters.map((cl) => {
            const label = cl.items.map((i) => i.text).join("; ");
            return (
              <button
                key={`lane-${cl.dayIdx}`}
                type="button"
                aria-label={label}
                aria-expanded={openAt === cl.dayIdx}
                onClick={() => setOpenAt((cur) => (cur === cl.dayIdx ? null : cl.dayIdx))}
                style={{
                  position: "absolute", display: "flex", alignItems: "center", justifyContent: "center",
                  left: xPx(cl.dayIdx) - 12, top: 0, width: 24, height: LANE_H,
                  border: "none", background: "none", padding: 0, cursor: "pointer",
                }}
              >
                <Glyph items={cl.items} />
              </button>
            );
          })}
          {open && (
            <div
              role="dialog"
              aria-label="Annotations for this day"
              style={{
                ...POPOVER,
                ...textStyle("footnote"),
                position: "absolute",
                zIndex: 20,
                padding: `${space[3]}px ${space[5]}px`,
                top: LANE_H + 4,
                left: Math.min(Math.max(0, xPx(open.dayIdx) - 110), Math.max(0, (width || 600) - 230)),
                width: 220,
                maxHeight: 6 * 22,
                overflowY: open.items.length > 6 ? "auto" : "visible",
              }}
            >
              {open.items.map((i) => <p key={i.text} style={{ margin: 0, padding: "2px 0" }}>{i.text}</p>)}
            </div>
          )}
        </div>

        {/* everything above, as text, for a screen reader */}
        <ul className="ui-visually-hidden">
          {bands.map((b) => <li key={`sr-band-${b.startDate}`}>Flare: {b.label}</li>)}
          {markers.map((m) => <li key={`sr-${m.type}-${m.text}`}>{m.text}</li>)}
        </ul>
      </div>

      {(counts.flares > 0 || counts.med > 0 || counts.appt > 0) && (
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", columnGap: space[3] }}>
          {[
            { key: "flares", label: "Flares" },
            { key: "med", label: "Medication changes" },
            { key: "appt", label: "Appointments" },
          ].filter((t) => counts[t.key] > 0).map((t) => (
            <button
              key={t.key}
              type="button"
              aria-pressed={show[t.key]}
              onClick={() => { setShow((s) => ({ ...s, [t.key]: !s[t.key] })); setOpenAt(null); }}
              style={{
                ...textStyle("footnote"),
                display: "flex", alignItems: "center", gap: space[2], minHeight: 44, padding: `0 ${space[3]}px`,
                border: "none", background: "none", cursor: "pointer", color: show[t.key] ? c("ink") : c("ink2"),
              }}
            >
              <span style={{ opacity: show[t.key] ? 1 : 0.4, display: "inline-flex" }}>{SWATCH[t.key]}</span>
              {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
