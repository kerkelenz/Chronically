import { View, Text, useWindowDimensions } from "react-native";
import { useTheme, textStyle } from "../../theme/useTheme";
import { METRIC_LABELS } from "../../theme/metrics";

const NAMES = { pain: "Pain", mood: "Mood", energy: "Energy", anxiety: "Anxiety", appetite: "Appetite", sleep: "Sleep" };

// a level becomes its word (5 = best for every metric); a word passes through
const wordFor = (metric, value) => (typeof value === "number" ? METRIC_LABELS[metric]?.[value] ?? null : value ?? null);

// The accessibility text sizes start above this (iOS "XXXL" is 1.35, the first
// accessibility size 1.79). Only then may the bars drop below the word.
const LARGE_TEXT = 1.4;
// How far a long word may shrink to stay beside the bars, as a share of
// metricValue's 20. "Wonderfully" is 113 wide and a 163 tile leaves it 74, so
// 0.8 would cut it off. On a 375pt phone the word is still 13.
const MIN_SCALE = 0.6;

/**
 * One metric: dot and name, then today's word with the last seven days as thin
 * bars beside it. The bars never stretch: 5 wide, 3 apart, 53 in all, at any
 * tile width. The word has the rest of the row and shrinks to fit it on one
 * line; at accessibility text sizes the bars go below it. The tile
 * fills the height of its row and the value sits at its bottom, so tiles side
 * by side always match. An absent value is "—", never 0, and has no
 * highlighted bar. Only today's bar takes the metric colour. The tile reads as
 * one sentence about today.
 */
export default function MetricTile({ metric, value, week = [] }) {
  const { c, m, radius, space } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > LARGE_TEXT;
  const name = NAMES[metric] ?? metric;
  const word = wordFor(metric, value);
  const days = Array.from({ length: 7 }, (_, i) => week[i] ?? null);
  return (
    <View
      accessible
      accessibilityLabel={word ? `${name} today: ${word}` : `${name} today: not logged`}
      style={{ flexGrow: 1, backgroundColor: c.card, borderRadius: radius.tile, padding: space[6], gap: space[2] }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: m[metric] }} />
        <Text style={[textStyle("caption"), { color: m[metric], fontWeight: "600" }]}>{name}</Text>
      </View>
      <View
        testID="metric-value"
        style={[
          { marginTop: "auto" },
          stacked ? { gap: space[2] } : { flexDirection: "row", alignItems: "flex-end", gap: space[3] },
        ]}
      >
        <Text
          // the floor is a share of the scaled size, so larger text can shrink as far as 100% text does
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={MIN_SCALE / Math.max(1, fontScale)}
          style={[textStyle("metricValue"), { color: word ? c.ink : c.ink2 }, stacked ? null : { flex: 1 }]}
        >
          {word ?? "—"}
        </Text>
        <View
          testID="metric-bars"
          style={{ flexDirection: "row", alignItems: "flex-end", gap: 3, height: 24, flexShrink: 0, alignSelf: "flex-end" }}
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
