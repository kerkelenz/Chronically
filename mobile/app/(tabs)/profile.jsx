import { useState, useEffect, useRef, useCallback } from "react";
import { ActivityIndicator, AppState, KeyboardAvoidingView, Linking, Platform, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import {
  Screen, LargeTitle, Card, ListGroup, ListRow, SectionHeading, Button, InputRow, SwitchRow, ConfirmDialog,
} from "../../components/ui";
import Avatar from "../../components/Avatar";
import MilestoneBadges from "../../components/MilestoneBadges";
import TrackingFocusSheet, { trackingLabel } from "../../components/TrackingFocusSheet";
import WeatherLocationSheet from "../../components/WeatherLocationSheet";
import FeedbackSheet from "../../components/FeedbackSheet";
import WelcomeModal from "../../components/WelcomeModal";
import TipAnchor from "../../components/TipAnchor";
import TipsOverlay from "../../components/TipsOverlay";
import { useAuth } from "../../context/AuthContext";
import api from "../../lib/api";
import { openLink } from "../../lib/openLink";
import { openOverlay } from "../../lib/overlayStack";
import { registerForPushNotifications, getPermissionState } from "../../lib/pushNotifications";
import { setPushDeclined } from "../../lib/storage";
import { useScreenTips, useTipsState, resetTips } from "../../lib/tipsStore";
import { useTipScroll } from "../../lib/tipAnchors";
import { SUPPORT_ROW_LABEL } from "../../theme/supportResources";
import { tipsRowLabel } from "../../theme/tips";
import { useTheme, textStyle } from "../../theme/useTheme";
import { themeLabel, useThemeSetting } from "../../theme/scheme";
import ThemeSheet from "../../components/ThemeSheet";

const DEFAULT_PREFS = {
  enabled: true, medReminders: true, checkinNudge: true, refillReminders: true, prnFollowups: true,
  appointmentReminders: true, appointmentFollowups: true,
};

// one switch each, in this order; the same rows as client/src/pages/ProfilePage.jsx
const PREF_ROWS = [
  { key: "medReminders", label: "Medication reminders", hint: "At each dose time, and when a patch is due to come off." },
  { key: "checkinNudge", label: "Check-in nudge", hint: "One gentle reminder in the evening, only if you haven't logged." },
  { key: "refillReminders", label: "Refill reminders", hint: "When your count says a medication is running low." },
  { key: "prnFollowups", label: "As-needed follow-up", hint: "About an hour after an as-needed dose, a quick “did it help?”" },
  { key: "appointmentReminders", label: "Appointment reminders", hint: "The evening before a visit, with anything you noted to ask." },
  { key: "appointmentFollowups", label: "After-visit check-in", hint: "A couple of hours after a visit, a quick “how did it go?”" },
];

const MASTER_HINT = {
  unavailable: "Not available on this device.",
  blocked: "Turned off in system settings — tap to open them.",
};

export default function ProfileScreen() {
  const { user, signOut, updateUser } = useAuth();
  const { c, space } = useTheme();
  const router = useRouter();

  // ── Profile form ──────────────────────────────────────────────────────────
  const [username, setUsername] = useState(user?.username || "");
  const [email, setEmail] = useState(user?.email || "");
  const [saving, setSaving] = useState(false);

  // Keep the fields in sync when the user record changes (e.g. the background
  // refresh on boot fills in an email the stored session was missing). Keyed on
  // the values themselves, so typing — which only touches local state — never
  // triggers a reset mid-edit.
  useEffect(() => {
    setUsername(user?.username || "");
    setEmail(user?.email || "");
  }, [user?.username, user?.email]);

  const [saveError, setSaveError] = useState("");
  const [success, setSuccess] = useState("");

  // ── Notifications ─────────────────────────────────────────────────────────
  const [prefs, setPrefs] = useState({ ...DEFAULT_PREFS, ...(user?.notificationPrefs || {}) });
  const [permission, setPermission] = useState("undetermined");
  const [prefsBusy, setPrefsBusy] = useState(false);
  const [prefsError, setPrefsError] = useState("");

  useEffect(() => {
    setPrefs({ ...DEFAULT_PREFS, ...(user?.notificationPrefs || {}) });
  }, [user?.notificationPrefs]);

  // Read on every visit and every return to the app: the permission can change
  // in the system settings while this screen stays open behind them.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const read = () => getPermissionState().then((s) => active && setPermission(s));
      read();
      const sub = AppState.addEventListener("change", (state) => { if (state === "active") read(); });
      return () => {
        active = false;
        sub.remove();
      };
    }, []),
  );

  // Preferences are stored server-side (the scheduler reads them), so a failed
  // save has to roll the switch back rather than lie about the new state.
  const savePrefs = async (patch) => {
    const previous = prefs;
    const next = { ...prefs, ...patch };
    setPrefs(next);
    setPrefsBusy(true);
    setPrefsError("");
    try {
      const res = await api.put("/api/users/notification-prefs", patch);
      const saved = res.data?.notificationPrefs || next;
      setPrefs(saved);
      updateUser({ ...user, notificationPrefs: saved });
    } catch {
      setPrefs(previous);
      setPrefsError("Couldn't save that. Please try again.");
    } finally {
      setPrefsBusy(false);
    }
  };

  // Turning the master switch on is also the second chance to grant permission
  // for anyone who said "Not now" to the primer.
  const onToggleMaster = async (value) => {
    if (value && permission !== "granted") {
      if (permission === "blocked") {
        Linking.openSettings();
        return;
      }
      const result = await registerForPushNotifications({ promptIfNeeded: true });
      await setPushDeclined(true);
      setPermission(await getPermissionState());
      if (result !== "granted") return; // OS said no — leave the switch off
    }
    savePrefs({ enabled: value });
  };

  const notificationsLive = prefs.enabled && permission === "granted";

  // ── Tracking focus ────────────────────────────────────────────────────────
  const [showTracking, setShowTracking] = useState(false);
  const [showTheme, setShowTheme] = useState(false);
  const { setting: theme } = useThemeSetting();
  const [trackingMode, setTrackingMode] = useState(user?.trackingMode || "both");

  useEffect(() => {
    setTrackingMode(user?.trackingMode || "both");
  }, [user?.trackingMode]);

  const onTrackingSaved = (mode) => {
    setTrackingMode(mode);
    updateUser({ ...user, trackingMode: mode });
  };

  // ── Weather ───────────────────────────────────────────────────────────────
  const [showWeather, setShowWeather] = useState(false);
  const [weatherLocation, setWeatherLocation] = useState(user?.weatherLocation || null);

  useEffect(() => {
    setWeatherLocation(user?.weatherLocation || null);
  }, [user?.weatherLocation]);

  const onWeatherSaved = (location) => {
    setWeatherLocation(location);
    updateUser({ ...user, weatherLocation: location });
  };

  // ── Avatar ────────────────────────────────────────────────────────────────
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState("");

  // ── Delete account ────────────────────────────────────────────────────────
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [showFeedback, setShowFeedback] = useState(false);

  // ── First-visit tips ──────────────────────────────────────────────────────
  const tipScroll = useTipScroll();
  // a tab keeps its scroll position; Profile always opens at its top
  useFocusEffect(
    useCallback(() => {
      tipScroll.scrollRef.current?.scrollTo({ y: 0, animated: false });
      tipScroll.offsetRef.current = 0;
    }, [tipScroll]),
  );
  const [showWelcome, setShowWelcome] = useState(false);
  const tips = useScreenTips("profile", {
    blocked: showTracking || showWeather || showDeleteModal || showFeedback || showWelcome,
  });
  const tipsState = useTipsState();
  const [tipsNote, setTipsNote] = useState(null); // { ok, text }
  const tipsNoteTimer = useRef(null);
  useEffect(() => () => clearTimeout(tipsNoteTimer.current), []);
  const showTipsAgain = async () => {
    clearTimeout(tipsNoteTimer.current);
    try {
      await resetTips();
      setTipsNote({ ok: true, text: "Tips will appear again as you meet each part of the app." });
    } catch {
      setTipsNote({ ok: false, text: "Couldn't do that just now. Please try again." });
    }
    tipsNoteTimer.current = setTimeout(() => setTipsNote(null), 5000);
  };

  const hasChanges =
    username !== (user?.username || "") || email !== (user?.email || "");

  // ── Handlers ──────────────────────────────────────────────────────────────

  async function handlePickPhoto() {
    setAvatarError("");
    // the permission question and the photo library are the system's own
    const closed = openOverlay();
    let result;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setAvatarError("Photo access is needed to choose a picture.");
        return;
      }
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: "images",
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
    } finally {
      closed();
    }
    if (result.canceled) return;

    setSavingAvatar(true);
    try {
      const manip = await ImageManipulator.manipulateAsync(
        result.assets[0].uri,
        [{ resize: { width: 256, height: 256 } }],
        {
          compress: 0.85,
          format: ImageManipulator.SaveFormat.JPEG,
          base64: true,
        }
      );
      const dataUri = `data:image/jpeg;base64,${manip.base64}`;
      const res = await api.put("/api/users/avatar", { image: dataUri });
      await updateUser({ ...user, avatar: res.data.avatar });
    } catch (err) {
      setAvatarError(
        err.response?.data?.error || "Failed to save photo. Please try again."
      );
    } finally {
      setSavingAvatar(false);
    }
  }

  async function handleRemovePhoto() {
    setAvatarError("");
    setSavingAvatar(true);
    try {
      await api.delete("/api/users/avatar");
      await updateUser({ ...user, avatar: null });
    } catch (err) {
      setAvatarError(
        err.response?.data?.error || "Failed to remove photo. Please try again."
      );
    } finally {
      setSavingAvatar(false);
    }
  }

  async function handleSaveProfile() {
    if (!hasChanges) return;
    setSaving(true);
    setSaveError("");
    setSuccess("");
    try {
      const res = await api.put("/api/users/profile", { username, email });
      await updateUser({ ...user, username, email: res.data.user.email });
      if (res.data.emailPending) {
        setEmail(user.email); // revert field — new email is pending verification
      }
      setSuccess(res.data.message);
    } catch (err) {
      setSaveError(
        err.response?.data?.error || "Something went wrong. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAccount() {
    setDeleteLoading(true);
    setDeleteError("");
    try {
      await api.delete("/api/users/account");
      await signOut(); // AuthGate routes to login
    } catch (err) {
      setDeleteError(
        err.response?.data?.error || "Something went wrong. Please try again."
      );
      setDeleteLoading(false);
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────

  const openSettings = () => Linking.openSettings();
  const note = (color) => [textStyle("caption"), { color, fontWeight: "600" }];
  // a note straight on the background, under a group
  const underGroup = { paddingHorizontal: space[7] };

  return (
    <>
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: c.bg }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Screen wash scrollRef={tipScroll.scrollRef} onScroll={tipScroll.onScroll}>
          <LargeTitle title="Profile" />

          {/* ── Who ──────────────────────────────────────────────────────── */}
          <Card style={{ gap: space[3] }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[6] }}>
              {savingAvatar ? (
                <View
                  style={{
                    width: 72, height: 72, borderRadius: 36, backgroundColor: c.accentSoft,
                    alignItems: "center", justifyContent: "center",
                  }}
                >
                  <ActivityIndicator color={c.accent} />
                </View>
              ) : (
                <Avatar user={user} size={72} />
              )}
              <View style={{ flex: 1 }}>
                <Text style={[textStyle("heading"), { color: c.ink }]}>{user?.username}</Text>
                <Text style={[textStyle("secondary"), { color: c.ink2 }]}>{user?.email}</Text>
              </View>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", marginLeft: -space[8] }}>
              <Button
                kind="text"
                label={user?.avatar ? "Change photo" : "Add photo"}
                disabled={savingAvatar}
                onPress={handlePickPhoto}
              />
              {user?.avatar ? <Button kind="text" label="Remove" disabled={savingAvatar} onPress={handleRemovePhoto} /> : null}
            </View>
            {avatarError ? <Text accessibilityRole="alert" style={note(c.caution)}>{avatarError}</Text> : null}
          </Card>

          {(user?.celebratedMilestones || []).length > 0 ? (
            <>
              <SectionHeading title="Achievements" />
              <Card><MilestoneBadges milestones={user.celebratedMilestones} /></Card>
            </>
          ) : null}

          {/* ── Username and email ───────────────────────────────────────── */}
          <SectionHeading title="Account info" />
          <ListGroup>
            <InputRow
              first
              label="Username"
              value={username}
              onChangeText={(v) => { setUsername(v); setSuccess(""); }}
              autoCapitalize="none"
              returnKeyType="next"
            />
            <InputRow
              label="Email"
              value={email}
              onChangeText={(v) => { setEmail(v); setSuccess(""); }}
              keyboardType="email-address"
              autoCapitalize="none"
              returnKeyType="done"
            />
          </ListGroup>
          <Button
            fill
            label="Save changes"
            busy={saving}
            busyLabel="Saving…"
            disabled={!hasChanges}
            onPress={handleSaveProfile}
          />
          {saveError ? <Text accessibilityRole="alert" style={[note(c.caution), underGroup]}>{saveError}</Text> : null}
          {success ? (
            <Text accessibilityLiveRegion="polite" style={[note(c.successInk), underGroup]}>{success}</Text>
          ) : null}

          {/* ── Notifications ────────────────────────────────────────────── */}
          <TipAnchor id="profile.notifications" style={{ gap: space.gap }}>
            <SectionHeading title="Notifications" />
            <ListGroup>
              <SwitchRow
                first
                label="Notifications"
                sublabel={MASTER_HINT[permission] ?? "Reminders for medications and check-ins."}
                value={notificationsLive}
                onChange={onToggleMaster}
                disabled={prefsBusy || permission === "unavailable"}
                onPress={permission === "blocked" ? openSettings : undefined}
              />
              {notificationsLive ? PREF_ROWS.map((p) => (
                <SwitchRow
                  key={p.key}
                  label={p.label}
                  sublabel={p.hint}
                  value={prefs[p.key] !== false}
                  onChange={(v) => savePrefs({ [p.key]: v })}
                  disabled={prefsBusy}
                />
              )) : null}
              {permission === "blocked" ? <ListRow label="Open system settings" chevron onPress={openSettings} /> : null}
            </ListGroup>
            {prefsError ? <Text accessibilityRole="alert" style={[note(c.caution), underGroup]}>{prefsError}</Text> : null}
          </TipAnchor>

          {/* ── What is tracked ──────────────────────────────────────────── */}
          <SectionHeading title="Your tracking" />
          <ListGroup>
            {/* Changes what's offered first, never what exists */}
            <TipAnchor id="profile.tracking">
              <ListRow
                first
                label="Tracking focus"
                value={trackingLabel(trackingMode)}
                chevron
                accessibilityLabel={`Tracking focus, ${trackingLabel(trackingMode)}`}
                onPress={() => setShowTracking(true)}
              />
            </TipAnchor>
            {/* Typed city, never GPS — so there is no OS permission prompt */}
            <ListRow
              label="Weather"
              value={weatherLocation || "Not set"}
              chevron
              accessibilityLabel={`Weather location, ${weatherLocation || "not set"}`}
              onPress={() => setShowWeather(true)}
            />
          </ListGroup>

          {/* ── Appearance ───────────────────────────────────────────────────── */}
          <SectionHeading title="Appearance" />
          <ListGroup>
            {/* On this device only: nothing about it is on the account */}
            <ListRow
              first
              label="Theme"
              value={themeLabel(theme)}
              chevron
              accessibilityLabel={`Theme, ${themeLabel(theme)}`}
              onPress={() => setShowTheme(true)}
            />
          </ListGroup>

          {/* ── Help ─────────────────────────────────────────────────────── */}
          <SectionHeading title="Help" />
          <ListGroup>
            {/* Always here, never triggered by anything the app thinks it has
                noticed. No badge, no highlight — a door, not a prompt. */}
            <ListRow first label={SUPPORT_ROW_LABEL} chevron onPress={() => router.push("/support")} />
            {/* The permanent record — dismissing a card clears the dashboard,
                it doesn't destroy the message */}
            <TipAnchor id="profile.chronicle">
              <ListRow label="What's new" chevron onPress={() => router.push("/whats-new")} />
            </TipAnchor>
            {/* the way back to first-visit tips, and the only way in for an
                account that finished the welcome before they existed */}
            <TipAnchor id="profile.tips">
              <ListRow label={tipsRowLabel(tipsState.tipsSeen)} chevron onPress={showTipsAgain} />
              {tipsNote ? (
                <Text
                  accessibilityLiveRegion="polite"
                  style={[textStyle("caption"), { color: tipsNote.ok ? c.ink2 : c.caution, paddingHorizontal: space[7], paddingBottom: space[5] }]}
                >
                  {tipsNote.text}
                </Text>
              ) : null}
              <ListRow label="Replay the welcome" chevron onPress={() => setShowWelcome(true)} />
            </TipAnchor>
            <ListRow label="Send feedback" chevron onPress={() => setShowFeedback(true)} />
          </ListGroup>

          {/* ── About ────────────────────────────────────────────────────── */}
          <SectionHeading title="About" />
          <ListGroup>
            <ListRow first label="Privacy Policy" chevron onPress={() => openLink("https://mychronically.app/privacy")} />
            <ListRow label="Terms of Service" chevron onPress={() => openLink("https://mychronically.app/terms")} />
            {__DEV__ ? <ListRow label="UI gallery (development only)" chevron onPress={() => router.push("/dev-ui")} /> : null}
          </ListGroup>

          {/* ── Leaving ──────────────────────────────────────────────────── */}
          <Button kind="soft" fill label="Sign Out" onPress={signOut} />
          <Button
            kind="destructive"
            fill
            label="Delete account"
            onPress={() => { setDeleteError(""); setShowDeleteModal(true); }}
          />
        </Screen>
      </KeyboardAvoidingView>

      {/* ── Sheets ─────────────────────────────────────────────────────────── */}
      <FeedbackSheet visible={showFeedback} onClose={() => setShowFeedback(false)} />
      <ThemeSheet visible={showTheme} onClose={() => setShowTheme(false)} />

      <TrackingFocusSheet
        visible={showTracking}
        current={trackingMode}
        onClose={() => setShowTracking(false)}
        onSaved={onTrackingSaved}
      />
      <WeatherLocationSheet
        visible={showWeather}
        current={weatherLocation}
        onClose={() => setShowWeather(false)}
        onSaved={onWeatherSaved}
      />
      <ConfirmDialog
        visible={showDeleteModal}
        title="Delete your account?"
        message="This will permanently delete your account and all your check-in data. This cannot be undone."
        confirmLabel="Delete account"
        destructive
        onCancel={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteAccount}
        busy={deleteLoading}
        busyLabel="Deleting…"
        error={deleteError || undefined}
      />
      {tips.show && (
        <TipsOverlay screen="profile" tipsSeen={tips.tipsSeen} onDone={tips.done} scroll={tipScroll} />
      )}
      {showWelcome && (
        <WelcomeModal replay onTrackingChange={setTrackingMode} onClose={() => setShowWelcome(false)} />
      )}
    </>
  );
}
