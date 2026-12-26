import { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, Image, Pressable, ActivityIndicator, RefreshControl } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Screen, LargeTitle, Card, ListGroup, ListRow, SectionHeading, Button, PillButton, MetricTile, ProgressBar,
} from "../../components/ui";
import { useTheme, textStyle } from "../../theme/useTheme";
import FlaresSheet from "../../components/FlaresSheet";
import EditCheckInSheet from "../../components/EditCheckInSheet";
import { flareSinceLabel, flareCardLabel, localToday } from "../../theme/flareHelpers";
import { useAuth } from "../../context/AuthContext";
import api from "../../lib/api";
import { openCheckIn } from "../../lib/checkinNav";
import { METRIC_LABELS } from "../../theme/metrics";
import {
  latestValues, weekSeries, daypartLabel, latestFromLabel, checkInSummary, todayTiles,
} from "../../theme/todayHelpers";
import { buildTodayDoses, logDoseTaken } from "../../lib/todayDoses";
import { formatTime } from "../../theme/medications";
import MilestoneCelebration from "../../components/MilestoneCelebration";
import WelcomeModal from "../../components/WelcomeModal";
import NotificationPrimer from "../../components/NotificationPrimer";
import AnnouncementCard from "../../components/AnnouncementCard";
import { formatWeatherLine, deviceLocale } from "../../theme/weatherFormat";
import { getPushDeclined } from "../../lib/storage";
import { getPermissionState } from "../../lib/pushNotifications";
import TipAnchor from "../../components/TipAnchor";
import TipsOverlay from "../../components/TipsOverlay";
import { useScreenTips } from "../../lib/tipsStore";
import { useTipScroll } from "../../lib/tipAnchors";
import { MILESTONES, totalCheckInDays } from "../../lib/milestones";

const LOGO = require("../../assets/logo-mark.png");
const LOAD_ERROR = "We couldn't load today. Check your connection and try again.";
const DAY = 24 * 60 * 60 * 1000;
const MAX_DOSE_ROWS = 3;

const timeOf = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

function formatApptLabel(dateStr) {
  const appt = new Date(dateStr);
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const tomorrowStart = new Date(todayStart);
  tomorrowStart.setDate(tomorrowStart.getDate() + 1);
  const apptDay = new Date(appt);
  apptDay.setHours(0, 0, 0, 0);
  if (apptDay.getTime() === todayStart.getTime()) return "Today";
  if (apptDay.getTime() === tomorrowStart.getTime()) return "Tomorrow";
  return appt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// Everything Today reads, in one go. Check-ins and appointments are the
// screen; a failure there is the error state. The rest are bonuses: each one
// that fails is simply left off the screen (null), never shown as empty.
async function loadToday(today) {
  const [checkInsRes, apptRes, announcement, flares, meds, spoonDay] = await Promise.all([
    api.get("/api/checkins"),
    api.get("/api/appointments"),
    api.get("/api/announcements").then((r) => r.data.announcement).catch(() => null),
    api.get("/api/flares").then((r) => r.data.flares || []).catch(() => null),
    Promise.all([
      api.get("/api/medications"),
      api.get(`/api/medications/logs?startDate=${today}&endDate=${today}`),
    ])
      .then(([m, l]) => ({ medications: m.data.medications || [], logs: l.data.logs || [] }))
      .catch(() => null),
    // the week summary is read-only: GET /api/spoons/day would create a day
    // for someone who never plans spoons
    api.get(`/api/spoons/week?date=${today}`)
      .then((r) => (r.data.days || []).find((d) => d.date === today) || null)
      .catch(() => null),
  ]);
  return {
    checkIns: checkInsRes.data.checkIns || [],
    weather: checkInsRes.data.weather || [],
    appointments: apptRes.data.appointments || [],
    announcement: announcement || null,
    flares,
    meds,
    spoonDay,
  };
}

function Logo() {
  const { c } = useTheme();
  return (
    <Image
      source={LOGO}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Chronically"
      resizeMode="contain"
      style={{ width: 42, height: 44, tintColor: c.onBgLink }}
    />
  );
}

function ProfileButton({ user, onPress }) {
  const { c, radius, size } = useTheme();
  const initials = user?.username?.slice(0, 2).toUpperCase() || "?";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Profile and settings"
      onPress={onPress}
      style={{
        width: size.iconButton,
        height: size.iconButton,
        borderRadius: radius.round,
        backgroundColor: c.accentSoft,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {user?.avatar ? (
        <Image source={{ uri: user.avatar }} style={{ width: size.iconButton, height: size.iconButton }} />
      ) : (
        <Text style={[textStyle("bodyStrong"), { color: c.accentSoftInk }]}>{initials}</Text>
      )}
    </Pressable>
  );
}

function DoseRow({ dose, primary, busy, failed, onTake }) {
  const { c, size, space } = useTheme();
  const { med, slot, log } = dose;
  const name = med.dosage ? `${med.name} ${med.dosage}` : med.name;
  const when = slot ? `Due at ${formatTime(slot)}` : "Any time today";
  // the same three states, words and order as the web Today
  const status = log?.status === "taken" ? (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
      <Ionicons name="checkmark-circle" size={16} color={c.success} />
      <Text style={[textStyle("caption"), { color: c.successInk }]}>{log.takenAt ? `Taken at ${timeOf(log.takenAt)}` : "Taken"}</Text>
    </View>
  ) : (
    <Text style={[textStyle("caption"), { color: c.ink2 }]}>{log ? "Skipped" : when}</Text>
  );
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: c.line, paddingHorizontal: space[7], paddingVertical: space[3] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[5], minHeight: size.rowTwoLine - space[3] * 2 }}>
        <View style={{ flex: 1 }}>
          <Text style={[textStyle("bodyStrong"), { color: c.ink }]}>{name}</Text>
          {status}
        </View>
        {log ? null : (
          <PillButton
            label={busy ? "Taking…" : "Take"}
            kind={primary ? "primary" : "soft"}
            accessibilityLabel={`Take ${name}${slot ? `, due at ${formatTime(slot)}` : ""}`}
            onPress={busy ? undefined : onTake}
          />
        )}
      </View>
      {failed ? (
        <Text accessibilityRole="alert" style={[textStyle("caption"), { color: c.caution, fontWeight: "600", marginTop: space[1] }]}>
          Couldn&apos;t log that dose. Please try again.
        </Text>
      ) : null}
    </View>
  );
}

export default function TodayScreen() {
  const { user, updateUser } = useAuth();
  const router = useRouter();
  const { c, space } = useTheme();
  const [checkIns, setCheckIns] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [announcement, setAnnouncement] = useState(null);
  const [weather, setWeather] = useState([]);
  // null means "we don't know" — the fetch failed, so the block renders nothing
  const [flares, setFlares] = useState(null);
  const [meds, setMeds] = useState(null); // { medications, logs } or null
  const [spoonDay, setSpoonDay] = useState(null);
  const [flareView, setFlareView] = useState(null); // "ease" | "edit", from the ongoing card
  const [editingCheckIn, setEditingCheckIn] = useState(null);
  const [editError, setEditError] = useState("");
  const [saving, setSaving] = useState(false);
  const [celebration, setCelebration] = useState(null);
  const [showWelcome, setShowWelcome] = useState(false);
  const [showPrimer, setShowPrimer] = useState(false);
  // doses Take was pressed on this visit: they stay in their row, now "Taken"
  const [takenHere, setTakenHere] = useState(() => new Set());
  const [doseBusy, setDoseBusy] = useState(null);
  const [doseFailed, setDoseFailed] = useState(null);

  // First-visit tips wait for everything that already competes for this screen:
  // the welcome, the notification primer, a milestone, an announcement, and
  // any sheet or dialog (the kit ones also count themselves in).
  const tipScroll = useTipScroll();
  const tips = useScreenTips("dashboard", {
    blocked: loading || !!error || showWelcome || showPrimer || celebration !== null ||
      announcement !== null || editingCheckIn !== null || flareView !== null,
  });
  const isFirstLoadRef = useRef(true);
  const seededRef = useRef(false);

  const apply = (data) => {
    setCheckIns(data.checkIns);
    setWeather(data.weather);
    setAppointments(data.appointments);
    setAnnouncement(data.announcement);
    setFlares(data.flares);
    setMeds(data.meds);
    setSpoonDay(data.spoonDay);
    setTakenHere(new Set());
    setDoseFailed(null);
    setError(null);
  };

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (isFirstLoadRef.current) setLoading(true);
      (async () => {
        try {
          const data = await loadToday(localToday());
          if (active) {
            apply(data);
            isFirstLoadRef.current = false;
          }
        } catch {
          if (active) setError(LOAD_ERROR);
        } finally {
          if (active) setLoading(false);
        }
      })();
      return () => {
        active = false;
      };
    }, []),
  );

  useEffect(() => {
    if (user && user.hasSeenWelcome === false) setShowWelcome(true);
  }, [user]);

  // Ask about notifications once, only after Welcome is out of the way — two
  // modals stacked on a first launch is not a welcome — and only once there is
  // a check-in to remind someone about: a first run should not meet a
  // permission request before it has done anything. Asked once ever: "Not now"
  // is remembered, and Profile is where it can be turned on later.
  useEffect(() => {
    let active = true;
    if (!user || showWelcome || loading || checkIns.length === 0) return;
    (async () => {
      if (await getPushDeclined()) return;
      const state = await getPermissionState();
      if (active && state === "undetermined") setShowPrimer(true);
    })();
    return () => {
      active = false;
    };
  }, [user, showWelcome, loading, checkIns.length]);

  useEffect(() => {
    if (!user || loading) return;
    const total = totalCheckInDays(checkIns);
    const achieved = MILESTONES.filter((m) => total >= m);
    const current = user.celebratedMilestones || [];
    const newly = achieved.filter((m) => !current.includes(m));
    if (newly.length === 0) {
      seededRef.current = true;
      return;
    }
    const merged = [...current, ...newly];
    const wasSeeded = seededRef.current;
    seededRef.current = true;
    api
      .put("/api/users/milestones", { celebratedMilestones: merged })
      .then(() => updateUser({ ...user, celebratedMilestones: merged }))
      .then(() => {
        if (wasSeeded) setCelebration(Math.max(...newly));
      })
      .catch(() => {});
  }, [checkIns, user, loading]);

  async function refetchFlares() {
    try {
      const r = await api.get("/api/flares");
      setFlares(r.data.flares || []);
    } catch {
      setFlares(null);
    }
  }

  async function reload({ pull = false } = {}) {
    if (pull) setRefreshing(true);
    try {
      apply(await loadToday(localToday()));
    } catch {
      setError(LOAD_ERROR);
    } finally {
      if (pull) setRefreshing(false);
    }
  }

  // Optimistic: the card has already animated itself out by the time this runs,
  // so drop it locally whatever the server says
  const dismissAnnouncement = async (id) => {
    setAnnouncement(null);
    try {
      await api.post(`/api/announcements/${id}/dismiss`);
    } catch {
      // it will simply be offered again on a later load
    }
  };

  const openEdit = (checkIn) => {
    setEditError("");
    setEditingCheckIn(checkIn);
  };

  const handleUpdateCheckIn = async () => {
    if (!editingCheckIn) return;
    setEditError("");
    setSaving(true);
    try {
      const res = await api.put(`/api/checkins/${editingCheckIn.id}`, {
        painLevel: editingCheckIn.painLevel,
        moodLevel: editingCheckIn.moodLevel,
        energyLevel: editingCheckIn.energyLevel,
        anxietyLevel: editingCheckIn.anxietyLevel,
        appetiteLevel: editingCheckIn.appetiteLevel,
        sleepLevel: editingCheckIn.sleepLevel,
        symptoms: editingCheckIn.symptoms?.length > 0 ? editingCheckIn.symptoms : null,
        // always sent, so emptying the field clears the note
        note: (editingCheckIn.note ?? "").trim() || null,
      });
      setCheckIns((prev) => prev.map((ci) => (ci.id === editingCheckIn.id ? res.data.checkIn : ci)));
      setEditingCheckIn(null);
    } catch (e) {
      console.error("Update check-in failed:", e);
      setEditError(e.response?.data?.error || "Couldn't save that change. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const deleteEditing = async () => {
    const id = editingCheckIn?.id;
    if (!id) return;
    try {
      await api.delete(`/api/checkins/${id}`);
      setCheckIns((prev) => prev.filter((ci) => ci.id !== id));
      setEditingCheckIn(null);
    } catch (e) {
      console.error("Delete check-in failed:", e);
      setEditError("Couldn't delete that check-in. Please try again.");
    }
  };

  const today = localToday();

  const takeDose = async (dose) => {
    setDoseBusy(dose.doseKey);
    setDoseFailed(null);
    try {
      // the same call Medications makes (lib/todayDoses)
      const res = await logDoseTaken(dose, today);
      setMeds((prev) => (prev ? { ...prev, logs: [...prev.logs, res.data.log] } : prev));
      setTakenHere((prev) => new Set(prev).add(dose.doseKey));
    } catch {
      setDoseFailed(dose.doseKey);
    } finally {
      setDoseBusy(null);
    }
  };

  // ── Loading (first launch only) ────────────────────────────────────────────

  if (loading) {
    return (
      <Screen scroll={false} wash>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: space[5] }}>
          <ActivityIndicator size="large" color={c.onBgLink} />
          <Text style={[textStyle("body"), { color: c.ink }]}>Loading your data…</Text>
          <Text style={[textStyle("footnote"), { color: c.onBg2, textAlign: "center" }]}>
            The server may take a moment to wake up.
          </Text>
        </View>
      </Screen>
    );
  }

  // ── Derived values ─────────────────────────────────────────────────────────

  const latestCheckIn = checkIns[0];
  const fourHoursAgo = Date.now() - 4 * 60 * 60 * 1000;
  const todaysDone = latestCheckIn ? new Date(latestCheckIn.createdAt).getTime() > fourHoursAgo : false;
  // the re-check nudge waits an hour so it doesn't nag right after a check-in
  const overAnHourSinceCheckIn =
    latestCheckIn && Date.now() - new Date(latestCheckIn.createdAt).getTime() >= 60 * 60 * 1000;
  // sleep is asked only on the first check-in of the day
  const askSleep = !checkIns.some((ci) => ci.date === today);

  // "Same as last time" — only offered when there's a check-in recent enough to
  // still mean something. Sleep is deliberately left out of the copy.
  const repeatPrefill =
    latestCheckIn && Date.now() - new Date(latestCheckIn.createdAt).getTime() <= 7 * DAY
      ? {
          painLevel: latestCheckIn.painLevel,
          moodLevel: latestCheckIn.moodLevel,
          energyLevel: latestCheckIn.energyLevel,
          anxietyLevel: latestCheckIn.anxietyLevel,
          appetiteLevel: latestCheckIn.appetiteLevel,
          symptoms: Array.isArray(latestCheckIn.symptoms) ? latestCheckIn.symptoms : [],
        }
      : null;

  // the check-in card: the prompt until there's a check-in in the last four
  // hours, then — after an hour — the re-check; nothing in between
  const checkInMode = checkIns.length === 0 || !todaysDone ? "prompt" : overAnHourSinceCheckIn ? "recheck" : null;

  const latest = latestValues(checkIns, today);
  const latestTodayLine = latest.isToday ? `Last check-in at ${timeOf(latest.checkIn.createdAt)}.` : "No check-in yet today.";
  const series = weekSeries(checkIns, today);
  // pain by tracking focus, sleep once ever answered (todayHelpers, shared with the web)
  const tileMetrics = todayTiles(checkIns, today, user?.trackingMode || "both");

  const weatherToday = (weather || []).find((w) => w.date === today);
  const weatherLine = weatherToday ? formatWeatherLine(weatherToday, deviceLocale()) : null;

  const ongoingFlare = flares ? flares.find((f) => !f.endDate) : null;

  const doses = meds ? buildTodayDoses(meds.medications, meds.logs, today) : [];
  const nowHm = new Date().toTimeString().slice(0, 5);
  const isDue = (d) => !d.slot || d.slot <= nowHm;
  const open = doses.filter((d) => !d.log || takenHere.has(d.doseKey));
  // due now or overdue first (anytime counts as due), then the next upcoming
  const ordered = [...open.filter(isDue), ...open.filter((d) => !isDue(d))];
  const doseRows = ordered.slice(0, MAX_DOSE_ROWS);
  const firstDueKey = ordered.find((d) => !d.log && isDue(d))?.doseKey;
  const remaining = doses.filter((d) => !d.log).length;
  const shownRemaining = doseRows.filter((d) => !d.log).length;
  const loggedCount = doses.filter((d) => d.log).length;

  const showSpoons = spoonDay && spoonDay.budget > 0;
  const spoonLine = showSpoons ? `${spoonDay.spent} of ${spoonDay.budget} used` : "";

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const sevenDaysFromNow = new Date(Date.now() + 7 * DAY);
  const nextAppt = appointments
    .filter((a) => a.status === "upcoming" && new Date(a.date) >= todayStart && new Date(a.date) <= sevenDaysFromNow)
    .sort((a, b) => new Date(a.date) - new Date(b.date))[0];

  const recentCheckIns = checkIns.filter((ci) => new Date(ci.createdAt) >= Date.now() - DAY);

  // ── Screen ─────────────────────────────────────────────────────────────────

  return (
    <>
      <Screen
        wash
        scrollRef={tipScroll.scrollRef}
        onScroll={tipScroll.onScroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => reload({ pull: true })} tintColor={c.onBgLink} colors={[c.onBgLink]} />}
      >
        <View>
          <LargeTitle
            title="Today"
            overline={new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
            leading={<Logo />}
            trailing={<ProfileButton user={user} onPress={() => router.push("/(tabs)/profile")} />}
          />
          {weatherLine && !error ? (
            <Text style={[textStyle("caption"), { color: c.onBg2, marginTop: space[2] }]}>{weatherLine}</Text>
          ) : null}
        </View>

        {error ? (
          <Card>
            <Text style={[textStyle("secondary"), { color: c.ink, marginBottom: space[5] }]}>{error}</Text>
            <Button kind="soft" label="Try again" onPress={() => reload()} />
          </Card>
        ) : (
          <>
            <AnnouncementCard announcement={announcement} onDismiss={dismissAnnouncement} />

            {checkInMode ? (
              <Card>
                <Text style={[textStyle("heading"), { color: c.ink }]}>
                  {checkInMode === "prompt" ? "How are you feeling right now?" : "Feeling different than earlier?"}
                </Text>
                <Text style={[textStyle("secondary"), { color: c.ink2, marginTop: space[1], marginBottom: space[7] }]}>
                  {latestTodayLine}
                </Text>
                <View style={{ flexDirection: "row", gap: space[5] }}>
                  <TipAnchor id="dashboard.checkin" style={{ flex: 1 }}>
                    <Button kind="primary" fill label="Check in" onPress={() => openCheckIn(askSleep)} />
                  </TipAnchor>
                  {checkInMode === "prompt" && repeatPrefill ? (
                    <View style={{ flex: 1 }}>
                      <Button kind="soft" fill label="Same as last time" onPress={() => openCheckIn(askSleep, repeatPrefill)} />
                    </View>
                  ) : null}
                </View>
              </Card>
            ) : null}

            {/* An ongoing flare. Nothing otherwise: starting one lives at the end
                of a check-in and in Trends → Your flares. */}
            {ongoingFlare ? (
              <TipAnchor id="dashboard.flare">
                <Card>
                  <Text
                    accessibilityLabel={flareCardLabel(ongoingFlare.startDate, today)}
                    style={[textStyle("cardTitle"), { color: c.ink }]}
                  >
                    {flareSinceLabel(ongoingFlare.startDate, today)}
                  </Text>
                  {ongoingFlare.note ? (
                    <Text numberOfLines={1} style={[textStyle("secondary"), { color: c.ink2, marginTop: space[1] }]}>
                      {ongoingFlare.note}
                    </Text>
                  ) : null}
                  <View style={{ flexDirection: "row", gap: space[5], marginTop: space[7], flexWrap: "wrap" }}>
                    <Button kind="soft" label="It's eased" accessibilityLabel="End this flare" onPress={() => setFlareView("ease")} />
                    <Button kind="text" label="Edit" accessibilityLabel="Edit this flare" onPress={() => setFlareView("edit")} />
                  </View>
                </Card>
              </TipAnchor>
            ) : null}

            {latest.checkIn ? (
              <View style={{ gap: space[5] }}>
                <View>
                  <SectionHeading
                    title={latest.isToday ? daypartLabel(latest.checkIn.createdAt) : "Latest"}
                    action="Trends"
                    onAction={() => router.push("/(tabs)/trends")}
                  />
                  {!latest.isToday ? (
                    <Text style={[textStyle("caption"), { color: c.onBg2 }]}>{latestFromLabel(latest.checkIn, today)}</Text>
                  ) : null}
                </View>
                <TipAnchor id="dashboard.dials">
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[5] }}>
                    {tileMetrics.map((m) => (
                      <View key={m} style={{ width: "47%", flexGrow: 1 }}>
                        <MetricTile metric={m} value={m === "pain" && latest.values.pain == null ? "No pain" : latest.values[m]} week={series[m]} />
                      </View>
                    ))}
                  </View>
                </TipAnchor>
              </View>
            ) : null}

            {doses.length > 0 ? (
              <ListGroup>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    paddingHorizontal: space[7],
                    paddingVertical: space[6],
                  }}
                >
                  <Text accessibilityRole="header" style={[textStyle("cardTitle"), { color: c.ink }]}>Medications</Text>
                  <Text style={[textStyle("footnote"), { color: c.ink2 }]}>{`${loggedCount} of ${doses.length} today`}</Text>
                </View>
                {doseRows.map((d) => (
                  <DoseRow
                    key={d.doseKey}
                    dose={d}
                    primary={d.doseKey === firstDueKey}
                    busy={doseBusy === d.doseKey}
                    failed={doseFailed === d.doseKey}
                    onTake={() => takeDose(d)}
                  />
                ))}
                {remaining > shownRemaining ? (
                  <ListRow label="All medications" chevron onPress={() => router.push("/(tabs)/medications")} />
                ) : null}
              </ListGroup>
            ) : null}

            {showSpoons ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Spoons, ${spoonLine}`}
                onPress={() => router.push("/(tabs)/spoons")}
              >
                <Card>
                  <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: space[5] }}>
                    <Text style={[textStyle("cardTitle"), { color: c.ink }]}>Spoons</Text>
                    <Text style={[textStyle("secondary"), { color: c.ink2 }]}>{spoonLine}</Text>
                  </View>
                  <ProgressBar value={Math.min(spoonDay.spent, spoonDay.budget)} max={spoonDay.budget} label={spoonLine} />
                </Card>
              </Pressable>
            ) : null}

            {nextAppt ? (
              <ListGroup>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push("/(tabs)/appointments")}
                  style={{ flexDirection: "row", alignItems: "center", gap: space[5], minHeight: 60, paddingHorizontal: space[7], paddingVertical: space[5] }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[textStyle("overline"), { color: c.ink2 }]}>Next visit</Text>
                    <Text style={[textStyle("bodyStrong"), { color: c.ink }]}>
                      {nextAppt.doctorName}
                      {nextAppt.specialty ? ` — ${nextAppt.specialty}` : ""}
                    </Text>
                    <Text style={[textStyle("caption"), { color: c.ink2 }]}>
                      {`${formatApptLabel(nextAppt.date)} at ${timeOf(nextAppt.date)}`}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={c.control} />
                </Pressable>
              </ListGroup>
            ) : null}

            <SectionHeading title="Last 24 hours" />
            {recentCheckIns.length === 0 ? (
              <Card>
                <Text style={[textStyle("secondary"), { color: c.ink2 }]}>No check-ins in the last 24 hours.</Text>
              </Card>
            ) : (
              <ListGroup>
                {recentCheckIns.map((ci, i) => {
                  const row = (
                    <ListRow
                      key={ci.id}
                      first={i === 0}
                      label={timeOf(ci.createdAt)}
                      sublabel={checkInSummary(ci, METRIC_LABELS)}
                      chevron
                      accessibilityLabel={`Edit the ${timeOf(ci.createdAt)} check-in`}
                      onPress={() => openEdit(ci)}
                    />
                  );
                  return i === 0 ? <TipAnchor key={ci.id} id="dashboard.history">{row}</TipAnchor> : row;
                })}
              </ListGroup>
            )}
          </>
        )}
      </Screen>

      <EditCheckInSheet
        checkIn={editingCheckIn}
        setCheckIn={setEditingCheckIn}
        savedSymptoms={checkIns.find((ci) => ci.id === editingCheckIn?.id)?.symptoms}
        trackingMode={user?.trackingMode || "both"}
        onSave={handleUpdateCheckIn}
        onCancel={() => { setEditError(""); setEditingCheckIn(null); }}
        saving={saving}
        error={editError}
        // as before, only the latest check-in can be deleted
        onDelete={editingCheckIn && editingCheckIn.id === latestCheckIn?.id ? deleteEditing : undefined}
      />

      {showWelcome && <WelcomeModal onClose={() => setShowWelcome(false)} />}

      {showPrimer && <NotificationPrimer onDone={() => setShowPrimer(false)} />}

      {tips.show && (
        <TipsOverlay screen="dashboard" tipsSeen={tips.tipsSeen} onDone={tips.done} scroll={tipScroll} />
      )}

      {celebration && <MilestoneCelebration milestone={celebration} onDismiss={() => setCelebration(null)} />}

      {flareView ? (
        <FlaresSheet
          visible
          mode={flareView}
          flare={(flares || []).find((f) => !f.endDate) || null}
          flares={flares || []}
          onClose={() => setFlareView(null)}
          onChanged={refetchFlares}
        />
      ) : null}
    </>
  );
}
