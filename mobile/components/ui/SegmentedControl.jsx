import { View, Text, Pressable } from "react-native";
import { useTheme } from "../../theme/useTheme";

/**
 * A row of mutually exclusive choices. Each segment is a button that reports
 * `selected`, and its hint names the control, e.g. "Week, selected, button,
 * Range".
 */
export default function SegmentedControl({ options, value, onChange, label }) {
  const { c, radius, size } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        minHeight: size.segmented,
        padding: 3,
        gap: 2,
        borderRadius: radius.segment,
        backgroundColor: c.segment,
      }}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessibilityRole="button"
            accessibilityLabel={o.label}
            accessibilityHint={label}
            accessibilityState={{ selected }}
            onPress={() => onChange?.(o.value)}
            // the trough's padding is part of the target: 38 drawn, 44 to touch
            hitSlop={{ top: 3, bottom: 3 }}
            style={{
              flex: 1,
              borderRadius: radius.segmentThumb,
              backgroundColor: selected ? c.card : "transparent",
              alignItems: "center",
              justifyContent: "center",
              paddingVertical: 6,
            }}
          >
            <Text style={{ color: c.ink, fontSize: 15, lineHeight: 21, fontWeight: selected ? "700" : "500" }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
