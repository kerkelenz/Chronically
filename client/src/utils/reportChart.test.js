import { describe, test, expect } from "vitest";
import { buildReportChart } from "./reportChart";
import { METRIC_LABELS } from "./metricLabels";

const DAY0 = Date.UTC(2026, 8, 1); // Sep 1
const ymd = (i) => new Date(DAY0 + i * 86400000).toISOString().slice(0, 10);
const KEYS = ["pain", "mood", "energy", "anxiety", "appetite", "sleep"];
/** `n` days; `values(i)` gives the day's answers, everything else is null. */
const days = (n, values) => Array.from({ length: n }, (_, i) => ({
  date: ymd(i), label: `Sep ${i + 1}`,
  ...Object.fromEntries(KEYS.map((k) => [k, null])), ...values(i),
}));
const all = (v) => Object.fromEntries(KEYS.map((k) => [k, v]));
const build = (data, more) => buildReportChart(data, { labels: METRIC_LABELS, labelStep: 5, ...more });
const plotted = (p) => [...p.segments.flat(), ...p.loneDots];

describe("panels", () => {
  test("six metrics with answers: six panels, in the fixed order, about half an inch each", () => {
    const { panels, height } = build(days(31, () => all(3)));
    expect(panels.map((p) => p.name)).toEqual(["Pain", "Mood", "Energy", "Anxiety", "Appetite", "Sleep"]);
    expect(panels[1].top - panels[0].top).toBeGreaterThanOrEqual(34);
    expect(panels[1].top - panels[0].top).toBeLessThanOrEqual(40);
    expect(height).toBeLessThan(260);
  });

  test("a metric nobody answered has no panel and is not named", () => {
    const chart = build(days(10, () => ({ mood: 4, energy: 2 })));
    expect(chart.panels.map((p) => p.key)).toEqual(["mood", "energy"]);
    expect(chart.texts.map((t) => t.text)).not.toContain("Pain");
  });

  test("nothing answered: no panels, no averages, and it doesn't throw", () => {
    const chart = build(days(5, () => ({})), { flares: [{ startDate: ymd(1), endDate: ymd(2) }] });
    expect(chart.panels).toEqual([]);
    expect(chart.bands).toEqual([]);
    expect(chart.texts.some((t) => /avg|NaN/.test(t.text))).toBe(false);
  });
});

describe("5 is the best and at the top, for every metric", () => {
  test.each(KEYS)("%s", (key) => {
    const { panels: [p], texts, rules } = build(days(3, (i) => ({ [key]: [5, 3, 1][i] })));
    const [best, mid, worst] = p.segments[0];
    expect([best.y, mid.y, worst.y]).toEqual([p.top, (p.top + p.bottom) / 2, p.bottom]);
    expect(best.y).toBeLessThan(worst.y);
    // each on a guide
    for (const pt of [best, mid, worst]) expect(rules.some((r) => r.y1 === pt.y && r.y2 === pt.y)).toBe(true);
    expect([p.topWord, p.bottomWord]).toEqual([METRIC_LABELS[key][5], METRIC_LABELS[key][1]]);
    const wordAt = (y) => texts.filter((t) => t.anchor === "end" && Math.abs(t.y - y) < 4).map((t) => t.text);
    expect(wordAt(p.top)).toEqual([METRIC_LABELS[key][5]]);
    expect(wordAt(p.bottom)).toEqual([METRIC_LABELS[key][1]]);
  });

  test("pain reads Very Light at the top and Very Severe at the bottom", () => {
    const { panels: [p] } = build(days(2, () => ({ pain: 3 })));
    expect([p.topWord, p.bottomWord]).toEqual(["Very Light", "Very Severe"]);
  });
});

describe("gaps stay gaps", () => {
  // 0 1 _ 3 _ _ 6 7 8
  const answered = { 0: 4, 1: 2, 3: 5, 6: 1, 7: 3, 8: 3 };
  const { panels: [p] } = build(days(9, (i) => ({ mood: answered[i] ?? null })));

  test("a day with no answer breaks the line and draws no point", () => {
    expect(p.segments.map((s) => s.map((pt) => pt.date))).toEqual([[ymd(0), ymd(1)], [ymd(6), ymd(7), ymd(8)]]);
    expect(plotted(p)).toHaveLength(6);
    expect(plotted(p).every((pt) => pt.y >= p.top && pt.y <= p.bottom && Number.isFinite(pt.y))).toBe(true);
  });

  test("a day between two gaps is a dot alone", () => {
    expect(p.loneDots.map((pt) => [pt.date, pt.value])).toEqual([[ymd(3), 5]]);
  });
});

describe("averages", () => {
  test("the average and the count are those of the plotted values", () => {
    const { panels } = build(days(20, (i) => ({ pain: i % 3 ? 1 + (i % 5) : null, sleep: i === 4 ? 2.5 : null })));
    for (const p of panels) {
      const values = plotted(p).map((pt) => pt.value);
      expect(p.days).toBe(values.length);
      expect(p.days).toBeGreaterThan(0);
      expect(p.average).toBe((values.reduce((s, v) => s + v, 0) / values.length).toFixed(1));
    }
    expect(panels[1].summary).toBe("avg 2.5 · 1 day");
  });
});

describe("the date axis", () => {
  test("about seven labels, each with a tick on every panel, none clipped", () => {
    const { ticks, rules, texts, panels, width } = build(days(31, () => all(3)));
    expect(ticks.map((t) => t.label)).toEqual(["Sep 1", "Sep 6", "Sep 11", "Sep 16", "Sep 21", "Sep 26", "Sep 31"]);
    for (const t of ticks) {
      expect(rules.filter((r) => r.x1 === t.x && r.x2 === t.x).map((r) => r.y1)).toEqual(panels.map((p) => p.bottom));
      expect(texts.some((x) => x.text === t.label && x.x === t.x)).toBe(true);
      expect(t.x + 11).toBeLessThanOrEqual(width); // half of a label at 7pt
    }
  });
});

describe("flares", () => {
  const data = days(30, () => all(3));
  const inBand = (r, b) => Math.min(r.x1, r.x2) >= b.x0 - 0.01 && Math.max(r.x1, r.x2) <= b.x1 + 0.01
    && r.y1 >= b.y0 && r.y2 <= b.y1;
  const diagonals = (chart) => chart.rules.filter((r) => r.x1 !== r.x2 && r.y1 !== r.y2);

  test("not fetched: no band, no hatch, no word", () => {
    const chart = build(data, { flares: undefined });
    expect(chart.bands).toEqual([]);
    expect(diagonals(chart)).toEqual([]);
    expect(chart.texts.map((t) => t.text)).not.toContain("Flare");
  });

  test("a band covers its days on every panel, hatched, with the word once at its start", () => {
    const chart = build(data, { flares: [{ startDate: ymd(10), endDate: ymd(14) }] });
    const [b] = chart.bands;
    const covered = chart.panels[0].segments[0].filter((pt) => pt.x > b.x0 && pt.x < b.x1).map((pt) => pt.date);
    expect(covered).toEqual([10, 11, 12, 13, 14].map(ymd));
    expect(b.y0).toBeLessThan(chart.panels[0].top);
    expect(b.y1).toBeGreaterThan(chart.panels.at(-1).bottom);
    expect(diagonals(chart).length).toBeGreaterThan(10);
    expect(diagonals(chart).every((r) => inBand(r, b))).toBe(true);
    const words = chart.texts.filter((t) => t.text === "Flare");
    expect(words).toHaveLength(1);
    expect(words[0].x).toBe(b.x0);
    expect(words[0].y).toBeLessThan(b.y0);
  });

  test("a flare partly outside the range is cut to it; one wholly outside has no band", () => {
    const whole = build(data, { flares: [{ startDate: ymd(0), endDate: ymd(29) }] }).bands[0];
    const { bands } = build(data, { flares: [
      { startDate: "2026-08-20", endDate: ymd(3) },
      { startDate: ymd(26), endDate: "2026-12-01" },
      { startDate: "2026-07-01", endDate: "2026-07-04" },
    ] });
    expect(bands).toHaveLength(2);
    expect(bands[0].x0).toBe(whole.x0);
    expect(bands[1].x1).toBe(whole.x1);
  });

  test("an ongoing flare runs to the last day, and its word is never clipped", () => {
    const chart = build(data, { flares: [{ startDate: ymd(29), endDate: null }] });
    expect(chart.bands).toHaveLength(1);
    expect(chart.bands[0].x1 - chart.bands[0].x0).toBeGreaterThan(5);
    expect(chart.texts.find((t) => t.text === "Flare").x + 17).toBeLessThanOrEqual(chart.width);
  });

  test("two flares side by side don't print one word over the other", () => {
    const { texts, bands } = build(days(90, () => all(3)), { flares: [
      { startDate: ymd(10), endDate: ymd(10) }, { startDate: ymd(12), endDate: ymd(12) },
    ] });
    expect(bands).toHaveLength(2);
    expect(texts.filter((t) => t.text === "Flare")).toHaveLength(1);
  });
});

test("black and two greys, and nothing smaller than 7pt", () => {
  const chart = build(days(30, (i) => (i % 4 ? all(1 + (i % 5)) : {})), { flares: [{ startDate: ymd(3), endDate: ymd(8) }] });
  const colours = new Set(JSON.stringify(chart).match(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/gi));
  expect([...colours].sort()).toEqual(["#000000", "#555555", "#BBBBBB"]);
  expect(Math.min(...chart.texts.map((t) => t.size))).toBeGreaterThanOrEqual(7);
  expect(chart.line).toMatchObject({ color: "#000000", width: 1.25 });
});
