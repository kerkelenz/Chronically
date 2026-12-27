import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../hooks/useAuth";
import CheckInModal from "../components/CheckInModal";
import { useDoctorReport } from "../lib/useDoctorReport";
import { prefsSummary } from "../utils/reportOptions";
import ReportOptionsModal from "../components/ReportOptionsModal";
import MilestoneCelebration from "../components/MilestoneCelebration";
import WelcomeModal from "../components/WelcomeModal";
import FlaresModal from "../components/FlaresModal";
import AnnouncementCard from "../components/AnnouncementCard";
import TipsOverlay from "../components/TipsOverlay";
import EditCheckInSheet from "../components/EditCheckInSheet";
import {
  Screen, LargeTitle, Card, ListGroup, ListRow, SectionHeading, Button, PillButton, MetricTile, ProgressBar,
} from "../ui";
import LogoMark from "../ui/LogoMark";
import { useHasSidebar } from "../ui/useMediaQuery";
import UserAvatar from "../ui/UserAvatar";
import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";
import { flareSinceLabel, flareCardLabel, localToday } from "../utils/flareHelpers";
import { METRIC_LABELS } from "../utils/metricLabels";
import { formatTime } from "../utils/medicationHelpers";
import { formatWeatherLine, deviceLocale } from "../utils/weatherFormat";
import { MILESTONES, totalCheckInDays } from "../utils/milestones";
import { latestValues, weekSeries, daypartLabel, latestFromLabel, checkInSummary, todayTiles } from "../utils/todayHelpers";
import { fetchMedsAndLogs, buildTodayDoses, logTakenDose } from "../lib/todayDoses";
import { useScreenTips } from "../lib/tipsStore";

const API = import.meta.env.VITE_API_URL;
const HOUR = 60 * 60 * 1000;
const MED_ROWS = 3;

const timeOf = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const nowHHMM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

// the upcoming-appointments label, unchanged
function formatApptLabel(dateStr) {
  const appt = new Date(dateStr);
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const tomorrowStart = new Date(todayStart); tomorrowStart.setDate(tomorrowStart.getDate() + 1);
  const apptDay = new Date(appt); apptDay.setHours(0, 0, 0, 0);
  if (apptDay.getTime() === todayStart.getTime()) return "Today";
  if (apptDay.getTime() === tomorrowStart.getTime()) return "Tomorrow";
  return appt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const textP = (name, color = "ink", extra) => ({ ...textStyle(name), color: c(color), margin: 0, ...extra });

/** A pressable card: the whole card is one button. */
function CardButton({ onPress, label, children }) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={label}
      style={{ display: "block", width: "100%", padding: 0, border: "none", background: "none", textAlign: "left", font: "inherit", color: "inherit", cursor: "pointer", borderRadius: radius.card }}
    >
      <Card>{children}</Card>
    </button>
  );
}

function Tick() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="8" cy="8" r="8" fill={c("success")} />
      <path d="M4.5 8.2l2.3 2.3 4.7-4.9" fill="none" stroke={c("onAccent")} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function DoseRow({ dose, primary, busy, onTake, error, first }) {
  const { med, slot, log } = dose;
  const name = med.dosage ? `${med.name} ${med.dosage}` : med.name;
  return (
    <div style={{ borderTop: first ? "none" : `1px solid ${c("line")}`, padding: `${space[3]}px ${space[7]}px` }}>
      <div style={{ display: "flex", alignItems: "center", gap: space[5], minHeight: size.rowTwoLine - 2 * space[3] }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={textP("bodyStrong")}>{name}</p>
          {log?.status === "taken" ? (
            <p style={{ ...textP("caption", "successInk"), display: "flex", alignItems: "center", gap: space[2] }}>
              <Tick /> {log.takenAt ? `Taken at ${timeOf(log.takenAt)}` : "Taken"}
            </p>
          ) : (
            <p style={textP("caption", "ink2")}>{log ? "Skipped" : slot ? `Due at ${formatTime(slot)}` : "Any time today"}</p>
          )}
        </div>
        {log ? null : (
          <PillButton
            label={busy ? "Taking…" : "Take"}
            kind={primary ? "primary" : "soft"}
            accessibilityLabel={`Take ${name}${slot ? `, due at ${formatTime(slot)}` : ""}`}
            onPress={busy ? undefined : () => onTake(dose)}
          />
        )}
      </div>
      {error ? (
        <p role="alert" style={textP("caption", "caution", { fontWeight: 600, marginTop: space[1] })}>
          Couldn&apos;t log that dose. Please try again.
        </p>
      ) : null}
    </div>
  );
}

function DashboardPage() {
  const { user, token, updateUser } = useAuth();
  const navigate = useNavigate();

  const [checkIns, setCheckIns] = useState([]);
  const [todaysDone, setTodaysDone] = useState(false);
  const [showCheckIn, setShowCheckIn] = useState(false);
  const [checkInPrefill, setCheckInPrefill] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [editingCheckIn, setEditingCheckIn] = useState(null);
  // Flares are a convenience on this screen, so a failed fetch leaves `flares`
  // null and the whole block renders nothing — we never offer to start a
  // second flare without knowing whether one is already going.
  const [flares, setFlares] = useState(null);
  const [flareView, setFlareView] = useState(null); // "ease" | "edit", from the ongoing card

  const [medications, setMedications] = useState([]);
  const [medLogs, setMedLogs] = useState([]);
  const [takenHere, setTakenHere] = useState(() => new Set()); // doses taken from this screen keep their row
  const [doseError, setDoseError] = useState(null);
  const [doseBusy, setDoseBusy] = useState(null); // the dose a Take is in flight for
  const [spoonDay, setSpoonDay] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [announcement, setAnnouncement] = useState(null);
  const [weather, setWeather] = useState([]);
  const {
    exporting, exportError, customizeOpen, openCustomize, closeCustomize, customizeKey, reportPrefs, exportWith,
  } = useDoctorReport({ token, username: user?.username });

  const [celebrationMilestone, setCelebrationMilestone] = useState(null);
  const seededRef = useRef(false);

  const [showWelcome, setShowWelcome] = useState(false);
  useEffect(() => {
    if (user && user.hasSeenWelcome === false) setShowWelcome(true);
  }, [user]);

  useEffect(() => {
    const previous = document.title;
    document.title = "Today";
    return () => { document.title = previous; };
  }, []);

  const hdrs = { Authorization: `Bearer ${token}` };
  const today = localToday();

  const applyCheckIns = (list) => {
    setCheckIns(list);
    const fourHoursAgo = Date.now() - 4 * HOUR;
    setTodaysDone(list.length > 0 && new Date(list[0].createdAt).getTime() > fourHoursAgo);
  };

  const fetchFlares = async () => {
    try {
      const res = await axios.get(`${API}/api/flares`, { headers: hdrs });
      setFlares(res.data.flares || []);
    } catch (err) {
      console.error("Failed to fetch flares:", err);
      setFlares(null);
    }
  };

  // The screen's own data: check-ins and today's doses. If either fails, Today
  // says so and offers a retry, rather than looking like an empty account.
  // "Try again" bumps reloadKey, which runs this again.
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    if (!token) return;
    const h = { Authorization: `Bearer ${token}` };
    const loadCore = async () => {
      try {
        const todayYmd = localToday();
        const [checkInsRes, meds] = await Promise.all([
          axios.get(`${API}/api/checkins`, { headers: h }),
          fetchMedsAndLogs({ token, startDate: todayYmd, endDate: todayYmd }),
        ]);
        const list = checkInsRes.data.checkIns;
        setCheckIns(list);
        setTodaysDone(list.length > 0 && new Date(list[0].createdAt).getTime() > Date.now() - 4 * HOUR);
        setWeather(checkInsRes.data.weather || []);
        setMedications(meds.medications || []);
        setMedLogs(meds.logs || []);
        setLoadError(false);
      } catch (error) {
        console.error("Error loading today:", error);
        setLoadError(true);
      } finally {
        setLoading(false);
      }
    };
    loadCore();
  }, [token, reloadKey]);

  const retryLoad = () => {
    setLoading(true);
    setLoadError(false);
    setReloadKey((k) => k + 1);
  };

  useEffect(() => {
    if (token) fetchFlares();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const h = { Authorization: `Bearer ${token}` };
    axios.get(`${API}/api/appointments`, { headers: h })
      .then((res) => setAppointments(res.data.appointments))
      .catch((err) => console.error("Error fetching appointments:", err));
    // The What's new card. Silent-fail by design: an announcement is a bonus.
    axios.get(`${API}/api/announcements`, { headers: h })
      .then((res) => setAnnouncement(res.data.announcement || null))
      .catch(() => setAnnouncement(null));
    // Read-only: the week summary never creates a spoon day the way opening a
    // day does, so Today can show the budget without seeding anything.
    axios.get(`${API}/api/spoons/week?date=${localToday()}`, { headers: h })
      .then((res) => setSpoonDay((res.data.days || []).find((d) => d.date === localToday()) || null))
      .catch(() => setSpoonDay(null));
  }, [token]);

  // Optimistic: the card animates itself out, so drop it locally either way —
  // a failed dismiss that reappears on the next load is worse than a lost write
  const dismissAnnouncement = async (id) => {
    setAnnouncement(null);
    try {
      await axios.post(`${API}/api/announcements/${id}/dismiss`, {}, { headers: hdrs });
    } catch {
      // nothing to surface — it will simply be offered again next time
    }
  };

  // Path A: silently seed already-achieved milestones for existing accounts (no confetti)
  useEffect(() => {
    if (!user || !token || loading || loadError || seededRef.current) return;
    seededRef.current = true;
    const total = totalCheckInDays(checkIns);
    const already = MILESTONES.filter((m) => total >= m);
    if (already.length === 0) return;
    const current = user.celebratedMilestones || [];
    const unsaved = already.filter((m) => !current.includes(m));
    if (unsaved.length === 0) return;
    const merged = [...current, ...unsaved];
    axios
      .put(`${API}/api/users/milestones`, { celebratedMilestones: merged }, { headers: { Authorization: `Bearer ${token}` } })
      .then(() => updateUser({ ...user, celebratedMilestones: merged }))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, token, loading]);

  // ── check-ins: edit and delete ─────────────────────────────────────────────

  const saveEdit = async (values) => {
    const id = editingCheckIn.id;
    try {
      const response = await axios.put(`${API}/api/checkins/${id}`, values, { headers: hdrs });
      setCheckIns((list) => list.map((ci) => (ci.id === id ? response.data.checkIn : ci)));
      setEditingCheckIn(null);
    } catch (error) {
      console.error("Error updating check-in:", error);
      // a rejected note used to vanish into the console; the sheet shows it
      throw new Error(error.response?.data?.error || "Couldn't save that change. Please try again.", { cause: error });
    }
  };

  const deleteEditing = async () => {
    const id = editingCheckIn.id;
    try {
      await axios.delete(`${API}/api/checkins/${id}`, { headers: hdrs });
      setCheckIns((list) => list.filter((ci) => ci.id !== id));
      setEditingCheckIn(null);
    } catch (error) {
      console.error("Error deleting check-in:", error);
      throw new Error("Couldn't delete that check-in. Please try again.", { cause: error });
    }
  };

  // ── doses ───────────────────────────────────────────────────────────────────

  const take = async (dose) => {
    setDoseBusy(dose.doseKey);
    setDoseError(null);
    try {
      const res = await logTakenDose({ token, dose, today });
      setMedLogs((prev) => [...prev, res.data.log]);
      // log responses carry the medication with its recomputed supply
      const med = res?.data?.medication;
      if (med) setMedications((prev) => prev.map((m) => (m.id === med.id ? med : m)));
      setTakenHere((prev) => new Set(prev).add(dose.doseKey));
    } catch (err) {
      console.error("Error logging take:", err);
      setDoseError(dose.doseKey);
    } finally {
      setDoseBusy(null);
    }
  };

  // ── derived ─────────────────────────────────────────────────────────────────

  // "Same as last time" — only offered when there's a check-in recent enough to
  // still mean something. Sleep is deliberately left out of the copy.
  const lastCheckIn = checkIns[0];
  const repeatPrefill =
    lastCheckIn && Date.now() - new Date(lastCheckIn.createdAt).getTime() <= 7 * 24 * HOUR
      ? {
          painLevel: lastCheckIn.painLevel,
          moodLevel: lastCheckIn.moodLevel,
          energyLevel: lastCheckIn.energyLevel,
          anxietyLevel: lastCheckIn.anxietyLevel,
          appetiteLevel: lastCheckIn.appetiteLevel,
          symptoms: Array.isArray(lastCheckIn.symptoms) ? lastCheckIn.symptoms : [],
        }
      : null;
  // the re-check nudge waits an hour so it doesn't nag right after a check-in
  const overAnHourSinceCheckIn = lastCheckIn && Date.now() - new Date(lastCheckIn.createdAt).getTime() >= HOUR;
  const showCheckInPrompt = checkIns.length === 0 || !todaysDone;
  const showRecheck = todaysDone && overAnHourSinceCheckIn;

  const latest = latestValues(checkIns, today);
  const week = weekSeries(checkIns, today);
  // pain by tracking focus, sleep once ever answered (todayHelpers, shared with mobile)
  const tileMetrics = todayTiles(checkIns, today, user?.trackingMode || "both");

  const doses = buildTodayDoses(medications, medLogs, today);
  const loggedCount = doses.filter((d) => d.log).length;
  const openDoses = doses.filter((d) => !d.log || takenHere.has(d.doseKey));
  const remaining = doses.filter((d) => !d.log).length;
  const medRows = openDoses.slice(0, MED_ROWS);
  const now = nowHHMM();
  const firstDueKey = doses.find((d) => !d.log && (!d.slot || d.slot <= now))?.doseKey;

  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const weekAhead = new Date(Date.now() + 7 * 24 * HOUR);
  const nextAppt = appointments
    .filter((a) => a.status === "upcoming" && new Date(a.date) >= todayStart && new Date(a.date) <= weekAhead)
    .sort((a, b) => new Date(a.date) - new Date(b.date))[0];

  const recent = checkIns.filter((ci) => new Date(ci.createdAt) >= new Date(Date.now() - 24 * HOUR));
  const weatherToday = formatWeatherLine((weather || []).find((w) => w.date === today), deviceLocale());

  // First-visit tips wait for everything that already competes for this screen:
  // the welcome, a milestone, an announcement, and any dialog or sheet.
  const tips = useScreenTips("dashboard", {
    blocked: loading || showWelcome || celebrationMilestone !== null || announcement !== null ||
      showCheckIn || editingCheckIn !== null || flareView !== null || customizeOpen,
  });

  const hasSidebar = useHasSidebar();

  const openCheckIn = (prefill) => { setCheckInPrefill(prefill); setShowCheckIn(true); };

  return (
    <Screen wash>
      <LargeTitle
        overline={new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
        title="Today"
        // the sidebar already shows the full wordmark
        leading={hasSidebar ? null : <LogoMark width={42} height={44} color="ink" label="Chronically" />}
        trailing={
          <button
            type="button"
            aria-label="Profile and settings"
            onClick={() => navigate("/profile")}
            style={{ width: size.iconButton, height: size.iconButton, borderRadius: radius.round, padding: 0, border: "none", background: "none", cursor: "pointer" }}
          >
            <UserAvatar user={user} size={size.iconButton} />
          </button>
        }
      />
      {weatherToday ? <p style={textP("caption", "onBg2", { marginTop: -space[5] })}>{weatherToday}</p> : null}

      {loading ? (
        <p role="status" style={textP("secondary", "onBg2")}>Loading…</p>
      ) : loadError ? (
        <Card>
          <p style={textP("secondary", "ink3", { marginBottom: space[7] })}>
            We couldn&apos;t load today. Check your connection and try again.
          </p>
          <Button kind="soft" label="Try again" onPress={retryLoad} />
        </Card>
      ) : (
        <>
          <AnnouncementCard announcement={announcement} onDismiss={dismissAnnouncement} />

          {(showCheckInPrompt || showRecheck) && (
            <Card>
              <p style={textP("heading")}>
                {showCheckInPrompt ? "How are you feeling right now?" : "Feeling different than earlier?"}
              </p>
              <p style={textP("secondary", "ink2", { marginTop: space[1], marginBottom: space[7] })}>
                {latest.isToday ? `Last check-in at ${timeOf(latest.checkIn.createdAt)}.` : "No check-in yet today."}
              </p>
              <div style={{ display: "flex", gap: space[5] }}>
                <div data-tip="dashboard.checkin" style={{ flex: 1 }}>
                  <Button kind="primary" label="Check in" fill onPress={() => openCheckIn(null)} />
                </div>
                {showCheckInPrompt && repeatPrefill ? (
                  <div style={{ flex: 1 }}>
                    <Button kind="soft" label="Same as last time" fill onPress={() => openCheckIn(repeatPrefill)} />
                  </div>
                ) : null}
              </div>
            </Card>
          )}

          {/* An ongoing flare. Nothing otherwise: starting one lives at the end of
              a check-in and in Trends → Your flares. Nothing renders if the fetch
              failed (flares === null). */}
          {flares !== null && (() => {
            const ongoing = flares.find((f) => !f.endDate);
            if (!ongoing) return null;
            return (
              <section data-tip="dashboard.flare" aria-label={flareCardLabel(ongoing.startDate, today)}>
                <Card>
                  <p style={textP("cardTitle")}>{flareSinceLabel(ongoing.startDate, today)}</p>
                  {ongoing.note ? (
                    <p style={textP("caption", "ink2", { marginTop: space[1], overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" })}>
                      {ongoing.note}
                    </p>
                  ) : null}
                  <div style={{ display: "flex", gap: space[3], marginTop: space[6], alignItems: "center" }}>
                    <Button kind="soft" label="It's eased" accessibilityLabel="End this flare" onPress={() => setFlareView("ease")} />
                    <Button kind="text" label="Edit" onPress={() => setFlareView("edit")} />
                  </div>
                </Card>
              </section>
            );
          })()}

          {checkIns.length > 0 && (
            <>
              <div>
                <SectionHeading
                  title={latest.isToday ? daypartLabel(latest.checkIn.createdAt) : "Latest"}
                  action="Trends"
                  onAction={() => navigate("/trends")}
                />
                {!latest.isToday && latest.checkIn ? (
                  <p style={textP("caption", "onBg2")}>{latestFromLabel(latest.checkIn, today)}</p>
                ) : null}
              </div>
              <div data-tip="dashboard.dials" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: space[5] }}>
                {tileMetrics.map((m) => (
                  <MetricTile key={m} metric={m} value={m === "pain" && latest.values.pain == null ? "No pain" : latest.values[m]} week={week[m]} />
                ))}
              </div>
            </>
          )}

          {doses.length > 0 && (
            <ListGroup>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: space[5], padding: `${space[6]}px ${space[7]}px ${space[3]}px` }}>
                <h2 style={textP("cardTitle")}>Medications</h2>
                <p style={textP("footnote", "ink2")}>{loggedCount} of {doses.length} today</p>
              </div>
              {medRows.map((dose) => (
                <DoseRow
                  key={dose.doseKey}
                  dose={dose}
                  primary={dose.doseKey === firstDueKey}
                  busy={doseBusy === dose.doseKey}
                  error={doseError === dose.doseKey}
                  onTake={take}
                />
              ))}
              {remaining > MED_ROWS ? (
                <ListRow label="All medications" chevron onPress={() => navigate("/medications")} />
              ) : null}
            </ListGroup>
          )}

          {spoonDay && spoonDay.budget > 0 && (() => {
            const sentence = `${spoonDay.spent} of ${spoonDay.budget} used`;
            return (
              <CardButton onPress={() => navigate("/spoons")} label={`Spoons: ${sentence}`}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: space[5] }}>
                  <p style={textP("cardTitle")}>Spoons</p>
                  <p style={textP("secondary", "ink2")}>{sentence}</p>
                </div>
                <ProgressBar value={spoonDay.spent} max={spoonDay.budget} label={sentence} />
              </CardButton>
            );
          })()}

          {nextAppt && (
            <ListGroup>
              <button
                type="button"
                onClick={() => navigate("/appointments")}
                style={{ display: "flex", alignItems: "center", gap: space[5], width: "100%", minHeight: size.rowTwoLine, padding: `${space[5]}px ${space[7]}px`, border: "none", background: "none", textAlign: "left", font: "inherit", color: "inherit", cursor: "pointer" }}
              >
                <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                  <span style={textP("overline", "ink2")}>Next visit</span>
                  <span style={textP("bodyStrong")}>
                    {nextAppt.doctorName}
                    {nextAppt.specialty ? ` — ${nextAppt.specialty}` : ""}
                  </span>
                  <span style={textP("caption", "ink2")}>
                    {formatApptLabel(nextAppt.date)} at {new Date(nextAppt.date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </span>
                <svg width="8" height="14" viewBox="0 0 8 14" aria-hidden="true" style={{ flexShrink: 0, color: c("control") }}>
                  <path d="M1 1l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {/* the doctor report lived on the old appointments card; it keeps
                  that place, under the next visit */}
              <ListRow
                label={exporting ? "Preparing…" : "Prepare doctor report"}
                sublabel={prefsSummary(reportPrefs) || undefined}
                onPress={exporting ? undefined : () => exportWith()}
              />
              <ListRow label="Customize" accessibilityLabel="Customize doctor report" chevron onPress={exporting ? undefined : openCustomize} />
              {exportError ? (
                <p role="alert" style={textP("caption", "caution", { fontWeight: 600, padding: `0 ${space[7]}px ${space[5]}px` })}>
                  Failed to prepare report. Please try again.
                </p>
              ) : null}
            </ListGroup>
          )}

          <SectionHeading title="Last 24 hours" />
          {recent.length === 0 ? (
            <Card>
              <p style={textP("secondary", "ink2")}>No check-ins in the last 24 hours.</p>
            </Card>
          ) : (
            <ListGroup>
              {recent.map((ci, i) => {
                const summary = checkInSummary(ci, METRIC_LABELS);
                const row = (
                  <ListRow
                    key={ci.id}
                    first={i === 0}
                    label={timeOf(ci.createdAt)}
                    sublabel={summary}
                    chevron
                    accessibilityLabel={`Edit the ${timeOf(ci.createdAt)} check-in: ${summary}`}
                    onPress={() => setEditingCheckIn(ci)}
                  />
                );
                return i === 0 ? <div key={ci.id} data-tip="dashboard.history">{row}</div> : row;
              })}
            </ListGroup>
          )}
        </>
      )}

      {editingCheckIn && (
        <EditCheckInSheet
          checkIn={editingCheckIn}
          trackingMode={user?.trackingMode}
          onCancel={() => setEditingCheckIn(null)}
          onSave={saveEdit}
          // deleting was only ever offered on the newest check-in
          canDelete={recent[0]?.id === editingCheckIn.id}
          onDelete={deleteEditing}
        />
      )}

      <ReportOptionsModal
        key={customizeKey}
        open={customizeOpen}
        onClose={closeCustomize}
        onExport={(options) => {
          closeCustomize();
          exportWith(options);
        }}
      />

      {flareView && (
        <FlaresModal
          open
          mode={flareView}
          flare={(flares || []).find((f) => !f.endDate) || null}
          flares={flares || []}
          token={token}
          onClose={() => setFlareView(null)}
          onChanged={fetchFlares}
        />
      )}

      {showCheckIn && (
        <CheckInModal
          askSleep={!checkIns.some((ci) => ci.date === new Date().toLocaleDateString("en-CA"))}
          prefill={checkInPrefill}
          onClose={() => { setShowCheckIn(false); setCheckInPrefill(null); }}
          onComplete={async () => {
            setShowCheckIn(false);
            setCheckInPrefill(null);
            // the check-in may have started a flare: the ongoing card shows now
            fetchFlares();
            const response = await axios.get(`${API}/api/checkins`, { headers: hdrs });
            applyCheckIns(response.data.checkIns);

            // Path B: celebrate genuinely new milestone crossings
            const newTotal = totalCheckInDays(response.data.checkIns);
            const current = user?.celebratedMilestones || [];
            const newlyCrossed = MILESTONES.filter((m) => newTotal >= m && !current.includes(m));
            if (newlyCrossed.length > 0) {
              const updated = [...current, ...newlyCrossed];
              try {
                await axios.put(`${API}/api/users/milestones`, { celebratedMilestones: updated }, { headers: hdrs });
                updateUser({ ...user, celebratedMilestones: updated });
                setCelebrationMilestone(Math.max(...newlyCrossed));
              } catch {
                // the celebration is a nicety: if saving it fails, the next
                // dashboard load will try again rather than block the check-in
              }
            }
          }}
        />
      )}

      {showWelcome && <WelcomeModal onClose={() => setShowWelcome(false)} />}

      {tips.show && <TipsOverlay screen="dashboard" tipsSeen={tips.tipsSeen} onDone={tips.done} />}

      {celebrationMilestone && (
        <MilestoneCelebration milestone={celebrationMilestone} onDismiss={() => setCelebrationMilestone(null)} />
      )}
    </Screen>
  );
}

export default DashboardPage;
