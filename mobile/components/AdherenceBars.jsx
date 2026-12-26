import { View, Text, StyleSheet } from "react-native";
import { useTheme, textStyle } from "../theme/useTheme";

// One bar per medication: `accent` on `track`, with the percentage as text
// beside it. No colour grading — the number says how it went.
export default function AdherenceBars({ data }) {
  const { c } = useTheme();
  return (
    <View style={styles.container}>
      {data.map((item, idx) => (
        <View
          key={item.name + idx}
          style={styles.row}
          accessible
          accessibilityLabel={`${item.name}: ${item.adherence}%, ${item.taken} of ${item.scheduled} doses`}
        >
          <Text style={[textStyle("caption"), styles.medName, { color: c.ink, fontWeight: "600" }]} numberOfLines={1}>
            {item.name}
          </Text>
          <View style={styles.trackWrap}>
            <View style={[styles.track, { backgroundColor: c.track }]}>
              <View
                style={[
                  styles.fill,
                  { backgroundColor: c.accent, width: item.adherence > 0 ? `${item.adherence}%` : 0 },
                ]}
              />
            </View>
          </View>
          <View style={styles.pctWrap}>
            <Text style={[textStyle("caption"), { color: c.ink, fontWeight: "700" }]}>{item.adherence}%</Text>
            <Text style={[textStyle("footnote"), { color: c.ink2 }]}>
              {item.taken}/{item.scheduled}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  medName: {
    width: 96,
  },
  trackWrap: {
    flex: 1,
    justifyContent: "center",
  },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
  },
  fill: {
    height: 8,
    borderRadius: 4,
  },
  pctWrap: {
    width: 52,
    alignItems: "flex-end",
  },
});
