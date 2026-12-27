// Where a date goes under a chart's x-axis. Both charts label their last day,
// which sits at the right edge, where a centred label would run off the drawing.

// the widest a character of "Dec 26" gets at 11, rounded up, so the estimate
// is never short of the drawn width
const CHAR_W = 7;

/** Centred on its day, or ending at the chart's edge when centring would clip it. */
export function dateLabelPlace(x, label, width) {
  const half = (label.length * CHAR_W) / 2;
  return x + half > width ? { x: width, textAnchor: "end" } : { x, textAnchor: "middle" };
}
