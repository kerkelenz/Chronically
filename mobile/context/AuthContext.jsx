import { createContext, useContext, useEffect, useState } from "react";
import * as Sentry from "@sentry/react-native";
import api, { setOnUnauthorized } from "../lib/api";
import { trackSession } from "../lib/analytics";
import { setTipsSignedIn } from "../lib/tipsStore";
import {
  getToken as loadToken,
  setToken as saveToken,
  getUser as loadUser,
  setUser as saveUser,
  clearAuth,
  migrateUserFromSecureStore,
} from "../lib/storage";
import {
  registerForPushNotifications,
  unregisterPushNotifications,
  syncTimezone,
} from "../lib/pushNotifications";

const AuthContext = createContext(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export function AuthProvider({ children }) {
  const [user, setUserState] = useState(null);
  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Re-runs on every authenticated session start, not just fresh logins: push
  // tokens rotate, a reinstall produces a new one, and the server prunes tokens
  // that stop resolving — so the device has to re-assert itself. Never prompts;
  // a device that hasn't been granted permission stays silent until the user
  // opts in via the primer or Profile.
  function syncNotificationState() {
    syncTimezone();
    registerForPushNotifications({ promptIfNeeded: false });
  }

  async function signOut() {
    // must run before clearAuth — the request needs the auth token that
    // clearAuth is about to delete from SecureStore
    await unregisterPushNotifications();
    await clearAuth();
    setTipsSignedIn(false);
    Sentry.setUser(null);
    setToken(null);
    setUserState(null);
  }

  useEffect(() => {
    setOnUnauthorized(() => signOut());

    async function hydrate() {
      const storedToken = await loadToken();
      if (!storedToken) {
        setIsLoading(false);
        return;
      }

      // User now lives in AsyncStorage; migrate from SecureStore on first boot after refactor
      let u = await loadUser();
      if (!u) u = await migrateUserFromSecureStore();
      if (!u) {
        // Token exists but no user record — require fresh login
        await signOut();
        setIsLoading(false);
        return;
      }

      setToken(storedToken);
      setUserState(u);
      // numeric id only — no email/name attached to error reports
      if (u?.id) Sentry.setUser({ id: u.id });
      trackSession();
      syncNotificationState();
      setTipsSignedIn(true);
      // Optimistic restore — validate the token AND refresh the user record in
      // the background. Refreshing repairs stale stored users (e.g. an email
      // saved before it was persisted) so fields hydrate correctly next boot.
      api
        .get("/api/users/profile")
        .then((res) => {
          const fresh = res.data?.user;
          if (fresh) {
            const merged = { ...u, ...fresh };
            setUserState(merged);
            saveUser(merged);
          }
        })
        .catch(() => signOut());
      setIsLoading(false);
    }

    hydrate();
  }, []);

  async function signIn(email, password) {
    try {
      const res = await api.post("/api/auth/login", { email, password });
      const { token: newToken, user: newUser } = res.data;
      await saveToken(newToken);
      await saveUser(newUser); // full user including avatar → AsyncStorage
      setToken(newToken);
      setUserState(newUser);
      if (newUser?.id) Sentry.setUser({ id: newUser.id });
      trackSession();
      syncNotificationState();
      setTipsSignedIn(true);
    } catch (err) {
      const msg =
        err.response?.data?.error || "Something went wrong. Please try again.";
      throw new Error(msg);
    }
  }

  async function signUp(username, email, password) {
    try {
      const res = await api.post("/api/auth/register", {
        username,
        email,
        password,
      });
      // the whole body: register can say the account exists but the email failed
      return res.data;
    } catch (err) {
      const msg =
        err.response?.data?.error || "Something went wrong. Please try again.";
      throw new Error(msg);
    }
  }

  // Used by Phase 7b (account editing) to update both state and the AsyncStorage cache
  async function updateUser(next) {
    setUserState(next);
    await saveUser(next);
  }

  return (
    <AuthContext.Provider
      value={{ user, token, isLoading, signIn, signUp, signOut, updateUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}
