import React, { useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, PanResponder, Pressable, ScrollView } from "react-native";
import Svg, { Path, Circle, Line, Rect, Text as SvgText } from "react-native-svg";
import { catmullRomPath } from "../lib/curve";
import { dateLabelPlace } from "../lib/chartLabels";
import { METRIC_LABELS } from "../theme/metrics";
import { flareDay } from "../theme/flareHelpers";
import { axisTicks, clusterMarkers, annotationSummary } from "../theme/trendHelpers";
import { useTheme } from "../theme/useTheme";

// Series order is fixed by metric (the comparison's order), so a metric keeps
// its place, and its dash, whichever others are switched on.
export const CHART_METRICS = ["energy", "mood", "pain", "anxiety", "appetite", "sleep"];
// Lines shown together differ by more than hue: the first shown is solid, the
// second and later shown get these dashes, in metric order.
const DASHES = ["6 4", "2 4", "8 3 2 3", "1 3", "10 4"];

const CHART_HEIGHT = 240;
const PAD = { left: 34, right: 10, top: 10, bottom: 22 };
const GRID_VALUES = [1, 3, 5];
const GRID_LABELS = { 1: "Bad", 3: "Mid", 5: "Good" };
const LANE_H = 28;
// each lane marker is a 44pt target, so clusters closer than that merge and
// targets never overlap
const MIN_GAP_PX = 44;

const LONG_PRESS_MS = 250;
const MOVE_CANCEL_PX = 8; // pre-activation drift that means "scroll", not "hold"
const CARD_W = 170;

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** " Mood from 3.0 to 4.0." for each shown metric with data: the first and last day in range. */
export function seriesSummary(data, shown) {
  return CHART_METRICS.filter((k) => shown.includes(k)).map((k) => {
    const vals = data.map((r) => r[k]).filter((v) => v != null);
    if (!vals.length) return "";
    return ` ${cap(k)} from ${vals[0].toFixed(1)} to ${vals[vals.length - 1].toFixed(1)}.`;
  }).join("");
}

function Glyph({ items }) {
  const { c } = useTheme();
  if (items.length > 1) {
    return (
      <View style={[styles.badge, { backgroundColor: c.accent }]}>
        <Text style={[styles.badgeText, { color: c.onAccent }]}>{items.length}</Text>
      </View>
    );
  }
  return items[0].type === "med"
    ? <View style={[styles.diamond, { backgroundColor: c.ink }]} />
    : <View style={[styles.ring, { borderColor: c.ink }]} />;
}

const TOGGLES = [
  { key: "flares", label: "Flares" },
  { key: "med", label: "Medication changes" },
  { key: "appt", label: "Appointments" },
];

/**
 * The metrics chart on an honest calendar x-axis: day 0 is the window's first
 * day, so unlogged days take their real width. `data` holds logged days only
 * (from /api/trends/summary), each with `x` = its day index in `win`. Flares are bands
 * behind the lines; medication changes and appointments are markers in a lane
 * under the plot — outside the scrub's touch area, so tapping one never
 * starts a scrub.
 */
export default function MetricsLineChart({ data, width, win, bands = [], markers = [], shown = CHART_METRICS }) {
  const { c, m } = useTheme();
  const days = win.days;
  const height = CHART_HEIGHT;
  const plotW = width - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;
  const n = data.length;

  // the column for day i spans i−0.5 … i+0.5
  const xFn = (idx) => PAD.left + ((idx + 0.5) / days) * plotW;
  const yFn = (v) => PAD.top + (1 - (v - 1) / 4) * plotH;

  const [show, setShow] = useState({ flares: true, med: true, appt: true });
  const [openAt, setOpenAt] = useState(null);

  const counts = {
    flares: bands.length,
    med: markers.filter((m) => m.type === "med").length,
    appt: markers.filter((m) => m.type === "appt").length,
  };
  const visibleBands = show.flares ? bands : [];
  const visibleMarkers = useMemo(() => markers.filter((m) => show[m.type]), [markers, show]);
  // hidden types don't count towards a badge
  const clusters = useMemo(
    () => clusterMarkers(visibleMarkers, { days, plotWidth: plotW, minGapPx: MIN_GAP_PX }),
    [visibleMarkers, days, plotW],
  );
  const open = clusters.find((c) => c.dayIdx === openAt) || null;

  // ── The expensive drawing, rebuilt only when the data or size changes — a
  //    scrub sets state on every move and must not redraw a year of paths
  const series = useMemo(() => {
    const on = CHART_METRICS.filter((k) => shown.includes(k));
    return on.map((key, rank) => ({ key, color: m[key], dash: rank === 0 ? undefined : DASHES[(rank - 1) % DASHES.length] }));
  }, [shown, m]);

  const seriesPaths = useMemo(() => series.map(({ key, color, dash }) => {
    // Split each series into contiguous runs at null gaps, then draw a
    // Catmull-Rom curve per run. Rows are logged days only, so a run carries
    // straight on across unlogged days and breaks only at a null.
    const runs = [];
    let run = [];
    data.forEach((pt) => {
      const v = pt[key];
      if (v === null || v === undefined) {
        if (run.length) { runs.push(run); run = []; }
      } else {
        run.push({ x: PAD.left + ((pt.x + 0.5) / days) * plotW, y: PAD.top + (1 - (v - 1) / 4) * plotH });
      }
    });
    if (run.length) runs.push(run);
    const d = runs.filter((r) => r.length > 1).map((r) => catmullRomPath(r)).join(" ");
    const nonNull = runs.reduce((s, r) => s + r.length, 0);
    const single = nonNull === 1 ? runs.find((r) => r.length === 1)[0] : null;
    // today's value gets an end-dot in the series colour
    const last = data[data.length - 1];
    const todayPt = last && last.x === days - 1 && last[key] != null
      ? { x: PAD.left + ((last.x + 0.5) / days) * plotW, y: PAD.top + (1 - (last[key] - 1) / 4) * plotH }
      : null;
    return { key, color, dash, d, single, todayPt };
  }), [series, data, days, plotW, plotH]);

  const xLabels = useMemo(
    () => axisTicks(win, 5).map((t) => ({ ...t, x: PAD.left + ((t.idx + 0.5) / win.days) * plotW })),
    [win, plotW],
  );

  const bandRects = useMemo(() => visibleBands.map((b) => {
    const x1 = Math.max(PAD.left, PAD.left + (b.startIdx / days) * plotW);
    const x2 = Math.min(PAD.left + plotW, PAD.left + ((b.endIdx + 1) / days) * plotW);
    return { key: b.startDate, x: x1, w: Math.max(1, x2 - x1) };
  }), [visibleBands, days, plotW]);

  // ── Long-press → scrub inspector ────────────────────────────────────────────
  const [activeIndex, setActiveIndex] = useState(null);
  // fresh geometry for the once-created PanResponder to read
  const geom = useRef({ data, plotW, days });
  geom.current = { data, plotW, days };
  const timerRef = useRef(null);
  const activatedRef = useRef(false);
  const startLocX = useRef(0);  // touch X relative to the chart at grant
  const startPageX = useRef(0); // touch X in screen coords at grant

  // the nearest logged day to a finger, by day index
  const idxFromX = (x) => {
    const g = geom.current;
    if (g.data.length === 0) return null;
    const day = ((x - PAD.left) / g.plotW) * g.days - 0.5;
    let best = 0;
    g.data.forEach((row, i) => {
      if (Math.abs(row.x - day) < Math.abs(g.data[best].x - day)) best = i;
    });
    return best;
  };
  const cancelTimer = () => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
  };
  const dismiss = () => {
    cancelTimer();
    activatedRef.current = false;
    setActiveIndex(null);
  };

  const pan = useRef(
    PanResponder.create({
      // claim the touch so we get grant/move/release, but yield to the
      // ScrollView (below) until the long-press fires
      onStartShouldSetPanResponder: () => true,
      // before activation, let the ScrollView take the gesture to scroll;
      // once active, refuse so the scrub isn't stolen
      onPanResponderTerminationRequest: () => !activatedRef.current,
      onShouldBlockNativeResponder: () => false,

      onPanResponderGrant: (evt, g) => {
        startLocX.current = evt.nativeEvent.locationX;
        startPageX.current = g.x0;
        activatedRef.current = false;
        setOpenAt(null);
        cancelTimer();
        timerRef.current = setTimeout(() => {
          activatedRef.current = true;
          setActiveIndex(idxFromX(startLocX.current));
        }, LONG_PRESS_MS);
      },

      onPanResponderMove: (evt, g) => {
        // map absolute drag back onto the chart-relative X (reliable during move)
        const x = startLocX.current + (g.moveX - startPageX.current);
        if (!activatedRef.current) {
          // moved before the hold landed → it's a scroll/swipe, abandon
          if (Math.abs(g.dx) > MOVE_CANCEL_PX || Math.abs(g.dy) > MOVE_CANCEL_PX) {
            cancelTimer();
          }
          return;
        }
        setActiveIndex(idxFromX(x));
      },

      onPanResponderRelease: dismiss,
      onPanResponderTerminate: dismiss,
    })
  ).current;

  // ── Active-inspector derived values (render only) ───────────────────────────
  const active =
    activeIndex != null && activeIndex >= 0 && activeIndex < n ? activeIndex : null;
  let guideX = 0;
  let presentSeries = [];
  let cardStyle = null;
  let activeBand = null;
  let activeMarkers = [];
  if (active != null) {
    const row = data[active];
    guideX = xFn(row.x);
    presentSeries = series.filter(({ key }) => row[key] != null);
    activeBand = visibleBands.find((b) => row.x >= b.startIdx && row.x <= b.endIdx) || null;
    activeMarkers = visibleMarkers.filter((m) => m.dayIdx === row.x);
    const ys = presentSeries.map(({ key }) => yFn(row[key]));
    const avgY = ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : PAD.top;
    const dropLow = avgY < PAD.top + plotH / 3; // data sits high → drop card low
    const left = Math.max(0, Math.min(width - CARD_W, guideX - CARD_W / 2));
    cardStyle = {
      left,
      width: CARD_W,
      ...(dropLow ? { bottom: PAD.bottom + 4 } : { top: PAD.top + 4 }),
    };
  }

  // the annotations' sentence, then each shown metric's first and last value
  const summary = annotationSummary({ bands: visibleBands, markers: visibleMarkers, days }) + seriesSummary(data, shown);

  return (
    <View>
      <View
        {...pan.panHandlers}
        accessible
        accessibilityRole="image"
        accessibilityLabel={summary}
      >
        <Svg width={width} height={height}>
          {/* Flare bands, behind everything else */}
          {bandRects.map((b) => (
            <React.Fragment key={`band-${b.key}`}>
              <Rect x={b.x} y={PAD.top} width={b.w} height={plotH} fill={c.accentSoft} />
              {b.w >= 30 ? (
                <SvgText x={b.x + 4} y={PAD.top + 12} fontSize={11} fill={c.accentSoftInk} fontWeight="600">
                  Flare
                </SvgText>
              ) : null}
            </React.Fragment>
          ))}

          {/* Gridlines + Y labels */}
          {GRID_VALUES.map((v) => {
            const gy = yFn(v);
            return (
              <React.Fragment key={v}>
                <Line
                  x1={PAD.left}
                  y1={gy}
                  x2={width - PAD.right}
                  y2={gy}
                  stroke={c.line}
                  strokeWidth={1}
                />
                <SvgText
                  x={PAD.left - 4}
                  y={gy + 4}
                  fontSize={11}
                  fill={c.ink2}
                  textAnchor="end"
                >
                  {GRID_LABELS[v]}
                </SvgText>
              </React.Fragment>
            );
          })}

          {/* Marker ticks up through the plot */}
          {clusters.map((cl) => (
            <Line
              key={`tick-${cl.dayIdx}`}
              x1={xFn(cl.dayIdx)}
              y1={PAD.top}
              x2={xFn(cl.dayIdx)}
              y2={PAD.top + plotH}
              stroke={c.control}
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          ))}

          {/* X labels: calendar dates across the window (date string split — no new Date()) */}
          {xLabels.map((t) => (
            <SvgText
              key={t.idx}
              {...dateLabelPlace(t.x, t.label, width)}
              y={height - 4}
              fontSize={11}
              fill={c.ink2}
            >
              {t.label}
            </SvgText>
          ))}

          {/* Series: path with gaps at null values; single-point dot */}
          {seriesPaths.map(({ key, color, dash, d, single, todayPt }) => (
            <React.Fragment key={key}>
              {d ? (
                <Path
                  d={d}
                  stroke={color}
                  strokeWidth={2}
                  strokeDasharray={dash}
                  fill="none"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ) : null}
              {single ? <Circle cx={single.x} cy={single.y} r={3} fill={color} /> : null}
              {todayPt && !single ? <Circle cx={todayPt.x} cy={todayPt.y} r={3.5} fill={color} /> : null}
            </React.Fragment>
          ))}

          {/* Inspector guideline + per-series dots (active only) */}
          {active != null && (
            <React.Fragment>
              <Line
                x1={guideX}
                y1={PAD.top}
                x2={guideX}
                y2={PAD.top + plotH}
                stroke={c.control}
                strokeWidth={1}
              />
              {presentSeries.map(({ key, color }) => (
                <Circle
                  key={key}
                  cx={guideX}
                  cy={yFn(data[active][key])}
                  r={3.5}
                  fill={color}
                  stroke={c.card}
                  strokeWidth={1.5}
                />
              ))}
            </React.Fragment>
          )}
        </Svg>

        {/* Value card — real Views/Text, above the SVG */}
        {active != null && (
          <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }, cardStyle]}>
            <Text style={[styles.cardHeader, { color: c.ink }]}>{xLabelFor(data[active].date)}</Text>
            {presentSeries.map(({ key, color }) => {
              const v = data[active][key];
              const label = METRIC_LABELS[key]?.[Math.round(v)] ?? Math.round(v);
              return (
                <View key={key} style={styles.cardRow}>
                  <View style={[styles.cardDot, { backgroundColor: color }]} />
                  <Text style={[styles.cardName, { color: c.ink2 }]}>{cap(key)}</Text>
                  <Text style={[styles.cardValue, { color: c.ink }]}>{label}</Text>
                </View>
              );
            })}
            {activeBand ? (
              <Text style={[styles.cardNote, { color: c.ink }]}>Flare · day {flareDay(activeBand.startDate, data[active].date)}</Text>
            ) : null}
            {activeMarkers.map((mk) => (
              <Text key={mk.text} style={[styles.cardNote, { color: c.ink }]}>{mk.text}</Text>
            ))}
          </View>
        )}
      </View>

      {/* Marker lane — outside the scrub's touch area */}
      <View style={{ height: LANE_H }}>
        {clusters.map((c) => (
          <Pressable
            key={`lane-${c.dayIdx}`}
            onPress={() => setOpenAt((cur) => (cur === c.dayIdx ? null : c.dayIdx))}
            style={[styles.laneTarget, { left: xFn(c.dayIdx) - 22 }]}
            hitSlop={{ top: 8, bottom: 8 }}
            accessibilityRole="button"
            accessibilityLabel={c.items.map((i) => i.text).join("; ")}
            accessibilityState={{ expanded: openAt === c.dayIdx }}
          >
            <Glyph items={c.items} />
          </Pressable>
        ))}
      </View>
      {open ? (
        <View style={[styles.popover, { backgroundColor: c.card, borderColor: c.line }]}>
          <ScrollView style={{ maxHeight: 6 * 22 }} scrollEnabled={open.items.length > 6} nestedScrollEnabled>
            {open.items.map((i) => (
              <Text key={i.text} style={[styles.popoverText, { color: c.ink }]}>{i.text}</Text>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Annotation toggles — only for types that have something in range */}
      {counts.flares + counts.med + counts.appt > 0 ? (
        <View style={styles.toggles}>
          {TOGGLES.filter((t) => counts[t.key] > 0).map((t) => (
            <Pressable
              key={t.key}
              onPress={() => { setShow((s) => ({ ...s, [t.key]: !s[t.key] })); setOpenAt(null); }}
              style={[styles.toggle, !show[t.key] && styles.toggleOff]}
              accessibilityRole="switch"
              accessibilityState={{ checked: show[t.key] }}
              accessibilityLabel={t.label}
            >
              {t.key === "flares"
                ? <View style={[styles.bandSwatch, { backgroundColor: c.accentSoft, borderColor: c.accentSoftInk }]} />
                : t.key === "med"
                  ? <View style={[styles.diamondSmall, { backgroundColor: c.ink }]} />
                  : <View style={[styles.ringSmall, { borderColor: c.ink }]} />}
              <Text style={[styles.toggleText, { color: c.ink2 }]}>{t.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function xLabelFor(dateStr) {
  const [, m, d] = dateStr.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

const styles = StyleSheet.create({
  // Marker lane
  laneTarget: {
    position: "absolute",
    top: 0,
    width: 44,
    height: LANE_H,
    alignItems: "center",
    justifyContent: "center",
  },
  diamond: { width: 9, height: 9, transform: [{ rotate: "45deg" }] },
  ring: { width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
  badge: {
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontSize: 12, fontWeight: "700" },
  popover: {
    marginTop: 4,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  popoverText: { fontSize: 13, lineHeight: 18, paddingVertical: 3 },

  // Toggles
  toggles: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginTop: 4 },
  toggle: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 6 },
  toggleOff: { opacity: 0.45 },
  toggleText: { fontSize: 13 },
  bandSwatch: { width: 14, height: 10, borderRadius: 2, borderWidth: 1 },
  diamondSmall: { width: 8, height: 8, transform: [{ rotate: "45deg" }] },
  ringSmall: { width: 10, height: 10, borderRadius: 5, borderWidth: 2 },

  // Inspector card
  card: {
    position: "absolute",
    maxWidth: 190,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  cardHeader: {
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 6,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 3,
  },
  cardDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  cardName: {
    fontSize: 13,
    flex: 1,
  },
  cardValue: {
    fontSize: 13,
    fontWeight: "700",
  },
  cardNote: {
    fontSize: 13,
    marginTop: 4,
  },
});
