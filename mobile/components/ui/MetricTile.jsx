import { View, Text } from "react-native";
import { useTheme, textStyle } from "../../theme/useTheme";
import { METRIC_LABELS } from "../../theme/metrics";

const NAMES = { pain: "Pain", mood: "Mood", energy: "Energy", anxiety: "Anxiety", appetite: "Appetite", sleep: "Sleep" };

// a level becomes its word (5 = best for every metric); a word passes through
const wordFor = (metric, value) => (typeof value === "number" ? METRIC_LABELS[metric]?.[value] ?? null : value ?? null);

/**
 * One metric: dot and name, then today's word with the last seven days as thin
 * bars beside it. The bars never stretch: 5 wide, 3 apart, 53 in all, at any
 * tile width. A word too long to share the row (large text, narrow tile) wraps
 * above them; nothing truncates. An absent value is "—", never 0, and has no
 * highlighted bar. Only today's bar takes the metric colour. The tile reads as
 * one sentence about today.
 */
export default function MetricTile({ metric, value, week = [] }) {
  const { c, m, radius, space } = useTheme();
  const name = NAMES[metric] ?? metric;
  const word = wordFor(metric, value);
  const days = Array.from({ length: 7 }, (_, i) => week[i] ?? null);
  return (
    <View
      accessible
      accessibilityLabel={word ? `${name} today: ${word}` : `${name} today: not logged`}
      style={{ backgroundColor: c.card, borderRadius: radius.tile, padding: space[6], gap: space[2] }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: m[metric] }} />
        <Text style={[textStyle("caption"), { color: m[metric], fontWeight: "600" }]}>{name}</Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", columnGap: space[3], rowGap: space[2] }}>
        <Text style={[textStyle("metricValue"), { color: word ? c.ink : c.ink2, maxWidth: "100%" }]}>{word ?? "—"}</Text>
        <View
          testID="metric-bars"
          style={{ flexDirection: "row", alignItems: "flex-end", gap: 3, height: 24, flexShrink: 0, marginLeft: "auto" }}
        >
          {days.map((d, i) => (
            <View
              key={i}
              style={{
                width: 5,
                height: d == null ? 3 : 4 + d * 4,
                borderRadius: 2.5,
                backgroundColor: i === 6 && d != null && word ? m[metric] : c.track,
              }}
            />
          ))}
        </View>
      </View>
    </View>
  );
}
