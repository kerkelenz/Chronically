import { useState, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import Cropper from "react-easy-crop";
import { useAuth } from "../hooks/useAuth";
import {
  Screen, LargeTitle, Card, ListGroup, ListRow, SectionHeading, Button, InputRow, SwitchRow, Sheet, ConfirmDialog,
} from "../ui";
import UserAvatar from "../ui/UserAvatar";
import { c, textStyle } from "../theme/applyTheme";
import { space } from "../theme/tokens";
import MilestoneBadges from "../components/MilestoneBadges";
import TrackingFocusModal from "../components/TrackingFocusModal";
import ThemeSheet from "../components/ThemeSheet";
import { themeLabel, useThemeSetting } from "../theme/scheme";
import WeatherLocationModal from "../components/WeatherLocationModal";
import FeedbackSheet from "../components/FeedbackSheet";
import WelcomeModal from "../components/WelcomeModal";
import TipsOverlay from "../components/TipsOverlay";
import { useScreenTips, useTipsState, resetTips } from "../lib/tipsStore";
import { SUPPORT_ROW_LABEL } from "../utils/supportResources";
import { trackingLabel } from "../utils/trackingFocus";
import { tipsRowLabel } from "../utils/tips";

const DEFAULT_PREFS = {
  enabled: true, medReminders: true, checkinNudge: true, refillReminders: true, prnFollowups: true,
  appointmentReminders: true, appointmentFollowups: true,
};

// one switch each, in this order; the same rows as mobile/app/(tabs)/profile.jsx
const PREF_ROWS = [
  { key: "medReminders", label: "Medication reminders", hint: "At each dose time, and when a patch is due to come off." },
  { key: "checkinNudge", label: "Check-in nudge", hint: "One gentle reminder in the evening, only if you haven't logged." },
  { key: "refillReminders", label: "Refill reminders", hint: "When your count says a medication is running low." },
  { key: "prnFollowups", label: "As-needed follow-up", hint: "About an hour after an as-needed dose, a quick “did it help?”" },
  { key: "appointmentReminders", label: "Appointment reminders", hint: "The evening before a visit, with anything you noted to ask." },
  { key: "appointmentFollowups", label: "After-visit check-in", hint: "A couple of hours after a visit, a quick “how did it go?”" },
];

const text = (name, color, extra) => ({ ...textStyle(name), color: c(color), margin: 0, ...extra });
const stack = (gap) => ({ display: "flex", flexDirection: "column", gap });
const underGroup = { fontWeight: 600, paddingInline: space[7] }; // a note under a group

function getCroppedImg(imageSrc, croppedAreaPixels) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(
        img,
        croppedAreaPixels.x,
        croppedAreaPixels.y,
        croppedAreaPixels.width,
        croppedAreaPixels.height,
        0,
        0,
        256,
        256,
      );
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = reject;
    img.src = imageSrc;
  });
}

function ProfilePage() {
  const navigate = useNavigate();
  const { user, token, logout, updateUser } = useAuth();
  const fileInputRef = useRef(null);
  const formRef = useRef(null);

  const [username, setUsername] = useState(user?.username || "");
  const [email, setEmail] = useState(user?.email || "");
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  // ── Notification preferences ────────────────────────────────────────────
  const [prefs, setPrefs] = useState({ ...DEFAULT_PREFS, ...(user?.notificationPrefs || {}) });
  const [prefsBusy, setPrefsBusy] = useState(false);
  const [prefsError, setPrefsError] = useState("");

  // Server-side state — roll the switch back if the save fails rather than
  // showing a setting that isn't really in effect.
  const savePrefs = async (patch) => {
    const previous = prefs;
    setPrefs({ ...prefs, ...patch });
    setPrefsBusy(true);
    setPrefsError("");
    try {
      const res = await axios.put(
        `${import.meta.env.VITE_API_URL}/api/users/notification-prefs`,
        patch,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      const saved = res.data?.notificationPrefs;
      if (saved) {
        setPrefs(saved);
        updateUser({ ...user, notificationPrefs: saved });
      }
    } catch {
      setPrefs(previous);
      setPrefsError("Couldn't save that. Please try again.");
    } finally {
      setPrefsBusy(false);
    }
  };

  // ── Tracking focus ──────────────────────────────────────────────────────
  const [showTracking, setShowTracking] = useState(false);
  const [showTheme, setShowTheme] = useState(false);
  const theme = useThemeSetting();
  const [trackingMode, setTrackingMode] = useState(user?.trackingMode || "both");

  const onTrackingSaved = (mode) => {
    setTrackingMode(mode);
    updateUser({ ...user, trackingMode: mode });
  };

  // ── Weather ─────────────────────────────────────────────────────────────
  const [showWeather, setShowWeather] = useState(false);
  const [weatherLocation, setWeatherLocation] = useState(user?.weatherLocation || null);

  const onWeatherSaved = (location) => {
    setWeatherLocation(location);
    updateUser({ ...user, weatherLocation: location });
  };

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [showFeedback, setShowFeedback] = useState(false);

  // Crop modal state
  const [showCropModal, setShowCropModal] = useState(false);
  const [imageSrc, setImageSrc] = useState(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [cropError, setCropError] = useState("");
  const [removing, setRemoving] = useState(false);
  const [photoError, setPhotoError] = useState("");

  // ── First-visit tips ─────────────────────────────────────────────────────
  const [showWelcome, setShowWelcome] = useState(false);
  const tips = useScreenTips("profile", {
    blocked: showTracking || showWeather || showDeleteModal || showFeedback || showCropModal || showWelcome,
  });
  const tipsState = useTipsState();
  const [tipsNote, setTipsNote] = useState(null); // { ok, text }
  const tipsNoteTimer = useRef(null);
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

  const handleDeleteAccount = async () => {
    setDeleteLoading(true);
    setDeleteError("");
    try {
      await axios.delete(
        `${import.meta.env.VITE_API_URL}/api/users/account`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      logout();
      navigate("/");
    } catch (err) {
      setDeleteError(err.response?.data?.error || "Something went wrong. Please try again.");
      setDeleteLoading(false);
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!hasChanges || saving) return;
    setSaving(true);
    try {
      const response = await axios.put(
        `${import.meta.env.VITE_API_URL}/api/users/profile`,
        { username, email },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      updateUser({ ...user, username, email: response.data.user.email });
      if (response.data.emailPending) {
        setEmail(user.email);
      }
      setSuccess(response.data.message);
      setError("");
    } catch (error) {
      setError(error.response?.data?.error || "Something went wrong");
      setSuccess("");
    } finally {
      setSaving(false);
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setPhotoError("");
    e.target.value = "";
    if (!file.type.startsWith("image/")) {
      setCropError("Please select an image file.");
      setShowCropModal(true);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setCropError("Image must be under 10 MB.");
      setShowCropModal(true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageSrc(reader.result);
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setCroppedAreaPixels(null);
      setCropError("");
      setShowCropModal(true);
    };
    reader.readAsDataURL(file);
  };

  const onCropComplete = useCallback((_, pixels) => {
    setCroppedAreaPixels(pixels);
  }, []);

  const handleSaveAvatar = async () => {
    if (!croppedAreaPixels) return;
    setSavingAvatar(true);
    setCropError("");
    try {
      const croppedImage = await getCroppedImg(imageSrc, croppedAreaPixels);
      const res = await axios.put(
        `${import.meta.env.VITE_API_URL}/api/users/avatar`,
        { image: croppedImage },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      updateUser({ ...user, avatar: res.data.avatar });
      setShowCropModal(false);
      setImageSrc(null);
    } catch (err) {
      setCropError(err.response?.data?.error || "Failed to save photo. Please try again.");
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setRemoving(true);
    setPhotoError("");
    try {
      await axios.delete(
        `${import.meta.env.VITE_API_URL}/api/users/avatar`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      updateUser({ ...user, avatar: null });
    } catch (err) {
      console.error("Remove photo failed:", err);
      setPhotoError("Failed to remove photo. Please try again.");
    } finally {
      setRemoving(false);
    }
  };

  const closeCropModal = () => {
    if (savingAvatar) return;
    setShowCropModal(false);
    setImageSrc(null);
    setCropError("");
  };

  const pickPhoto = () => fileInputRef.current.click();
  const submit = () => formRef.current.requestSubmit();
  const onEnter = (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } };

  return (
    <Screen wash maxWidth={640}>
      <LargeTitle title="Profile" />

      {/* ── Who ──────────────────────────────────────────────────────────── */}
      <Card>
        <div style={{ display: "flex", alignItems: "center", gap: space[6] }}>
          <button
            type="button"
            onClick={pickPhoto}
            aria-label="Change profile photo"
            style={{ border: "none", background: "none", padding: 0, borderRadius: 36, cursor: "pointer", flexShrink: 0, display: "inline-flex" }}
          >
            <UserAvatar user={user} size={72} />
          </button>
          <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
            <p style={text("heading", "ink")}>{user?.username}</p>
            <p style={text("secondary", "ink2")}>{user?.email}</p>
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", marginTop: space[3], marginLeft: -space[8] }}>
          <Button kind="text" label={user?.avatar ? "Change photo" : "Add photo"} disabled={removing} onPress={pickPhoto} />
          {user?.avatar ? <Button kind="text" label="Remove" disabled={removing} onPress={handleRemoveAvatar} /> : null}
        </div>
        {photoError ? <p role="alert" style={text("caption", "caution", { fontWeight: 600 })}>{photoError}</p> : null}
        <input ref={fileInputRef} type="file" accept="image/*" aria-label="Choose a photo" hidden onChange={handleFileSelect} />
      </Card>

      {(user?.celebratedMilestones || []).length > 0 ? (
        <>
          <SectionHeading title="Achievements" />
          <Card><MilestoneBadges milestones={user.celebratedMilestones} /></Card>
        </>
      ) : null}

      {/* ── Username and email ───────────────────────────────────────────── */}
      <SectionHeading title="Account info" />
      <form ref={formRef} onSubmit={handleUpdate} style={stack(space.gap)}>
        <ListGroup>
          <InputRow
            first
            label="Username"
            value={username}
            onKeyDown={onEnter}
            onChange={(e) => { setUsername(e.target.value); setSuccess(""); setError(""); }}
          />
          <InputRow
            label="Email"
            type="email"
            value={email}
            onKeyDown={onEnter}
            onChange={(e) => { setEmail(e.target.value); setSuccess(""); setError(""); }}
          />
        </ListGroup>
        <Button fill label="Save changes" busy={saving} busyLabel="Saving…" disabled={!hasChanges} onPress={submit} />
        {error ? <p role="alert" style={text("caption", "caution", underGroup)}>{error}</p> : null}
        {success ? <p role="status" style={text("caption", "successInk", underGroup)}>{success}</p> : null}
      </form>

      {/* ── Notifications ────────────────────────────────────────────────────
          The switches are account-wide, so they take effect on the phone even
          though the browser itself never receives a push */}
      <div data-tip="profile.notifications" style={stack(space.gap)}>
        <SectionHeading title="Notifications" />
        <ListGroup>
          <SwitchRow
            first
            label="Notifications"
            sublabel="Medication reminders, refills and the evening check-in nudge."
            value={prefs.enabled !== false}
            disabled={prefsBusy}
            onChange={(v) => savePrefs({ enabled: v })}
          />
          {prefs.enabled !== false ? PREF_ROWS.map((p) => (
            <SwitchRow
              key={p.key}
              label={p.label}
              sublabel={p.hint}
              value={prefs[p.key] !== false}
              disabled={prefsBusy}
              onChange={(v) => savePrefs({ [p.key]: v })}
            />
          )) : null}
        </ListGroup>
        {prefsError ? <p role="alert" style={text("caption", "caution", underGroup)}>{prefsError}</p> : null}
        <p style={text("footnote", "onBg2", { paddingInline: space[7] })}>
          Reminders are delivered to the Chronically app on your phone.
        </p>
      </div>

      {/* ── What is tracked ──────────────────────────────────────────────── */}
      <SectionHeading title="Your tracking" />
      <ListGroup>
        {/* Changes what's offered first, never what exists */}
        <div data-tip="profile.tracking">
          <ListRow
            first
            label="Tracking focus"
            value={trackingLabel(trackingMode)}
            chevron
            accessibilityLabel={`Tracking focus, ${trackingLabel(trackingMode)}`}
            onPress={() => setShowTracking(true)}
          />
        </div>
        {/* Typed city, never browser geolocation — no permission prompt */}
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

      {/* ── Help ─────────────────────────────────────────────────────────── */}
      <SectionHeading title="Help" />
      <ListGroup>
        {/* Always here, never triggered by anything the app thinks it has
            noticed. No badge, no highlight — a door, not a prompt. */}
        <ListRow first label={SUPPORT_ROW_LABEL} chevron onPress={() => navigate("/support")} />
        {/* The permanent record — dismissing a card clears the dashboard,
            it doesn't destroy the message */}
        <div data-tip="profile.chronicle">
          <ListRow label="What's new" chevron onPress={() => navigate("/whats-new")} />
        </div>
        {/* the way back to first-visit tips, and the only way in for an
            account that finished the welcome before they existed */}
        <div data-tip="profile.tips">
          <ListRow label={tipsRowLabel(tipsState.tipsSeen)} chevron onPress={showTipsAgain} />
          <p
            aria-live="polite"
            style={text("caption", tipsNote && !tipsNote.ok ? "caution" : "ink2", { padding: tipsNote ? `0 ${space[7]}px ${space[5]}px` : 0 })}
          >
            {tipsNote?.text || ""}
          </p>
          <ListRow label="Replay the welcome" chevron onPress={() => setShowWelcome(true)} />
        </div>
        <ListRow label="Send feedback" chevron onPress={() => setShowFeedback(true)} />
      </ListGroup>

      {/* ── About ────────────────────────────────────────────────────────── */}
      <SectionHeading title="About" />
      <ListGroup>
        <ListRow first label="Privacy Policy" chevron onPress={() => navigate("/privacy")} />
        <ListRow label="Terms of Service" chevron onPress={() => navigate("/terms")} />
      </ListGroup>

      {/* ── Leaving ──────────────────────────────────────────────────────── */}
      <Button kind="soft" fill label="Sign Out" onPress={() => { logout(); navigate("/"); }} />
      <Button
        kind="destructive"
        fill
        label="Delete account"
        onPress={() => { setShowDeleteModal(true); setDeleteError(""); }}
      />

      {/* ── Sheets ───────────────────────────────────────────────────────── */}
      {/* a file that can't be used has no picture to crop, only the reason */}
      {imageSrc ? (
        <Sheet
          visible={showCropModal}
          title={user?.avatar ? "Change photo" : "Add photo"}
          saveLabel="Save photo"
          onCancel={closeCropModal}
          onSave={handleSaveAvatar}
          busy={savingAvatar}
          error={cropError || undefined}
        >
          <div style={{ position: "relative", height: 300, flexShrink: 0, borderRadius: 20, overflow: "hidden", background: c("ink") }}>
            <Cropper
              image={imageSrc}
              crop={crop}
              zoom={zoom}
              aspect={1}
              cropShape="round"
              showGrid={false}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
            />
          </div>
          <Card>
            <label style={{ display: "block" }}>
              <span style={text("caption", "ink2", { fontWeight: 600, display: "block" })}>Zoom</span>
              <input
                type="range"
                min={1}
                max={3}
                step={0.01}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                style={{ width: "100%", accentColor: c("accent") }}
              />
            </label>
          </Card>
        </Sheet>
      ) : (
        <Sheet visible={showCropModal} title="Photo error" cancelLabel="Close" onCancel={closeCropModal} error={cropError || undefined} />
      )}
      <FeedbackSheet visible={showFeedback} token={token} onClose={() => setShowFeedback(false)} />
      <ThemeSheet open={showTheme} onClose={() => setShowTheme(false)} />

      <TrackingFocusModal
        open={showTracking}
        current={trackingMode}
        token={token}
        onClose={() => setShowTracking(false)}
        onSaved={onTrackingSaved}
      />
      <WeatherLocationModal
        open={showWeather}
        current={weatherLocation}
        token={token}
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

      {tips.show && <TipsOverlay screen="profile" tipsSeen={tips.tipsSeen} onDone={tips.done} />}
      {showWelcome && (
        <WelcomeModal replay onTrackingChange={setTrackingMode} onClose={() => setShowWelcome(false)} />
      )}
    </Screen>
  );
}

export default ProfilePage;
