import { View } from "react-native";
import { useTheme } from "../../theme/useTheme";

/** A solid card: no border, no shadow. */
export default function Card({ children, padded = true, style }) {
  const { c, radius, space } = useTheme();
  return (
    <View
      style={[
        { backgroundColor: c.card, borderRadius: radius.card, padding: padded ? space[7] : 0, overflow: "hidden" },
        style,
      ]}
    >
      {children}
    </View>
  );
}
