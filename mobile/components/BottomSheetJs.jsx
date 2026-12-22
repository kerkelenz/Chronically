import { useEffect, useRef, useState } from "react";
import {
  Modal, KeyboardAvoidingView, TouchableOpacity, View, ScrollView, Platform,
  StyleSheet, Animated, Easing, AccessibilityInfo, useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRegisterOverlay } from "../lib/overlayStack";

/**
 * The hand-animated sheet, kept for Expo Go, which can't load the native one.
 * Same props as BottomSheet; screens import that, never this.
 *
 * The scrim fades *in place* while the card slides up through it: a plain
 * `animationType="slide"` would drag the darkness up with the card.
 */
export default function BottomSheetJs({ visible, onClose, children, header, footer, dialog, bodyStyle }) {
  const insets = useSafeAreaInsets();
  const { height: winHeight } = useWindowDimensions();
  // bottom-anchored card, so sliding it down by ~a screen height fully hides it
  const OFFSCREEN = winHeight || 800;

  // the Modal stays mounted through the exit animation, then unmounts
  const [mounted, setMounted] = useState(visible);
  const [reduceMotion, setReduceMotion] = useState(false);
  // while open, first-visit tips wait
  useRegisterOverlay(mounted);

  const scrimOpacity = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const translateY = useRef(new Animated.Value(visible ? 0 : OFFSCREEN)).current;
  const cardOpacity = useRef(new Animated.Value(visible ? 1 : 0)).current; // reduce-motion only

  // respect the OS reduce-motion setting (subscribe on mount, like the confetti)
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (active) setReduceMotion(v); });
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => { active = false; sub?.remove?.(); };
  }, []);

  useEffect(() => {
    if (visible && !mounted) {
      setMounted(true); // render first, animate in once the re-render lands
      return;
    }
    if (visible && mounted) {
      // reset to the closed pose, then rise + fade the scrim in place
      scrimOpacity.setValue(0);
      const anims = [
        Animated.timing(scrimOpacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      ];
      if (reduceMotion) {
        translateY.setValue(0);
        cardOpacity.setValue(0);
        anims.push(Animated.timing(cardOpacity, { toValue: 1, duration: 180, useNativeDriver: true }));
      } else {
        translateY.setValue(OFFSCREEN);
        cardOpacity.setValue(1);
        anims.push(Animated.timing(translateY, {
          toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true,
        }));
      }
      Animated.parallel(anims).start();
    }
    if (!visible && mounted) {
      // reverse: scrim fades where it stands, card descends, then unmount
      const anims = [
        Animated.timing(scrimOpacity, { toValue: 0, duration: 160, useNativeDriver: true }),
      ];
      if (reduceMotion) {
        anims.push(Animated.timing(cardOpacity, { toValue: 0, duration: 160, useNativeDriver: true }));
      } else {
        anims.push(Animated.timing(translateY, {
          toValue: OFFSCREEN, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: true,
        }));
      }
      Animated.parallel(anims).start(() => setMounted(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, mounted]);

  return (
    <Modal
      animationType="none"
      transparent
      statusBarTranslucent
      visible={mounted}
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        {/* scrim fades in place; tapping it (outside the card) dismisses */}
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrimBg, { opacity: scrimOpacity }]}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onClose} />
        </Animated.View>

        {/* sliding layer: KAV keeps keyboard padding working around the card */}
        <KeyboardAvoidingView
          style={styles.avoider}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          pointerEvents="box-none"
        >
          <Animated.View
            style={{ transform: [{ translateY }], opacity: reduceMotion ? cardOpacity : 1 }}
          >
            <View style={[styles.card, { paddingBottom: insets.bottom + 12 }]}>
              {header ?? null}
              <ScrollView
                style={{ flexGrow: 0, flexShrink: 1 }}
                contentContainerStyle={bodyStyle ?? {
                  paddingHorizontal: 20, paddingTop: header ? 0 : 28, paddingBottom: 12,
                }}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {children}
              </ScrollView>
              {footer ?? null}
              {dialog ?? null}
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrimBg: { backgroundColor: "rgba(0,0,0,0.5)" },
  avoider: { flex: 1, justifyContent: "flex-end" },
  card: {
    maxHeight: "88%",
    backgroundColor: "rgba(52,38,86,0.98)",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    overflow: "hidden",
  },
});
