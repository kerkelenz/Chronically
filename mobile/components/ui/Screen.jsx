import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "../../theme/useTheme";

/**
 * A redesigned screen: bg, safe areas, 16 padding and a 14 gap between blocks.
 * Mobile only: `scrollRef`, `onScroll` and `refreshControl` reach the
 * ScrollView, for first-visit tips (which scroll to their anchor) and pull to
 * refresh.
 */
export default function Screen({ children, scroll = true, scrollRef, onScroll, refreshControl }) {
  const { c, space } = useTheme();
  const content = { padding: space.screen, gap: space.gap };
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={{ flex: 1, backgroundColor: c.bg }}>
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          onScroll={onScroll}
          scrollEventThrottle={onScroll ? 16 : undefined}
          refreshControl={refreshControl}
          contentContainerStyle={content}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, content]}>{children}</View>
      )}
    </SafeAreaView>
  );
}
