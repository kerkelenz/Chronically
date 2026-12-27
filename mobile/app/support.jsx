import { Linking, Platform, Pressable, Text } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Card, ListGroup, ListRow } from "../components/ui";
import { openLink } from "../lib/openLink";
import { useTheme, textStyle } from "../theme/useTheme";
import {
  SUPPORT_TITLE,
  SUPPORT_INTRO,
  SUPPORT_CLOSING,
  SUPPORT_RESOURCES,
} from "../theme/supportResources";

/**
 * The support pathway. A door, not an intervention: always here, never
 * triggered by anything the app thinks it has detected.
 *
 * Deliberately NOT instrumented. No analytics import, no track() call on open
 * or on any resource. Nothing about someone's worst day belongs in an events
 * table, not even as a count.
 */
export default function SupportScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c, radius, size, space } = useTheme();

  const open = (r) => {
    if (r.kind === "url") return openLink(r.value);
    if (r.kind === "tel") return Linking.openURL(`tel:${r.value}`).catch(() => {});
    if (r.kind === "sms") {
      // iOS separates the body with &, Android with ?
      const sep = Platform.OS === "ios" ? "&" : "?";
      const url = `sms:${r.value}${r.body ? `${sep}body=${encodeURIComponent(r.body)}` : ""}`;
      return Linking.openURL(url).catch(() => {});
    }
    return undefined;
  };

  return (
    <Screen wash>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go back"
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/profile"))}
        style={({ pressed }) => ({
          width: size.iconButton, height: size.iconButton, borderRadius: radius.round, backgroundColor: c.card,
          alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1,
        })}
      >
        <Ionicons name="chevron-back" size={22} color={c.ink} />
      </Pressable>

      <Text accessibilityRole="header" style={[textStyle("title"), { color: c.ink }]}>{SUPPORT_TITLE}</Text>
      <Card>
        <Text style={[textStyle("secondary"), { color: c.ink3 }]}>{SUPPORT_INTRO}</Text>
      </Card>

      <ListGroup>
        {SUPPORT_RESOURCES.map((r, i) => (
          <ListRow
            key={r.id}
            first={i === 0}
            label={r.name}
            sublabel={r.sub}
            value={r.kind === "url" ? undefined : r.value}
            chevron
            accessibilityLabel={r.a11y}
            onPress={() => open(r)}
          />
        ))}
      </ListGroup>

      <Text style={[textStyle("footnote"), { color: c.onBg2, paddingHorizontal: space[2], paddingBottom: insets.bottom }]}>
        {SUPPORT_CLOSING}
      </Text>
    </Screen>
  );
}
