import { useEffect } from "react";
import { AccessibilityInfo, Platform, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { frontText } from "../theme/surfaces";

// Marks a message as an error without colour, since errors on the auth screens
// are white like everything else there. Hidden from assistive tech.
export function WarningGlyph() {
  return (
    <View
      testID="warning-glyph"
      style={styles.glyph}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M12 3 L22 20.5 H2 Z M12 10 V14 M12 17.2 V17.3" />
      </Svg>
    </View>
  );
}

/** What went wrong, on the gradient: a warning glyph and the message, read out when it appears. */
export default function AuthError({ message }) {
  // Android reads the live region; iOS has none, so it is told
  useEffect(() => {
    if (message && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
  if (!message) return null;
  return (
    <View style={styles.row}>
      <WarningGlyph />
      <Text style={styles.text} accessibilityRole="alert" accessibilityLiveRegion="polite">{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "center", marginTop: 14 },
  glyph: { marginRight: 6, marginTop: 2 },
  text: { ...frontText.body, textAlign: "center", flexShrink: 1 },
});
