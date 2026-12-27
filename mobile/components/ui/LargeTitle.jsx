import { View, Text } from "react-native";
import { useTheme, textStyle } from "../../theme/useTheme";

/** A tab screen's title, with an optional overline above and controls either side. */
export default function LargeTitle({ title, overline, leading, trailing }) {
  const { c, space } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space[5],
        // Screen already pads 16; the title sits 28 below the top
        paddingTop: space.titleTop - space.screen,
      }}
    >
      {leading ?? null}
      <View style={{ flex: 1 }}>
        {overline ? <Text style={[textStyle("overline"), { color: c.onBg2 }]}>{overline}</Text> : null}
        <Text accessibilityRole="header" style={[textStyle("largeTitle"), { color: c.ink }]}>
          {title}
        </Text>
      </View>
      {trailing ?? null}
    </View>
  );
}
