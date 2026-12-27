import { View } from "react-native";
import { useTheme } from "../../theme/useTheme";

/** Progress with its meaning as text: `label` is what assistive tech reads. */
export default function ProgressBar({ value, max, label }) {
  const { c } = useTheme();
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) * 100 : 0;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max, now: value }}
      style={{ height: 8, borderRadius: 4, backgroundColor: c.track, overflow: "hidden" }}
    >
      <View style={{ width: `${pct}%`, height: "100%", borderRadius: 4, backgroundColor: c.accent }} />
    </View>
  );
}
