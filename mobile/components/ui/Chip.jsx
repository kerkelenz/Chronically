import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, textStyle } from "../../theme/useTheme";

/** A 32-tall tag. The remove control reaches 44 with hit slop beyond the chip's edge. */
export default function Chip({ label, onRemove }) {
  const { c, radius, size, space } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        minHeight: size.chip,
        paddingLeft: space[5],
        paddingRight: onRemove ? space[2] : space[5],
        gap: space[1],
        borderRadius: radius.chip,
        backgroundColor: c.accentSoft,
      }}
    >
      <Text style={[textStyle("caption"), { color: c.accentSoftInk, fontWeight: "600" }]}>{label}</Text>
      {onRemove ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${label}`}
          onPress={onRemove}
          hitSlop={10}
          style={{ width: 24, height: 24, alignItems: "center", justifyContent: "center" }}
        >
          <Ionicons name="close" size={14} color={c.accentSoftInk} />
        </Pressable>
      ) : null}
    </View>
  );
}
