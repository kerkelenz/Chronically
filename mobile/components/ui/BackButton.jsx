import { Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../theme/useTheme";

/** The way back at the top of a pushed screen, above its title. */
export default function BackButton({ onPress, accessibilityLabel = "Go back" }) {
  const { c, radius, size } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => ({
        width: size.iconButton, height: size.iconButton, borderRadius: radius.round, backgroundColor: c.card,
        alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1,
      })}
    >
      <Ionicons name="chevron-back" size={22} color={c.ink} />
    </Pressable>
  );
}
