import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme, washLayers } from "../../theme/useTheme";

/**
 * The brand gradient across the top of a main screen, under a veil of `bg`
 * that thickens until it is gone (docs/DESIGN.md, The wash). Decorative: hidden
 * from assistive tech, takes no touches. It runs up under the status bar.
 */
function Wash() {
  const { scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const w = washLayers(scheme, insets.top);
  return (
    <View
      testID="screen-wash"
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ position: "absolute", top: 0, left: 0, right: 0, height: w.height }}
    >
      <LinearGradient {...w.stops} style={StyleSheet.absoluteFill} />
      <LinearGradient {...w.veil} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/**
 * A redesigned screen: bg, safe areas, 16 padding and a 14 gap between blocks.
 * Mobile only: `scrollRef`, `onScroll` and `refreshControl` reach the
 * ScrollView, for first-visit tips (which scroll to their anchor) and pull to
 * refresh.
 *
 * `footer` is pinned below the scrolling content, above the bottom safe area,
 * for a screen with no tab bar (the check-in). With a footer the screen also
 * avoids the keyboard, so a field near the bottom and the footer stay in view:
 * iOS needs padding, Android resizes the window itself.
 *
 * `wash` puts the wash behind the top of the content, scrolling away with it.
 * The screen then pads its own top inset, so the wash can reach the very top.
 */
export default function Screen({ children, scroll = true, scrollRef, onScroll, refreshControl, footer, wash = false }) {
  const { c, space } = useTheme();
  const insets = useSafeAreaInsets();
  const content = { padding: space.screen, gap: space.gap, ...(wash ? { paddingTop: space.screen + insets.top } : null) };
  const body = scroll ? (
    <ScrollView
      ref={scrollRef}
      onScroll={onScroll}
      scrollEventThrottle={onScroll ? 16 : undefined}
      refreshControl={refreshControl}
      contentContainerStyle={footer ? [content, { flexGrow: 1 }] : content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={footer ? "interactive" : undefined}
    >
      {wash ? <Wash /> : null}
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, content]}>
      {wash ? <Wash /> : null}
      {children}
    </View>
  );
  // with the wash the content pads the top inset itself (above), so the wash can run under the status bar
  const top = wash ? [] : ["top"];

  if (!footer) {
    return (
      <SafeAreaView edges={[...top, "left", "right"]} style={{ flex: 1, backgroundColor: c.bg }}>
        {body}
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView edges={[...top, "left", "right", "bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {body}
        <View style={{ paddingHorizontal: space.screen, paddingTop: space[3], paddingBottom: space[5], gap: space[2] }}>
          {footer}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
