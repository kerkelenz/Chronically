import { Pressable, Text } from "react-native";
import { useTheme } from "../../theme/useTheme";

/** A small row action: Take, Log a dose, Open, Call. */
export default function PillButton({ label, onPress, kind = "primary", accessibilityLabel }) {
  const { c, radius, size, space } = useTheme();
  const primary = kind === "primary";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: size.pill,
        minWidth: size.touch,
        paddingHorizontal: space[7],
        borderRadius: radius.pill,
        backgroundColor: primary ? c.accent : c.accentSoft,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <Text style={{ color: primary ? c.onAccent : c.accent, fontSize: 15, lineHeight: 21, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}
