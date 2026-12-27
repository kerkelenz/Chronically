// The doctor report's trend chart, as plain data: one small panel per metric,
// all on one date axis. The phone's report draws it as SVG (lib/reportData.js)
// and the web's on a canvas (utils/generateReport.js); every position, word and
// colour is decided here, so the two can't show different charts.
//
// It has to survive a black-and-white printer and a photocopy, so nothing in it
// depends on colour: each metric has its own panel, lines are black, and a
// flare is a hatch of lines rather than a tint.
//
// No imports: the two platforms reach their helpers by different paths, which
// would break byte-identity. Callers pass METRIC_LABELS, chartLabelStep's
// answer and the flares in.
//
// Kept byte-identical: mobile/theme/reportChart.js and
// client/src/utils/reportChart.js.

export const CHART_ABOVE = "Higher is better, for every measure.";
export const CHART_BELOW = "Each panel shows one measure. A break in a line means no answer that day.";

const INK = "#000000";   // lines, dots, metric names
const LABEL = "#555555"; // every other word, and the date ticks
const LIGHT = "#BBBBBB"; // guides and the flare hatch

const METRICS = [
  ["pain", "Pain"], ["mood", "Mood"], ["energy", "Energy"],
  ["anxiety", "Anxiety"], ["appetite", "Appetite"], ["sleep", "Sleep"],
];

// Sizes are in points at print size: the chart is placed about WIDTH wide.
const WIDTH = 540;
const PLOT_LEFT = 114;    // the name column ends here
const RIGHT_ROOM = 11;    // half a date label, so the last one isn't clipped
const PANEL = 38;         // about half an inch, the space below the plot included
const PLOT_H = 26;        // from the top guide (5) to the bottom one (1)
const SMALL = 7;          // the smallest text the report prints
const HATCH_STEP = 4;
const FLARE_WORD = 20;    // room the word "Flare" takes

const round = (n) => Math.round(n * 100) / 100;

// Diagonal lines across a box, cut to its edges. They are counted from the
// page's corner, not the box's, so two overlapping bands share the same lines.
function hatch(x0, y0, x1, y1) {
  const out = [];
  for (let k = Math.ceil((x0 + y0) / HATCH_STEP) * HATCH_STEP; k < x1 + y1; k += HATCH_STEP) {
    const top = Math.max(y0, k - x1);
    const bottom = Math.min(y1, k - x0);
    if (bottom > top) out.push([round(k - top), round(top), round(k - bottom), round(bottom)]);
  }
  return out;
}

/**
 * `dailyData`: one entry per day, oldest first: `{ date, label, pain, mood, … }`,
 * null where nobody answered. `options`:
 *   - `labels`: METRIC_LABELS.
 *   - `labelStep`: a date is labelled every this many days.
 *   - `flares`: `{ startDate, endDate }[]`, or undefined when they weren't
 *     fetched: then nothing is drawn and nothing is said.
 *   - `width`: in points.
 *
 * Returns `{ width, height, panels, ticks, bands, rules, texts, line }`. Draw
 * `rules` first, then each panel's `segments` and dots, then `texts`. Text `y`
 * is the baseline. A lone dot is a day with no answer on either side of it.
 */
export function buildReportChart(dailyData, { labels, labelStep, flares, width = WIDTH }) {
  const n = dailyData.length;
  const plotRight = width - RIGHT_ROOM;
  // every day owns an equal slot and its dot sits in the middle of it, so a
  // one-day flare is a band one slot wide, at the ends too
  const slot = (plotRight - PLOT_LEFT) / Math.max(1, n);
  const toX = (i) => round(PLOT_LEFT + (i + 0.5) * slot);

  // a flare is cut to the range; one that never touches it has no band
  const spans = (flares || []).map((f) => {
    const inside = dailyData
      .map((d, i) => (d.date >= f.startDate && (!f.endDate || d.date <= f.endDate) ? i : -1))
      .filter((i) => i >= 0);
    return inside.length > 0 ? [inside[0], inside[inside.length - 1]] : null;
  }).filter(Boolean).sort((a, b) => a[0] - b[0]);

  const plotTop = spans.length > 0 ? 14 : 4;
  // a metric nobody answered has no panel: an empty one would read as a flatline
  const shown = METRICS.filter(([key]) => dailyData.some((d) => d[key] != null));

  const rules = [];
  const texts = [];
  const rule = (x1, y1, x2, y2, color, w) => rules.push({ x1, y1, x2, y2, color, width: w });
  const say = (text, x, y, more) => texts.push({ text, x, y, size: SMALL, bold: false, anchor: "start", color: LABEL, ...more });

  const ticks = [];
  for (let i = 0; i < n; i += labelStep) ticks.push({ x: toX(i), label: dailyData[i].label });

  const lastBottom = plotTop + (shown.length - 1) * PANEL + PLOT_H;
  let wordEnd = -Infinity;
  const bands = shown.length === 0 ? [] : spans.map(([a, b]) => {
    const x0 = round(PLOT_LEFT + a * slot);
    const x1 = round(PLOT_LEFT + (b + 1) * slot);
    const y0 = plotTop - 3;
    const y1 = lastBottom + 3;
    hatch(x0, y0, x1, y1).forEach((l) => rule(...l, LIGHT, 0.6));
    // the word starts with the band, pulled in only where it would be clipped;
    // a band right beside another shares that one's word
    const wordX = Math.min(x0, width - FLARE_WORD);
    const label = wordX >= wordEnd ? "Flare" : null;
    if (label) {
      say(label, wordX, y0 - 3);
      wordEnd = wordX + FLARE_WORD;
    }
    return { x0, x1, y0, y1, label };
  });

  const panels = shown.map(([key, name], p) => {
    const top = plotTop + p * PANEL;
    const bottom = top + PLOT_H;
    const toY = (v) => round(bottom - ((v - 1) / 4) * PLOT_H);

    const segments = [];
    const loneDots = [];
    let run = [];
    const endRun = () => {
      if (run.length > 1) segments.push(run);
      else if (run.length === 1) loneDots.push(run[0]);
      run = [];
    };
    const values = [];
    dailyData.forEach((d, i) => {
      const v = d[key];
      if (v == null) { endRun(); return; }
      values.push(v);
      run.push({ x: toX(i), y: toY(v), value: v, date: d.date });
    });
    endRun();

    const days = values.length;
    const average = (values.reduce((s, v) => s + v, 0) / days).toFixed(1);
    const summary = `avg ${average} · ${days} ${days === 1 ? "day" : "days"}`;
    const topWord = labels[key][5];
    const bottomWord = labels[key][1];

    [5, 3, 1].forEach((v) => rule(PLOT_LEFT, toY(v), plotRight, toY(v), LIGHT, 0.5));
    ticks.forEach((t) => rule(t.x, bottom, t.x, bottom + 3, LABEL, 0.6));

    say(name, 0, top + 9, { size: 9, bold: true, color: INK });
    say(summary, 0, top + 19);
    say(topWord, PLOT_LEFT - 5, top + 2.5, { anchor: "end" });
    say(bottomWord, PLOT_LEFT - 5, bottom + 2.5, { anchor: "end" });

    return { key, name, topWord, bottomWord, top, bottom, average, days, summary, segments, loneDots };
  });

  ticks.forEach((t) => say(t.label, t.x, lastBottom + 12, { anchor: "middle" }));

  return {
    width,
    height: lastBottom + 15,
    panels, ticks, bands, rules, texts,
    // the dot shrinks on a long range, so neighbours don't merge into a bar
    line: { color: INK, width: 1.25, dot: round(Math.max(0.8, Math.min(1.6, slot * 0.35))) },
  };
}
