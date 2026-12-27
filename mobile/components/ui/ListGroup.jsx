import { View, Text } from "react-native";
import { useTheme, textStyle } from "../../theme/useTheme";
import Card from "./Card";

/** Rows in one card, divided by hairlines, with an optional label above. */
export default function ListGroup({ children, label }) {
  const { c, space } = useTheme();
  return (
    <View style={{ gap: space[2] }}>
      {label ? (
        <Text style={[textStyle("overline"), { color: c.onBg2, paddingHorizontal: space[7] }]}>{label}</Text>
      ) : null}
      <Card padded={false}>{children}</Card>
    </View>
  );
}
