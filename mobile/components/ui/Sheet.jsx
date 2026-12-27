import {
  Modal, View, Text, Pressable, ScrollView, KeyboardAvoidingView, Platform, StyleSheet, useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme, textStyle } from "../../theme/useTheme";
import { useRegisterOverlay } from "../../lib/overlayStack";

/**
 * An add/edit form that slides up over the scrim. Cancel left, the title
 * centred, Save right — in the header, so Save stays in view above the
 * keyboard. Android back cancels. The scrim is a sibling of the card and not
 * accessible, so a screen reader stays inside the card
 * (accessibilityViewIsModal). `error` is an alert above the body, in caution.
 * Without `onSave` there is no Save (a sheet that only lists); `cancelLabel`
 * renames the left action ("Close"); `canSave={false}` disables Save;
 * `busyLabel` is what Save reads while busy ("Sending…").
 */
export default function Sheet({
  visible, title, onCancel, onSave, saveLabel = "Save", busy = false, error, children,
  cancelLabel = "Cancel", canSave = true, busyLabel = "Saving…",
}) {
  const { c, radius, size, space } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  useRegisterOverlay(!!visible);

  const headerButton = { minHeight: size.touch, minWidth: size.touch, justifyContent: "center", paddingHorizontal: space[1] };

  return (
    <Modal
      visible={!!visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={{ flex: 1 }}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={onCancel}
          style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]}
        />
        {/* fills the screen below the status bar, so what the keyboard takes
            comes off the card and its body scrolls, instead of pushing the
            header off the top */}
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          pointerEvents="box-none"
          style={{ flex: 1, marginTop: insets.top, justifyContent: "flex-end" }}
        >
          <View
            accessibilityViewIsModal
            style={{
              // a share of the window, so the header (and Save) never leaves the screen
              maxHeight: height * 0.92 - insets.top,
              flexShrink: 1,
              backgroundColor: c.bg,
              borderTopLeftRadius: radius.sheet,
              borderTopRightRadius: radius.sheet,
              overflow: "hidden",
            }}
          >
            <View style={{ alignItems: "center", paddingTop: space[3] }}>
              <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: c.control }} />
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: space[5], paddingVertical: space[1] }}>
              <View style={{ flex: 1, alignItems: "flex-start" }}>
                <Pressable accessibilityRole="button" onPress={onCancel} disabled={busy} style={headerButton}>
                  <Text style={{ color: c.accent, fontSize: 16, lineHeight: 21 }}>{cancelLabel}</Text>
                </Pressable>
              </View>
              <Text accessibilityRole="header" style={[textStyle("cardTitle"), { color: c.ink, textAlign: "center", flexShrink: 1 }]}>
                {title}
              </Text>
              <View style={{ flex: 1, alignItems: "flex-end" }}>
                {onSave ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: busy || !canSave, busy }}
                    onPress={onSave}
                    disabled={busy || !canSave}
                    style={[headerButton, { opacity: busy || !canSave ? 0.55 : 1 }]}
                  >
                    <Text style={{ color: c.accent, fontSize: 16, lineHeight: 21, fontWeight: "700" }}>
                      {busy ? busyLabel : saveLabel}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
            {error ? (
              <Text
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                style={[textStyle("secondary"), { color: c.caution, fontWeight: "600", paddingHorizontal: space[7], paddingBottom: space[5] }]}
              >
                {error}
              </Text>
            ) : null}
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingHorizontal: space[7], paddingBottom: insets.bottom + space[8], gap: space.gap }}
            >
              {children}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
