const crypto = require("crypto");
const User = require("../models/User");
const { sequelize } = require("../config/db");
const { TIP_SCREENS, normalizeTipsSeen, markScreenSeen, markTipIdsSeen, resetTips } = require("../lib/tips");
const { searchPlaces, roundCoord, placeLabel } = require("../lib/weather");

const resend = require("../config/mailer");

const ALLOWED_MILESTONES = [3, 7, 14, 30, 60, 90, 100, 180, 365];

// getProfile handles GET /api/users/profile — returns the current user so a
// client restoring a session from storage can refresh fields (e.g. an email
// stored before it was persisted) instead of showing a stale/partial record.
const getProfile = async (req, res) => {
  try {
    const user = await User.findOne({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ error: "User not found" });
    res.status(200).json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        avatar: user.avatar || null,
        celebratedMilestones: user.celebratedMilestones || [],
        hasSeenWelcome: user.hasSeenWelcome || false,
        notificationPrefs: user.notificationPrefs || DEFAULT_NOTIFICATION_PREFS,
        isAdmin: user.isAdmin === true,
        weatherLocation: user.weatherLocation || null,
        trackingMode: user.trackingMode || "both",
      },
    });
  } catch (error) {
    console.error("Get profile error:", error);
    res.status(500).json({ error: "Server error loading profile" });
  }
};

const updateProfile = async (req, res) => {
  try {
    const { username, email } = req.body;

    const user = await User.findOne({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ error: "User not found" });

    const emailChanging = email && email !== user.email;

    if (emailChanging) {
      const existing = await User.findOne({ where: { email } });
      if (existing)
        return res.status(400).json({ error: "Email already in use" });

      const verificationToken = crypto.randomBytes(32).toString("hex");
      const verifyUrl = `${process.env.FRONTEND_URL}/verify-email?token=${verificationToken}`;

      await User.update(
        { username, pendingEmail: email, verificationToken },
        { where: { id: user.id } },
      );

      try {
      await resend.emails.send({
        from: "Chronically <noreply@mychronically.app>",
        to: email,
        subject: "Verify your new Chronically email",
        html: `
          <div style="font-family: sans-serif; max-width: 400px; margin: 0 auto; padding: 32px;">
            <h2 style="color: #2D2540; font-family: Georgia, serif;">Confirm your new email</h2>
            <p style="color: #6B5F7A;">Click the button below to confirm <strong>${email}</strong> as your new Chronically email address.</p>
            <a href="${verifyUrl}" style="display: inline-block; margin-top: 16px; padding: 12px 24px; background: #7C6BAE; color: white; border-radius: 999px; text-decoration: none; font-size: 14px;">Confirm Email</a>
            <p style="color: #6B5F7A; font-size: 12px; margin-top: 24px;">If you didn't request this change, you can safely ignore this email.</p>
          </div>
        `,
      });
      } catch (emailError) {
        console.error("Email-change verification failed to send:", emailError);
        // nothing was confirmed, so don't leave a half-finished change behind
        await User.update({ pendingEmail: null, verificationToken: null }, { where: { id: user.id } });
        return res.status(502).json({
          error: "We couldn't send the verification email just now. Your email hasn't changed — please try again in a minute.",
        });
      }

      return res.status(200).json({
        message: `A verification link has been sent to ${email}. Your email will update once confirmed.`,
        emailPending: true,
        user: { id: user.id, username, email: user.email, avatar: user.avatar || null, celebratedMilestones: user.celebratedMilestones || [] },
      });
    }

    await User.update({ username }, { where: { id: user.id } });

    res.status(200).json({
      message: "Profile updated successfully",
      user: { id: user.id, username, email: user.email, avatar: user.avatar || null, celebratedMilestones: user.celebratedMilestones || [] },
    });
  } catch (error) {
    console.error("Update profile error:", error);
    res.status(500).json({ error: "Server error updating profile" });
  }
};

const deleteAccount = async (req, res) => {
  try {
    const user = await User.findOne({ where: { id: req.user.id } });
    if (!user) return res.status(404).json({ error: "User not found" });

    await user.destroy();
    res.status(200).json({ message: "Account deleted successfully" });
  } catch (error) {
    console.error("Delete account error:", error);
    res.status(500).json({ error: "Server error deleting account" });
  }
};

const MAX_AVATAR_LENGTH = 400000;

const updateAvatar = async (req, res) => {
  try {
    const { image } = req.body;
    if (!image || typeof image !== "string" || !image.startsWith("data:image/")) {
      return res.status(400).json({ error: "Invalid image data" });
    }
    if (image.length > MAX_AVATAR_LENGTH) {
      return res.status(400).json({ error: "Image is too large. Please try a smaller photo." });
    }
    await User.update({ avatar: image }, { where: { id: req.user.id } });
    res.status(200).json({ avatar: image });
  } catch (error) {
    console.error("Update avatar error:", error);
    res.status(500).json({ error: "Server error updating avatar" });
  }
};

const deleteAvatar = async (req, res) => {
  try {
    await User.update({ avatar: null }, { where: { id: req.user.id } });
    res.status(200).json({ message: "Avatar removed" });
  } catch (error) {
    console.error("Delete avatar error:", error);
    res.status(500).json({ error: "Server error removing avatar" });
  }
};

const updateMilestones = async (req, res) => {
  try {
    const { celebratedMilestones } = req.body;
    if (
      !Array.isArray(celebratedMilestones) ||
      !celebratedMilestones.every((m) => ALLOWED_MILESTONES.includes(m))
    ) {
      return res.status(400).json({ error: "Invalid milestones" });
    }
    await User.update({ celebratedMilestones }, { where: { id: req.user.id } });
    res.status(200).json({ celebratedMilestones });
  } catch (error) {
    console.error("Update milestones error:", error);
    res.status(500).json({ error: "Server error" });
  }
};

const DEFAULT_NOTIFICATION_PREFS = {
  enabled: true, medReminders: true, checkinNudge: true, refillReminders: true, prnFollowups: true,
  appointmentReminders: true, appointmentFollowups: true,
};

// updateNotificationPrefs handles PUT /api/users/notification-prefs
// Accepts a partial patch and merges, so a single toggle doesn't have to send
// the whole object back.
const updateNotificationPrefs = async (req, res) => {
  try {
    const {
      enabled, medReminders, checkinNudge, refillReminders, prnFollowups,
      appointmentReminders, appointmentFollowups,
    } = req.body;
    const incoming = {
      enabled, medReminders, checkinNudge, refillReminders, prnFollowups,
      appointmentReminders, appointmentFollowups,
    };

    for (const [key, value] of Object.entries(incoming)) {
      if (value !== undefined && typeof value !== "boolean") {
        return res.status(400).json({ error: `${key} must be a boolean` });
      }
    }

    const user = await User.findByPk(req.user.id);
    if (!user) return res.status(404).json({ error: "User not found" });

    const merged = { ...DEFAULT_NOTIFICATION_PREFS, ...(user.notificationPrefs || {}) };
    for (const [key, value] of Object.entries(incoming)) {
      if (value !== undefined) merged[key] = value;
    }

    await User.update({ notificationPrefs: merged }, { where: { id: req.user.id } });
    res.status(200).json({ notificationPrefs: merged });
  } catch (error) {
    console.error("Update notification prefs error:", error);
    res.status(500).json({ error: "Server error" });
  }
};

// updateTimezone handles PUT /api/users/timezone
// The device reports its IANA zone at sign-in. Medication times are stored as
// bare "HH:MM" meaning device-local, so without this the scheduler cannot know
// what hour "08:00" is — see lib/medSchedule.js.
const updateTimezone = async (req, res) => {
  try {
    const { timezone } = req.body;
    if (!timezone || typeof timezone !== "string") {
      return res.status(400).json({ error: "Timezone is required" });
    }
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    } catch {
      return res.status(400).json({ error: "Unknown timezone" });
    }

    await User.update({ timezone }, { where: { id: req.user.id } });
    res.status(200).json({ timezone });
  } catch (error) {
    console.error("Update timezone error:", error);
    res.status(500).json({ error: "Server error" });
  }
};

// searchWeatherLocation handles POST /api/users/weather-location with { query }
// Returns candidates WITHOUT saving — "Springfield" is five different places
// and the user has to say which one.
const searchWeatherLocation = async (req, res) => {
  try {
    const { query, latitude, longitude, name } = req.body;

    // Second step: a candidate was chosen, so save it.
    if (latitude !== undefined && longitude !== undefined) {
      const lat = Number(latitude);
      const lon = Number(longitude);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
        return res.status(400).json({ error: "Invalid latitude" });
      }
      if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
        return res.status(400).json({ error: "Invalid longitude" });
      }
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({ error: "A location name is required" });
      }

      const weatherLocation = name.trim().slice(0, 120);
      await User.update(
        { weatherLocation, weatherLat: roundCoord(lat), weatherLon: roundCoord(lon) },
        { where: { id: req.user.id } },
      );
      return res.status(200).json({
        weatherLocation,
        weatherLat: roundCoord(lat),
        weatherLon: roundCoord(lon),
      });
    }

    // First step: look up candidates.
    if (typeof query !== "string" || !query.trim()) {
      return res.status(400).json({ error: "A search term is required" });
    }

    const results = await searchPlaces(query.trim());
    res.status(200).json({ results, labels: results.map(placeLabel) });
  } catch (error) {
    console.error("Weather location error:", error);
    res.status(500).json({ error: "Could not look up that location" });
  }
};

// clearWeatherLocation handles DELETE /api/users/weather-location
// Turns weather capture off. Existing WeatherDay rows stay — the days the user
// already lived through are part of their record, not of this setting.
const clearWeatherLocation = async (req, res) => {
  try {
    await User.update(
      { weatherLocation: null, weatherLat: null, weatherLon: null },
      { where: { id: req.user.id } },
    );
    res.status(200).json({ weatherLocation: null, weatherLat: null, weatherLon: null });
  } catch (error) {
    console.error("Clear weather location error:", error);
    res.status(500).json({ error: "Server error" });
  }
};

const TRACKING_MODES = ["physical", "mental", "both"];

// updateTrackingMode handles PUT /api/users/tracking-mode
// Changes which symptoms are offered first and whether the pain question is
// asked by default. It never hides anything — search covers the whole catalog
// in every mode.
const updateTrackingMode = async (req, res) => {
  try {
    const { trackingMode } = req.body;
    if (!TRACKING_MODES.includes(trackingMode)) {
      return res.status(400).json({ error: "Invalid tracking mode" });
    }
    await User.update({ trackingMode }, { where: { id: req.user.id } });
    res.status(200).json({ trackingMode });
  } catch (error) {
    console.error("Update tracking mode error:", error);
    res.status(500).json({ error: "Server error" });
  }
};

const markWelcomeSeen = async (req, res) => {
  try {
    // Closing the welcome is what enrols an account in first-visit tips — but
    // only one that hadn't finished it before and was never enrolled. Anyone
    // who finished the welcome before tips existed stays null (no tips).
    await User.update(
      { tipsSeen: resetTips() },
      { where: { id: req.user.id, hasSeenWelcome: false, tipsSeen: null } },
    );
    await User.update({ hasSeenWelcome: true }, { where: { id: req.user.id } });
    res.status(200).json({ hasSeenWelcome: true });
  } catch (error) {
    console.error("Mark welcome seen error:", error);
    res.status(500).json({ error: "Server error" });
  }
};

// ── First-visit tips ───────────────────────────────────────────────────────
// Read fresh on every call rather than from the cached profile, so phone and
// web agree. Writes are read-modify-write under a row lock, so two marks
// landing together (web and phone) can't drop one another's key.

const getTips = async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, { attributes: ["id", "tipsSeen"] });
    if (!user) return res.status(404).json({ error: "User not found" });
    res.status(200).json({ tipsSeen: normalizeTipsSeen(user.tipsSeen) });
  } catch (error) {
    console.error("Get tips error:", error);
    res.status(500).json({ error: "Server error" });
  }
};

const markTipsSeen = async (req, res) => {
  const { screen } = req.params;
  if (!TIP_SCREENS.includes(screen)) return res.status(400).json({ error: "Unknown screen" });
  try {
    const tipsSeen = await sequelize.transaction(async (t) => {
      const user = await User.findByPk(req.user.id, {
        attributes: ["id", "tipsSeen"], transaction: t, lock: t.LOCK.UPDATE,
      });
      if (!user) return undefined;
      const next = markScreenSeen(user.tipsSeen, screen);
      // a null state stays null — marking never enrols anyone
      if (next !== null) await User.update({ tipsSeen: next }, { where: { id: req.user.id }, transaction: t });
      return next;
    });
    if (tipsSeen === undefined) return res.status(404).json({ error: "User not found" });
    res.status(200).json({ tipsSeen });
  } catch (error) {
    console.error("Mark tips seen error:", error);
    res.status(500).json({ error: "Server error" });
  }
};

// Current clients mark tips one at a time, as each feature first appears.
// Body: { ids: [...] }. Unknown ids are ignored; a screen whose every tip is
// marked closes too (server/lib/tips.js).
const markTipIds = async (req, res) => {
  const { ids } = req.body || {};
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 50 || !ids.every((id) => typeof id === "string")) {
    return res.status(400).json({ error: "ids must be a non-empty array of tip ids" });
  }
  try {
    const tipsSeen = await sequelize.transaction(async (t) => {
      const user = await User.findByPk(req.user.id, {
        attributes: ["id", "tipsSeen"], transaction: t, lock: t.LOCK.UPDATE,
      });
      if (!user) return undefined;
      const next = markTipIdsSeen(user.tipsSeen, ids);
      // a null state stays null — marking never enrols anyone
      if (next !== null) await User.update({ tipsSeen: next }, { where: { id: req.user.id }, transaction: t });
      return next;
    });
    if (tipsSeen === undefined) return res.status(404).json({ error: "User not found" });
    res.status(200).json({ tipsSeen });
  } catch (error) {
    console.error("Mark tip ids error:", error);
    res.status(500).json({ error: "Server error" });
  }
};

// Profile's "Show tips": enrols (or re-enrols) this account with nothing seen
const resetTipsSeen = async (req, res) => {
  try {
    await sequelize.transaction(async (t) => {
      await User.findByPk(req.user.id, { attributes: ["id"], transaction: t, lock: t.LOCK.UPDATE });
      await User.update({ tipsSeen: resetTips() }, { where: { id: req.user.id }, transaction: t });
    });
    res.status(200).json({ tipsSeen: resetTips() });
  } catch (error) {
    console.error("Reset tips error:", error);
    res.status(500).json({ error: "Server error" });
  }
};

module.exports = { getTips, markTipsSeen, markTipIds, resetTipsSeen, getProfile, updateProfile, deleteAccount, updateAvatar, deleteAvatar, updateMilestones, markWelcomeSeen, updateNotificationPrefs, updateTimezone, searchWeatherLocation, clearWeatherLocation, updateTrackingMode };
