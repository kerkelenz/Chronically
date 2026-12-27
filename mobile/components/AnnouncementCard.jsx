import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Card } from "./ui";
import { useTheme, textStyle } from "../theme/useTheme";

const EXIT_MS = 260;

/**
 * A product update on Today, above the check-in prompt. Dismissing fades and
 * collapses the card, then tells the parent to drop it. The web twin is
 * client/src/components/AnnouncementCard.jsx.
 */
export default function AnnouncementCard({ announcement, onDismiss }) {
  const { c, size, space } = useTheme();
  const anim = useRef(new Animated.Value(1)).current;
  const height = useRef(0);
  const [collapsing, setCollapsing] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => active && setReduceMotion(v));
    return () => {
      active = false;
    };
  }, []);

  if (!announcement) return null;

  const dismiss = () => {
    if (collapsing) return;
    if (reduceMotion) {
      onDismiss?.(announcement.id);
      return;
    }
    setCollapsing(true);
    Animated.timing(anim, {
      toValue: 0,
      duration: EXIT_MS,
      // height/margin can't run on the native thread, and collapsing is the
      // point of the exit — a fade alone leaves a gap where the card was
      useNativeDriver: false,
    }).start(() => onDismiss?.(announcement.id));
  };

  return (
    <Animated.View
      onLayout={(e) => { if (!collapsing) height.current = e.nativeEvent.layout.height; }}
      style={[
        { opacity: anim, overflow: "hidden" },
        // only while leaving, so a long update is never cut short; the margin
        // takes back the screen's gap below the card
        collapsing && {
          height: anim.interpolate({ inputRange: [0, 1], outputRange: [0, height.current] }),
          marginBottom: anim.interpolate({ inputRange: [0, 1], outputRange: [-space.gap, 0] }),
        },
      ]}
    >
      <Card style={{ flexDirection: "row", alignItems: "flex-start", gap: space[3] }}>
        <View style={{ flex: 1, gap: space[1] }}>
          <Text style={[textStyle("overline"), { color: c.accent }]}>What&apos;s new</Text>
          <Text style={[textStyle("cardTitle"), { color: c.ink }]}>{announcement.title}</Text>
          <Text style={[textStyle("secondary"), { color: c.ink3 }]}>{announcement.body}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          onPress={dismiss}
          // the target is 44; the mark itself sits in the card's corner
          style={({ pressed }) => ({
            width: size.touch, height: size.touch, marginTop: -space[5], marginRight: -space[5],
            alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1,
          })}
        >
          <Ionicons name="close" size={20} color={c.ink2} />
        </Pressable>
      </Card>
    </Animated.View>
  );
}
