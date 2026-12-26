import { Modal, View, Text, Pressable, StyleSheet } from "react-native";
import { useTheme, textStyle } from "../../theme/useTheme";
import { useRegisterOverlay } from "../../lib/overlayStack";
import Button from "./Button";

/**
 * A question that needs an answer before going on. Same modal rules as Sheet:
 * the scrim is a sibling of the card, never its parent, and is not accessible,
 * so the two buttons are separately reachable. Android back cancels. The
 * confirm is plum when `destructive`, never red.
 */
export default function ConfirmDialog({
  visible, title, message, confirmLabel, destructive = false, onConfirm, onCancel, cancelLabel = "Cancel",
}) {
  const { c, radius, space } = useTheme();
  useRegisterOverlay(!!visible);
  return (
    <Modal visible={!!visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space[9] }}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={onCancel}
          style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]}
        />
        <View
          accessibilityViewIsModal
          style={{ width: "100%", maxWidth: 340, backgroundColor: c.card, borderRadius: radius.card, padding: space[8], gap: space[3] }}
        >
          <Text accessibilityRole="header" style={[textStyle("cardTitle"), { color: c.ink }]}>{title}</Text>
          {message ? <Text style={[textStyle("secondary"), { color: c.ink2 }]}>{message}</Text> : null}
          <View style={{ flexDirection: "row", justifyContent: "flex-end", flexWrap: "wrap", gap: space[3], marginTop: space[3] }}>
            <Button kind="soft" label={cancelLabel} onPress={onCancel} />
            <Button kind={destructive ? "destructive" : "primary"} label={confirmLabel} onPress={onConfirm} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
