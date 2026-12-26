import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, textStyle } from "../../theme/useTheme";

/**
 * A 32-tall tag. Three uses:
 *  - plain: just `label`;
 *  - removable: `onRemove` adds a remove control that reaches 44 with hit slop;
 *  - toggle: `onPress` makes the whole chip a button with `selected` exposed as
 *    its state (accent fill when selected), reaching 44 with hit slop.
 */
export default function Chip({ label, onRemove, onPress, selected = false }) {
  const { c, radius, size, space } = useTheme();

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        onPress={onPress}
        hitSlop={{ top: (size.touch - size.chip) / 2, bottom: (size.touch - size.chip) / 2 }}
        style={({ pressed }) => ({
          minHeight: size.chip,
          justifyContent: "center",
          alignSelf: "flex-start",
          paddingHorizontal: space[5],
          borderRadius: radius.chip,
          backgroundColor: selected ? c.accent : c.accentSoft,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Text style={[textStyle("caption"), { color: selected ? c.onAccent : c.accentSoftInk, fontWeight: "600" }]}>
          {label}
        </Text>
      </Pressable>
    );
  }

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
