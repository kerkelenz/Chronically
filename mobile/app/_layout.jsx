import "../global.css";
import { useEffect, useRef, useState } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
import {
  PlayfairDisplay_400Regular,
  PlayfairDisplay_500Medium,
  PlayfairDisplay_600SemiBold,
  PlayfairDisplay_700Bold,
} from "@expo-google-fonts/playfair-display";
import { Lato_300Light, Lato_400Regular, Lato_700Bold } from "@expo-google-fonts/lato";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as Sentry from "@sentry/react-native";
import * as Notifications from "expo-notifications";
import { AuthProvider, useAuth } from "../context/AuthContext";
import ErrorBoundary from "../components/ErrorBoundary";
import { useOverlayCount } from "../lib/overlayStack";
import { takeNotificationTarget } from "../lib/notificationRoute";
import { useTabsSettled } from "../lib/useTabsSettled";
import {
  clearShortcut, listenForQuickActions, requestShortcut, resolveShortcut, syncQuickActions,
  usePendingShortcut,
} from "../lib/shortcuts";

// Errors-only and env-gated — a silent no-op when EXPO_PUBLIC_SENTRY_DSN is
// absent, so local dev needs nothing. tracesSampleRate 0 = errors only.
Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  enabled: !!process.env.EXPO_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 0,
});

SplashScreen.preventAutoHideAsync();

// Rendered inside AuthProvider — watches auth state and redirects accordingly.
function AuthGate() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const segments = useSegments();
  // true once a session has existed this run — lets us send a first-time
  // visitor to the landing screen but an expired/logged-out user to login.
  const wasAuthed = useRef(false);

  useEffect(() => {
    if (isLoading) return;
    if (user) wasAuthed.current = true;
    const inAuth = segments[0] === "(auth)";
    if (!user && !inAuth) {
      router.replace(wasAuthed.current ? "/(auth)/login" : "/(auth)/landing");
    } else if (user && inAuth) {
      router.replace("/(tabs)");
    }
  }, [user, isLoading, segments]);

  return null;
}

/**
 * Sends a notification tap to the right place. Rendered inside AuthProvider so
 * it can wait for a session: routing a cold start before auth resolves would
 * push a tab the AuthGate is about to replace with the login screen.
 *
 * The tap that launched a killed app is normally used up before this mounts
 * (app/+native-intent.js starts on its screen); useLastNotificationResponse
 * catches it if it wasn't ready that early. The listener covers taps while the
 * app is running. All three can report the same one, so each is used once.
 */
function NotificationRouter() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const lastResponse = Notifications.useLastNotificationResponse();
  const [tapped, setTapped] = useState(null);
  const segment = useSegments()[0];
  const settled = useTabsSettled();

  // From Profile and the like, go back to the tabs instead of stacking a second
  // set on top. An open check-in stays underneath, so nothing in it is lost.
  const go = (to) => {
    if (segment === "(tabs)") router.navigate(to);
    else if (segment === "checkin") router.push(to);
    else router.dismissTo(to);
  };

  const route = (response) => {
    const to = takeNotificationTarget(response);
    if (to) go(to);
    // every other kind keeps today's behaviour: the app simply opens
  };

  useEffect(() => {
    if (isLoading || !user || !settled || segment === "(auth)") return;
    route(lastResponse);
    route(tapped);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastResponse, tapped, user, isLoading, settled, segment]);

  useEffect(() => {
    if (isLoading || !user) return undefined;
    const sub = Notifications.addNotificationResponseReceivedListener(setTapped);
    return () => sub.remove();
  }, [user, isLoading]);

  return null;
}

/**
 * Opens what a widget or the app icon's long-press menu asked for, once there
 * is a session and nothing half-finished on screen (see resolveShortcut).
 */
function ShortcutRouter() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const segment = useSegments()[0];
  const overlays = useOverlayCount();
  const pending = usePendingShortcut();
  const settled = useTabsSettled();
  const signedIn = !!user;

  useEffect(() => {
    const sub = listenForQuickActions(requestShortcut);
    return () => sub?.remove?.();
  }, []);

  useEffect(() => {
    if (!isLoading) syncQuickActions(signedIn);
  }, [isLoading, signedIn]);

  useEffect(() => {
    const next = resolveShortcut(pending, { loading: isLoading, signedIn, segment, overlays, settled });
    if (next === "wait") return;
    clearShortcut();
    if (next === "drop") return;
    // from Profile and the like, go back to the tabs rather than stacking a second set
    if (segment === "(tabs)") router.navigate(next);
    else router.dismissTo(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, isLoading, signedIn, segment, overlays, settled]);

  return null;
}

export const unstable_settings = {
  initialRouteName: "(tabs)",
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlayfairDisplay_400Regular,
    PlayfairDisplay_500Medium,
    PlayfairDisplay_600SemiBold,
    PlayfairDisplay_700Bold,
    Lato_300Light,
    Lato_400Regular,
    Lato_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <ErrorBoundary>
          <AuthGate />
          <NotificationRouter />
          <ShortcutRouter />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen
              name="checkin"
              options={{ presentation: "fullScreenModal", gestureEnabled: false }}
            />
          </Stack>
        </ErrorBoundary>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
