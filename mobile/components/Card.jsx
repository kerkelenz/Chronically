import { View, StyleSheet } from "react-native";

import { PANEL_BG, PANEL_BORDER } from "../theme/surfaces";
export default function Card({ children, style }) {
  return (
    <View style={[styles.card, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: PANEL_BG,
    borderWidth: 1,
    borderColor: PANEL_BORDER,
    borderRadius: 16,
    padding: 16,
  },
});
