import { View, Text } from "react-native";
import { MILESTONES, MILESTONE_META } from "../lib/milestones";
import Badge from "./Badge";
import { useTheme, textStyle } from "../theme/useTheme";

/**
 * The milestones so far, as pills. One not reached yet keeps its lock and sits
 * on the plain background, so the colour is never the only difference. The name
 * sits over the days, which keeps a pill narrow enough for two to share a row
 * on a phone. The web twin is client/src/components/MilestoneBadges.jsx.
 */
export default function MilestoneBadges({ milestones }) {
  const { c, radius, space } = useTheme();
  const earned = new Set(milestones || []);
  const firstSix = MILESTONES.slice(0, 6);
  const visible = firstSix.every((m) => earned.has(m)) ? MILESTONES : firstSix;
  return (
    <View style={{ gap: space[5] }}>
      <Text style={[textStyle("caption"), { color: c.ink2 }]}>
        {earned.size} of {MILESTONES.length} earned
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3] }}>
        {visible.map((m) => {
          const got = earned.has(m);
          const color = got ? c.accentSoftInk : c.ink2;
          return (
            <View
              key={m}
              style={{
                flexDirection: "row", alignItems: "center", gap: space[2], minHeight: 44,
                paddingLeft: space[1], paddingRight: space[5], paddingVertical: space[1],
                borderRadius: radius.pill, backgroundColor: got ? c.accentSoft : c.bg,
              }}
            >
              <Badge days={m} earned={got} size={28} />
              <View style={{ flexShrink: 1 }}>
                <Text style={[textStyle("caption"), { color, fontWeight: "700" }]}>{MILESTONE_META[m].name}</Text>
                <Text style={[textStyle("caption"), { color }]}>{m} days</Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}
