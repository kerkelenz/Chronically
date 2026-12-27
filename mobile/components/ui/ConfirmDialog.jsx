import { Modal, View, Text, Pressable, ScrollView, StyleSheet } from "react-native";
import { useTheme, textStyle } from "../../theme/useTheme";
import { useRegisterOverlay } from "../../lib/overlayStack";
import Button from "./Button";

/**
 * A question that needs an answer before going on. Same modal rules as Sheet:
 * the scrim is a sibling of the card, never its parent, and is not accessible,
 * so the two buttons are separately reachable. Android back cancels. The
 * confirm is plum when `destructive`, never red.
 * `busy` locks both buttons and the ways out while the confirm runs, `error`
 * is an alert above them, and `children` sit between the message and them.
 * `scrimCancels={false}` is for a question asked once, where a stray tap beside
 * the card must not count as the answer.
 */
export default function ConfirmDialog({
  visible, title, message, confirmLabel, destructive = false, onConfirm, onCancel, cancelLabel = "Cancel",
  busy = false, busyLabel, error, children, scrimCancels = true,
}) {
  const { c, radius, space } = useTheme();
  useRegisterOverlay(!!visible);
  const cancel = () => { if (!busy) onCancel?.(); };
  return (
    <Modal visible={!!visible} transparent animationType="fade" statusBarTranslucent onRequestClose={cancel}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space[9] }}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={scrimCancels ? cancel : undefined}
          style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]}
        />
        <View
          accessibilityViewIsModal
          style={{ width: "100%", maxWidth: 340, maxHeight: "86%", backgroundColor: c.card, borderRadius: radius.card, padding: space[8], gap: space[3] }}
        >
          <Text accessibilityRole="header" style={[textStyle("cardTitle"), { color: c.ink }]}>{title}</Text>
          {message && !children ? <Text style={[textStyle("secondary"), { color: c.ink2 }]}>{message}</Text> : null}
          {children ? (
            // long content scrolls, so the two buttons are always reachable
            <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: space[7] }}>
              {message ? <Text style={[textStyle("secondary"), { color: c.ink2 }]}>{message}</Text> : null}
              {children}
            </ScrollView>
          ) : null}
          {error ? (
            <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[textStyle("secondary"), { color: c.caution, fontWeight: "600" }]}>
              {error}
            </Text>
          ) : null}
          <View style={{ flexDirection: "row", justifyContent: "flex-end", flexWrap: "wrap", gap: space[3], marginTop: space[3] }}>
            <Button kind="soft" label={cancelLabel} onPress={onCancel} disabled={busy} />
            <Button kind={destructive ? "destructive" : "primary"} label={confirmLabel} onPress={onConfirm} busy={busy} busyLabel={busyLabel} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
