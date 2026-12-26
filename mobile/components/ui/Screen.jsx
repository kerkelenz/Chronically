import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "../../theme/useTheme";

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
 */
export default function Screen({ children, scroll = true, scrollRef, onScroll, refreshControl, footer }) {
  const { c, space } = useTheme();
  const content = { padding: space.screen, gap: space.gap };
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
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, content]}>{children}</View>
  );

  if (!footer) {
    return (
      <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: c.bg }}>
        {body}
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {body}
        <View style={{ paddingHorizontal: space.screen, paddingTop: space[3], paddingBottom: space[5], gap: space[2] }}>
          {footer}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
