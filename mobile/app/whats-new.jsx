import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, RefreshControl, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Screen, BackButton, Button, Card } from "../components/ui";
import api from "../lib/api";
import { useTheme, textStyle } from "../theme/useTheme";

// "12 September 2026" — matches the web copy exactly
const formatDate = (iso) => {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

/**
 * Every past update. Dismissing the card on Today clears it from Today; this is
 * where it is kept. The web twin is client/src/pages/WhatsNewPage.jsx.
 *
 * Read-only by design — no unread state, no way to re-show a card. The moment
 * this grows state to manage it stops being a gentle channel.
 */
export default function WhatsNewScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c, space } = useTheme();
  const [updates, setUpdates] = useState(null); // null until a load has worked
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    try {
      const res = await api.get("/api/announcements/history");
      if (!mounted.current) return;
      setUpdates(res.data.announcements || []);
      setFailed(false);
    } catch {
      if (mounted.current) setFailed(true);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      mounted.current = true;
      load();
      return () => { mounted.current = false; };
    }, [load]),
  );

  const reload = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const body = [textStyle("secondary"), { color: c.ink3 }];

  return (
    <Screen
      wash
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={c.onBgLink} colors={[c.onBgLink]} />}
    >
      <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/profile"))} />
      <Text accessibilityRole="header" style={[textStyle("title"), { color: c.ink }]}>What&apos;s new</Text>

      {failed ? (
        <Card style={{ gap: space[5] }}>
          <Text accessibilityLiveRegion="polite" style={body}>
            We couldn&apos;t load updates. Check your connection and try again.
          </Text>
          <Button kind="soft" label="Try again" busy={refreshing} busyLabel="Loading…" onPress={reload} />
        </Card>
      ) : null}

      {updates === null ? (
        failed ? null : <ActivityIndicator color={c.accent} style={{ marginTop: space[9] }} />
      ) : updates.length === 0 ? (
        failed ? null : <Card><Text style={body}>No updates yet. When something in the app changes, it&apos;s noted here.</Text></Card>
      ) : (
        updates.map((a) => (
          <Card key={a.id} style={{ gap: space[1] }}>
            <Text style={[textStyle("caption"), { color: c.ink2 }]}>{formatDate(a.publishedAt)}</Text>
            <Text style={[textStyle("cardTitle"), { color: c.ink }]}>{a.title}</Text>
            <Text style={body}>{a.body}</Text>
          </Card>
        ))
      )}
      <View style={{ height: insets.bottom }} />
    </Screen>
  );
}
