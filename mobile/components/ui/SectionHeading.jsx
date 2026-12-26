import { View, Text, Pressable } from "react-native";
import { useTheme, textStyle } from "../../theme/useTheme";

/** A heading on the background, with an optional text action at the right. */
export default function SectionHeading({ title, action, onAction }) {
  const { c, size, space } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[5], marginTop: space[2] }}>
      <Text accessibilityRole="header" style={[textStyle("heading"), { color: c.ink, flex: 1 }]}>{title}</Text>
      {action ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          style={{ minHeight: size.touch, minWidth: size.touch, justifyContent: "center", paddingHorizontal: space[1] }}
        >
          <Text style={[textStyle("secondary"), { color: c.onBgLink, fontWeight: "600" }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
