import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme, washLayers } from "../../theme/useTheme";
import { noteScreenTouch } from "../../lib/overlayStack";

/**
 * The brand gradient across the top of a main screen, under a veil of `bg`
 * that thickens until it is gone (docs/DESIGN.md, The wash). Decorative: hidden
 * from assistive tech, takes no touches. It belongs to the screen, not to the
 * scrolling content: it runs up under the status bar and never moves.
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
 * An in-app screen: bg, safe areas, 16 padding and a 14 gap between blocks.
 * Mobile only: `scrollRef`, `onScroll` and `refreshControl` reach the
 * ScrollView, for first-visit tips (which scroll to their anchor) and pull to
 * refresh.
 *
 * `footer` is pinned below the scrolling content, above the bottom safe area,
 * for a screen with no tab bar (the check-in). With a footer the screen also
 * avoids the keyboard, so a field near the bottom and the footer stay in view:
 * iOS needs padding, Android resizes the window itself.
 *
 * `wash` draws the wash behind everything, fixed.
 *
 * The scrolling area starts below the top safe area and is clipped there, so
 * content never passes behind the clock. The strip above it shows what the
 * screen has at that point: the top of the wash, or `bg`.
 *
 * The insets come from the hook, not from SafeAreaView: inside a full-screen
 * modal (the check-in) the native view can't find its provider and applies 0,
 * which put the header under the clock.
 *
 * Any touch on the screen is noted, so a first-visit tip never arrives after
 * someone has started using it (lib/tipsStore.js).
 */
export default function Screen({ children, scroll = true, scrollRef, onScroll, refreshControl, footer, wash = false }) {
  const { c, space } = useTheme();
  const insets = useSafeAreaInsets();
  const content = { padding: space.screen, gap: space.gap };
  const body = scroll ? (
    <ScrollView
      ref={scrollRef}
      style={{ overflow: "hidden" }}
      onScroll={onScroll}
      scrollEventThrottle={onScroll ? 16 : undefined}
      refreshControl={refreshControl}
      contentContainerStyle={footer ? [content, { flexGrow: 1 }] : content}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={footer ? "interactive" : undefined}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, content]}>{children}</View>
  );

  return (
    <View testID="screen" style={{ flex: 1, backgroundColor: c.bg, overflow: "hidden" }} onTouchStart={noteScreenTouch}>
      {wash ? <Wash /> : null}
      <View
        testID="screen-safe-area"
        style={{
          flex: 1,
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: footer ? insets.bottom : 0,
        }}
      >
        {footer ? (
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
            {body}
            <View style={{ paddingHorizontal: space.screen, paddingTop: space[3], paddingBottom: space[5], gap: space[2] }}>
              {footer}
            </View>
          </KeyboardAvoidingView>
        ) : body}
      </View>
    </View>
  );
}
