// What the Trends chart draws and how it describes itself, shared by the
// chart (components/TrendsMetricsChart.jsx) and the page around it.

// every metric the chart can draw, in a fixed order: dashes follow this order
export const CHART_METRICS = ["energy", "mood", "pain", "anxiety", "appetite", "sleep"];

const NAMES = { energy: "Energy", mood: "Mood", pain: "Pain", anxiety: "Anxiety", appetite: "Appetite", sleep: "Sleep" };
const one = (v) => (Math.round(v * 10) / 10).toFixed(1);

/**
 * " Mood from 3.0 to 4.0." for each shown metric with data: the first and last
 * daily value in the range, so the text alternative says where each line went.
 */
export function seriesSentence(rows, metrics) {
  return metrics
    .map((key) => {
      const values = rows.map((r) => r[key]).filter((v) => v != null);
      if (!values.length) return "";
      return ` ${NAMES[key]} from ${one(values[0])} to ${one(values[values.length - 1])}.`;
    })
    .join("");
}
