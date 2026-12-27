import { useState, useEffect } from "react";
import axios from "axios";
import { useAuth } from "../hooks/useAuth";
import { track } from "../lib/analytics";
import {
  Screen, LargeTitle, Card, ListGroup, ListRow, SectionHeading, Button, PillButton,
  SegmentedControl, OptionList, ProgressBar, Sheet, ConfirmDialog,
} from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";
import MedHistoryModal from "../components/MedHistoryModal";
import MedFormSheet from "../components/MedFormSheet";
import MedDetailSheet from "../components/MedDetailSheet";
import {
  formatTime,
  resolvePattern,
  describeSchedule,
  nextDueDate,
  SKIP_REASONS,
  supplyLine,
  HELPED_CHOICES,
} from "../utils/medicationHelpers";
import TipsOverlay from "../components/TipsOverlay";
import { useScreenTips } from "../lib/tipsStore";
import { fetchMedsAndLogs, buildTodayDoses, logTakenDose } from "../lib/todayDoses";
import { doseAmount, doseState, dueOverline } from "../utils/doseDisplay";

const EMPTY_FORM = {
  name: "",
  type: "pill",
  dosage: "",
  pattern: "daily", // daily | specific_days | every_n_days | monthly | as_needed
  daysOfWeek: [],
  intervalDays: 2,
  startDate: "", // filled with today when the sheet opens
  scheduledTimes: ["08:00"],
  notes: "",
  removalOffsetHours: 12, // patches only — ignored for every other form
  // supply, all as strings because they come from number inputs. `supplyDirty`
  // is what lets an edit leave the count alone: the field is prefilled with
  // the computed *remaining*, so sending it untouched would silently restart
  // the supply period with a smaller number.
  supplyCount: "",
  unitsPerDose: "1",
  refillReminderDays: "7",
  remindRefill: true,
  supplyDirty: false,
};

// A dose is "due now" from its time until this many minutes after; past that
// and still unanswered it reads "Not logged" — neutral, never "missed", and it
// can still be answered. Nothing is stored for it.

const LOAD_ERROR = "We couldn't load your medications. Check your connection and try again.";
const ROW_ERROR = "Couldn't save, try again";

// ── Date helpers ──────────────────────────────────────────────────────────────

function ymdToDate(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatTakenAt(isoString) {
  return new Date(isoString).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

/** Last n local dates ending at endYmd, oldest → newest. */
function lastNDates(n, endYmd) {
  const end = ymdToDate(endYmd);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(end);
    d.setDate(end.getDate() - (n - 1 - i));
    return d.toLocaleDateString("en-CA");
  });
}

/** "Next: today · 8:00 AM" / "Next: tomorrow" / "Next: Friday" / "Next: Aug 12" — null for PRN. */
function nextDoseLabel(med, today) {
  const next = nextDueDate(med, today);
  if (!next) return null;
  const firstTime = (med.scheduledTimes || []).filter(Boolean)[0];
  if (next === today) {
    return firstTime ? `Next: today · ${formatTime(firstTime)}` : "Next: today";
  }
  const diff = Math.round((ymdToDate(next) - ymdToDate(today)) / 86400000);
  if (diff === 1) return "Next: tomorrow";
  if (diff <= 6) return `Next: ${ymdToDate(next).toLocaleDateString("en-US", { weekday: "long" })}`;
  return `Next: ${ymdToDate(next).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}

const nameOf = (med) => (med.dosage ? `${med.name} ${med.dosage}` : med.name);
// due / later / "Not logged" windows and the dose words: utils/doseDisplay
// (paired with mobile, so both screens say exactly the same thing)

const timeLabel = (slot) => (slot ? formatTime(slot) : "Any time");
const scheduledLine = (dose) =>
  `${doseAmount(dose.med)}, ${dose.slot ? `scheduled for ${formatTime(dose.slot)}` : "any time today"}`;

const text = (name, color = "ink", extra) => ({ ...textStyle(name), color: c(color), margin: 0, ...extra });

function Tick() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" style={{ flexShrink: 0 }}>
      <circle cx="8" cy="8" r="8" fill={c("success")} />
      <path d="M4.5 8.2l2.3 2.3 4.7-4.9" fill="none" stroke={c("onAccent")} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function AddButton({ onPress }) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label="Add a medication"
      style={{
        width: size.iconButton, height: size.iconButton, borderRadius: radius.round, border: "none",
        background: c("accentSoft"), color: c("accent"), cursor: "pointer",
        display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
      }}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

// ── MedicationsPage ───────────────────────────────────────────────────────────

function MedicationsPage() {
  const { token } = useAuth();
  const [medications, setMedications] = useState([]);
  const [weekLogs, setWeekLogs] = useState([]); // last 7 days incl. today
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [refillFor, setRefillFor] = useState(null);
  const [historyFor, setHistoryFor] = useState(null);
  const [refillCount, setRefillCount] = useState("");
  const [refillBusy, setRefillBusy] = useState(false);
  const [refillError, setRefillError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [busyKey, setBusyKey] = useState(null); // the dose a request is in flight for
  const [detailId, setDetailId] = useState(null);
  const [detailError, setDetailError] = useState("");
  const [answerFor, setAnswerFor] = useState(null); // a later or not-logged dose being answered early
  // a skipped dose being given (or relieved of) a reason: { log, doseKey, name, time }
  const [skippedFor, setSkippedFor] = useState(null);
  const [reasonPick, setReasonPick] = useState(null);
  const [reasonBusy, setReasonBusy] = useState(false);
  const [reasonError, setReasonError] = useState("");
  const [undoFor, setUndoFor] = useState(null); // { log, key, title, message }
  const [loadNonce, setLoadNonce] = useState(0);

  const hdrs = { Authorization: `Bearer ${token}` };
  const today = new Date().toLocaleDateString("en-CA");
  const weekDates = lastNDates(7, today);
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const detailMed = detailId != null ? medications.find((m) => m.id === detailId) || null : null;
  const tips = useScreenTips("medications", {
    blocked:
      loading || showModal || deleteConfirm !== null || refillFor !== null || historyFor !== null ||
      detailMed !== null || answerFor !== null || skippedFor !== null || undoFor !== null,
  });

  // One range call covers both: today's list reads the today slice, the
  // detail sheet's dots read the whole week.
  useEffect(() => {
    let active = true;
    const fetchMedications = async () => {
      setLoading(true);
      setLoadError(false);
      try {
        const { medications: meds, logs } = await fetchMedsAndLogs({ token, startDate: weekDates[0], endDate: today });
        if (!active) return;
        setMedications(meds);
        setWeekLogs(logs);
      } catch (err) {
        console.error("Error fetching medications:", err);
        if (active) setLoadError(true);
      } finally {
        if (active) setLoading(false);
      }
    };
    if (token) fetchMedications();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, loadNonce]);

  const openAdd = () => {
    setForm({ ...EMPTY_FORM, startDate: today });
    setFormError("");
    setShowModal(true);
  };

  const openEdit = (med) => {
    const p = resolvePattern(med);
    const pattern = ["daily", "specific_days", "every_n_days", "monthly", "as_needed"].includes(p.kind)
      ? p.kind
      : "daily";
    const anchorYmd = med.startDate || new Date(med.createdAt).toLocaleDateString("en-CA");
    setForm({
      id: med.id,
      name: med.name,
      type: med.type,
      dosage: med.dosage || "",
      pattern,
      daysOfWeek: p.kind === "specific_days" ? p.days : [],
      intervalDays: p.kind === "every_n_days" ? p.n : 2,
      startDate: anchorYmd,
      scheduledTimes: med.scheduledTimes || [],
      notes: med.notes || "",
      removalOffsetHours: med.removalOffsetHours ?? 12,
      // prefilled with what is actually left, not the number last counted:
      // that is the figure the user would recount against
      supplyCount: med.supply ? String(med.supply.remaining) : "",
      unitsPerDose: String(med.unitsPerDose ?? 1),
      refillReminderDays: String(med.refillReminderDays ?? 7),
      remindRefill: med.refillReminderDays != null,
      supplyDirty: false,
    });
    setFormError("");
    setShowModal(true);
  };

  // saving always writes the canonical shape — the legacy enums are never
  // written again, and `active` is omitted so editing a paused med keeps it paused
  const handleSave = async () => {
    if (!form.name.trim() || saving) return;
    setSaving(true);
    setFormError("");
    try {
      const times = form.pattern === "as_needed" ? [] : form.scheduledTimes.filter(Boolean);
      const payload = {
        name: form.name.trim(),
        type: form.type,
        dosage: form.dosage.trim() || null,
        frequency: form.pattern,
        frequencyWeeks: null,
        scheduledTimes: form.pattern === "as_needed" ? [] : times.length > 0 ? times : null,
        daysOfWeek: form.pattern === "specific_days" ? form.daysOfWeek : null,
        intervalDays: form.pattern === "every_n_days" ? form.intervalDays : null,
        startDate:
          form.pattern === "every_n_days" || form.pattern === "monthly"
            ? form.startDate || today
            : null,
        notes: form.notes.trim() || null,
        removalOffsetHours: form.type === "patch" ? form.removalOffsetHours : null,
        unitsPerDose: Number(form.unitsPerDose) || 1,
        refillReminderDays: form.remindRefill ? Number(form.refillReminderDays) || 7 : null,
      };
      // Only sent when the field was actually edited. Sending the prefilled
      // remaining would restart the supply period at a lower number every time
      // somebody opened the form to change something else.
      if (form.supplyDirty) {
        payload.supplyCount = form.supplyCount === "" ? null : Number(form.supplyCount);
      }
      if (form.id) {
        const res = await axios.put(
          `${import.meta.env.VITE_API_URL}/api/medications/${form.id}`,
          payload,
          { headers: hdrs },
        );
        setMedications((prev) => prev.map((m) => (m.id === form.id ? res.data.medication : m)));
      } else {
        const res = await axios.post(
          `${import.meta.env.VITE_API_URL}/api/medications`,
          payload,
          { headers: hdrs },
        );
        setMedications((prev) => [...prev, res.data.medication]);
      }
      setShowModal(false);
    } catch (err) {
      console.error("Error saving medication:", err);
      setFormError(err?.response?.data?.error || "Couldn't save that. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const openRefill = (med) => {
    // prefilled with what was last counted, not what is left: a refill is a
    // fresh count of a full pack
    setRefillCount(String(med.supplyCount ?? ""));
    setRefillError("");
    setRefillFor(med);
  };

  const handleRefill = async () => {
    if (!refillFor || refillBusy) return;
    setRefillBusy(true);
    setRefillError("");
    try {
      const res = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/medications/${refillFor.id}/refill`,
        { supplyCount: Number(refillCount) },
        { headers: hdrs },
      );
      setMedications((prev) => prev.map((m) => (m.id === refillFor.id ? res.data.medication : m)));
      setRefillFor(null);
    } catch (err) {
      setRefillError(err?.response?.data?.error || "Couldn't save that. Please try again.");
    } finally {
      setRefillBusy(false);
    }
  };

  const handleSetActive = async (med, nextActive) => {
    setDetailError("");
    try {
      const res = await axios.put(
        `${import.meta.env.VITE_API_URL}/api/medications/${med.id}`,
        { active: nextActive },
        { headers: hdrs },
      );
      setMedications((prev) => prev.map((m) => (m.id === med.id ? res.data.medication : m)));
    } catch (err) {
      console.error("Error updating medication:", err);
      setDetailError(nextActive ? "Couldn't resume it. Please try again." : "Couldn't pause it. Please try again.");
    }
  };

  const handleDelete = async (id) => {
    setDeleting(true);
    setDetailError("");
    try {
      await axios.delete(`${import.meta.env.VITE_API_URL}/api/medications/${id}`, { headers: hdrs });
      setMedications((prev) => prev.filter((m) => m.id !== id));
      setWeekLogs((prev) => prev.filter((l) => l.medicationId !== id));
      setDeleteConfirm(null);
      setDetailId(null);
    } catch (err) {
      console.error("Error deleting medication:", err);
      setDeleteConfirm(null);
      setDetailError("Couldn't delete it. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  // ── Dose actions ────────────────────────────────────────────────────────────

  // Log responses carry the medication, decorated with its recomputed supply
  // and rating counts, so the list updates without a refetch. Older server
  // builds don't send it, hence the guard.
  const applyMedFromLog = (res) => {
    const med = res?.data?.medication;
    if (med) setMedications((prev) => prev.map((m) => (m.id === med.id ? med : m)));
  };

  const handleTake = async (dose) => {
    const { doseKey } = dose;
    if (busyKey === doseKey) return;
    setBusyKey(doseKey);
    setActionError(null);
    try {
      // the same call Today makes (lib/todayDoses)
      const res = await logTakenDose({ token, dose, today });
      setWeekLogs((prev) => [...prev, res.data.log]);
      applyMedFromLog(res);
    } catch (err) {
      console.error("Error logging take:", err);
      setActionError(doseKey);
    } finally {
      setBusyKey(null);
    }
  };

  // skip logs immediately, no reason required — the skipped row offers one after
  const handleSkip = async (dose) => {
    const { med, slot, doseKey } = dose;
    if (busyKey === doseKey) return;
    setBusyKey(doseKey);
    setActionError(null);
    try {
      const res = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/medications/logs`,
        { medicationId: med.id, date: today, scheduledTime: slot, status: "skipped" },
        { headers: hdrs },
      );
      track("medication_logged", { status: "skipped" });
      setWeekLogs((prev) => [...prev, res.data.log]);
      applyMedFromLog(res);
    } catch (err) {
      console.error("Error logging skip:", err);
      setActionError(doseKey);
    } finally {
      setBusyKey(null);
    }
  };

  const openSkipped = (dose) => {
    setReasonPick(dose.log.skipReason || null);
    setReasonError("");
    setSkippedFor({ log: dose.log, doseKey: dose.doseKey, name: nameOf(dose.med), time: timeLabel(dose.slot) });
  };

  // the reason is optional and can be added, changed or cleared afterwards
  const handleReasonSave = async () => {
    if (!skippedFor || reasonBusy) return;
    const { log } = skippedFor;
    setReasonBusy(true);
    setReasonError("");
    try {
      const res = await axios.put(
        `${import.meta.env.VITE_API_URL}/api/medications/logs/${log.id}`,
        { skipReason: reasonPick },
        { headers: hdrs },
      );
      setWeekLogs((prev) => prev.map((l) => (l.id === log.id ? res.data.log : l)));
      applyMedFromLog(res);
      setSkippedFor(null);
    } catch (err) {
      console.error("Error saving skip reason:", err);
      setReasonError(err?.response?.data?.error || "Couldn't save that. Please try again.");
    } finally {
      setReasonBusy(false);
    }
  };

  const handlePrnLog = async (med) => {
    const doseKey = `prn-${med.id}`;
    if (busyKey === doseKey) return;
    setBusyKey(doseKey);
    setActionError(null);
    try {
      const res = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/medications/logs`,
        { medicationId: med.id, date: today, scheduledTime: null, takenAt: new Date().toISOString(), status: "taken" },
        { headers: hdrs },
      );
      track("medication_logged", { status: "taken" });
      setWeekLogs((prev) => [...prev, res.data.log]);
      applyMedFromLog(res);
    } catch (err) {
      console.error("Error logging dose:", err);
      setActionError(doseKey);
    } finally {
      setBusyKey(null);
    }
  };

  // Optimistic: the choice responds at once and reverts if the save fails.
  // Choosing the selected one again clears the rating back to null.
  const handleHelped = async (log, value) => {
    const next = log.helped === value ? null : value;
    const previous = log.helped ?? null;
    setActionError(null);
    setWeekLogs((prev) => prev.map((l) => (l.id === log.id ? { ...l, helped: next } : l)));
    try {
      const res = await axios.put(
        `${import.meta.env.VITE_API_URL}/api/medications/logs/${log.id}`,
        { helped: next },
        { headers: hdrs },
      );
      setWeekLogs((prev) => prev.map((l) => (l.id === log.id ? res.data.log : l)));
      applyMedFromLog(res);
    } catch (err) {
      console.error("Error saving rating:", err);
      setWeekLogs((prev) => prev.map((l) => (l.id === log.id ? { ...l, helped: previous } : l)));
      setActionError(`helped-${log.id}`);
    }
  };

  const handleUndoLog = async () => {
    if (!undoFor) return;
    const { log, key } = undoFor;
    setUndoFor(null);
    await undoLog(log, key);
  };

  const undoLog = async (log, key) => {
    setActionError(null);
    try {
      const res = await axios.delete(`${import.meta.env.VITE_API_URL}/api/medications/logs/${log.id}`, {
        headers: hdrs,
      });
      setWeekLogs((prev) => prev.filter((l) => l.id !== log.id));
      applyMedFromLog(res);
    } catch (err) {
      console.error("Error undoing log:", err);
      setActionError(key);
    }
  };

  // ── Derived ─────────────────────────────────────────────────────────────────

  const todayLogs = weekLogs.filter((l) => l.date === today);
  const activeMeds = medications.filter((m) => m.active);
  const pausedMeds = medications.filter((m) => !m.active);
  const prnMeds = activeMeds.filter((m) => resolvePattern(m).kind === "as_needed");

  // built by the shared module Today uses too, in time order (anytime last)
  const doses = buildTodayDoses(medications, weekLogs, today).map((d) => ({ ...d, state: doseState(d, nowMinutes) }));
  const todayExpected = doses.length;
  const todayLogged = doses.filter((d) => d.log).length;
  const allLogged = todayExpected > 0 && todayLogged === todayExpected;
  // the first dose whose time has come and that nothing answers yet
  // the first unanswered dose whose time has come, up to four hours ago; after
  // that it rests in the list as "Not logged" (utils/doseDisplay), still answerable
  const dueDose = doses.find((d) => d.state === "due") || null;

  // tips point at one dose row (the first still to log) and the first "Did it help?"
  const tipDoseKey = (doses.find((d) => !d.log) || doses[0])?.doseKey;
  const tipHelpedLogId = prnMeds
    .map((m) => todayLogs.find((l) => l.medicationId === m.id))
    .find(Boolean)?.id;

  const rowError = (key) =>
    actionError === key ? (
      <p role="alert" style={text("caption", "caution", { fontWeight: 600, padding: `0 ${space[7]}px ${space[3]}px` })}>
        {ROW_ERROR}
      </p>
    ) : null;

  // ── Dose row ────────────────────────────────────────────────────────────────

  const renderDoseRow = (dose, i) => {
    const { med, slot, doseKey, log, state } = dose;
    const name = nameOf(med);
    const time = timeLabel(slot);
    const leading = (
      <span style={text("caption", "ink2", { fontWeight: 600, whiteSpace: "nowrap", width: "5.4em", flexShrink: 0 })}>{time}</span>
    );
    const label = <span style={{ fontWeight: 600 }}>{name}</span>;
    const amount = doseAmount(med);
    let row;
    if (state === "taken") {
      row = (
        <ListRow
          first={i === 0} leading={leading} label={label} sublabel={amount}
          trailing={<span style={text("secondary", "successInk", { fontWeight: 600, display: "inline-flex", alignItems: "center", gap: space[2] })}><Tick />Taken</span>}
          accessibilityLabel={`${name}, ${time}, taken at ${formatTakenAt(log.takenAt)}`}
          onPress={() => setUndoFor({ log, key: doseKey, title: "Undo this dose?", message: `${name}, taken at ${formatTakenAt(log.takenAt)}.` })}
        />
      );
    } else if (state === "skipped") {
      row = (
        <ListRow
          first={i === 0} leading={leading} label={label}
          sublabel={log.skipReason ? `${amount} · ${log.skipReason}` : amount}
          trailing={<span style={text("secondary", "ink2")}>Skipped</span>}
          accessibilityLabel={log.skipReason
            ? `${name}, ${time}, skipped, ${log.skipReason.toLowerCase()}. Change`
            : `${name}, ${time}, skipped. Add a reason`}
          onPress={() => openSkipped(dose)}
        />
      );
    } else if (state === "due") {
      row = (
        <ListRow
          first={i === 0} leading={leading} label={label} sublabel={amount}
          trailing={
            <span style={{ display: "inline-flex", alignItems: "center", gap: space[1] }}>
              <PillButton
                label={busyKey === doseKey ? "Saving…" : "Taken"}
                accessibilityLabel={`Taken: ${name}, ${time}`}
                onPress={busyKey === doseKey ? undefined : () => handleTake(dose)}
              />
              <Button kind="text" label="Skip" accessibilityLabel={`Skip ${name}, ${time}`} onPress={busyKey === doseKey ? undefined : () => handleSkip(dose)} />
            </span>
          }
        />
      );
    } else {
      // later, or not logged: neutral words; the row answers it early or late
      const word = state === "later" ? "Later" : "Not logged";
      row = (
        <ListRow
          first={i === 0} leading={leading} label={label} sublabel={amount}
          trailing={<span style={text("secondary", "ink2")}>{word}</span>}
          accessibilityLabel={`${name}, ${time}, ${word.toLowerCase()}`}
          onPress={() => setAnswerFor(dose)}
        />
      );
    }
    return (
      <div key={doseKey} data-tip={doseKey === tipDoseKey ? "meds.dose" : undefined}>
        {row}
        {rowError(doseKey)}
      </div>
    );
  };

  const cabinetRow = (med, i) => {
    const isPrn = resolvePattern(med).kind === "as_needed";
    const supply = supplyLine(med.supply, isPrn);
    return (
      <ListRow
        key={med.id}
        first={i === 0}
        label={<span style={{ fontWeight: 600 }}>{nameOf(med)}</span>}
        sublabel={supply ? `${describeSchedule(med)} · ${supply}` : describeSchedule(med)}
        sublabelTone={med.supply?.low ? "caution" : "default"}
        chevron
        onPress={() => { setDetailError(""); setDetailId(med.id); }}
      />
    );
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <Screen wash>
      <LargeTitle
        title="Medications"
        trailing={<span data-tip="meds.add"><AddButton onPress={openAdd} /></span>}
      />

      {loadError ? (
        <Card>
          <p style={text("secondary", "ink3", { marginBottom: space[5] })}>{LOAD_ERROR}</p>
          <Button kind="soft" label="Try again" onPress={() => setLoadNonce((n) => n + 1)} />
        </Card>
      ) : loading ? (
        <Card>
          <p role="status" style={text("secondary", "ink2")}>Loading...</p>
        </Card>
      ) : medications.length === 0 ? (
        <Card>
          <h2 style={text("cardTitle")}>No medications yet</h2>
          <p style={text("secondary", "ink3", { margin: `${space[2]}px 0 ${space[7]}px` })}>
            Add your first medication to start tracking.
          </p>
          <Button kind="primary" label="Add a medication" onPress={openAdd} />
        </Card>
      ) : (
        <>
          {dueDose ? (
            <Card>
              <p style={text("overline", "accent")}>{dueOverline(dueDose, nowMinutes)}</p>
              <h2 style={text("heading", "ink", { marginTop: space[1] })}>{nameOf(dueDose.med)}</h2>
              <p style={text("secondary", "ink2", { marginTop: space[1] })}>{scheduledLine(dueDose)}</p>
              <div style={{ display: "flex", gap: space[3], marginTop: space[7] }}>
                <div style={{ flex: 2, display: "flex" }}>
                  <Button kind="primary" fill label="Taken" busy={busyKey === dueDose.doseKey} busyLabel="Saving…"
                    onPress={() => handleTake(dueDose)} />
                </div>
                <div style={{ flex: 1, display: "flex" }}>
                  <Button kind="soft" fill label="Skip" onPress={busyKey === dueDose.doseKey ? undefined : () => handleSkip(dueDose)} />
                </div>
              </div>
              {actionError === dueDose.doseKey ? (
                <p role="alert" style={text("caption", "caution", { fontWeight: 600, marginTop: space[3] })}>{ROW_ERROR}</p>
              ) : null}
              <p style={text("footnote", "ink2", { marginTop: space[5] })}>Taken or skipped are both honest answers.</p>
            </Card>
          ) : null}

          <SectionHeading title="Today" />
          <div data-tip="meds.today" style={{ display: "flex", flexDirection: "column", gap: space[3] }}>
            {activeMeds.length === 0 ? (
              <Card><p style={text("secondary", "ink3")}>No medications here yet. Add one whenever you like.</p></Card>
            ) : doses.length === 0 ? (
              <Card><p style={text("secondary", "ink3")}>Nothing scheduled today — your as-needed medications are below.</p></Card>
            ) : (
              <>
                <div style={{ display: "flex", flexDirection: "column", gap: space[2] }}>
                  <p style={text("caption", "onBg2")}>
                    {todayLogged} of {todayExpected} {todayExpected === 1 ? "dose" : "doses"} logged
                  </p>
                  <ProgressBar value={todayLogged} max={todayExpected}
                    label={`${todayLogged} of ${todayExpected} ${todayExpected === 1 ? "dose" : "doses"} logged`} />
                </div>
                <ListGroup>{doses.map(renderDoseRow)}</ListGroup>
                {allLogged ? <p style={text("footnote", "onBg2", { paddingInline: space[7] })}>All logged for today</p> : null}
              </>
            )}
          </div>

          {prnMeds.length > 0 ? (
            <>
              <SectionHeading title="As needed" />
              {prnMeds.map((med) => {
                const prnKey = `prn-${med.id}`;
                const logs = todayLogs.filter((l) => l.medicationId === med.id);
                return (
                  <ListGroup key={med.id}>
                    <ListRow
                      first
                      label={<span style={{ fontWeight: 600 }}>{nameOf(med)}</span>}
                      sublabel={logs.length === 0 ? "No doses logged today" : undefined}
                      trailing={
                        <PillButton
                          kind="soft"
                          label={busyKey === prnKey ? "Saving…" : "Log a dose"}
                          accessibilityLabel={`Log a dose of ${med.name}`}
                          onPress={busyKey === prnKey ? undefined : () => handlePrnLog(med)}
                        />
                      }
                    />
                    {rowError(prnKey)}
                    {logs.map((l) => {
                      const at = formatTakenAt(l.takenAt);
                      return (
                        <div key={l.id}>
                          <ListRow
                            label={`Taken at ${at}`}
                            accessibilityLabel={`${med.name}, taken at ${at}`}
                            onPress={() => setUndoFor({ log: l, key: `log-${l.id}`, title: "Undo this dose?", message: `${med.name}, taken at ${at}.` })}
                          />
                          {rowError(`log-${l.id}`)}
                          {/* their own note on how it went: optional, and choosing it again clears it */}
                          <div
                            data-tip={l.id === tipHelpedLogId ? "meds.helped" : undefined}
                            style={{ margin: `0 ${space[5]}px ${space[5]}px`, padding: space[5], borderRadius: radius.tile, background: c("bg"), display: "flex", flexDirection: "column", gap: space[3] }}
                          >
                            <p style={text("caption", "ink2", { fontWeight: 600 })}>Did it help?</p>
                            <SegmentedControl
                              label={`Did it help? ${med.name}, taken at ${at}`}
                              options={HELPED_CHOICES.map((h) => ({ value: h.value, label: h.label }))}
                              value={l.helped ?? null}
                              onChange={(v) => handleHelped(l, v)}
                            />
                            {actionError === `helped-${l.id}` ? (
                              <p role="alert" style={text("caption", "caution", { fontWeight: 600 })}>{ROW_ERROR}</p>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </ListGroup>
                );
              })}
            </>
          ) : null}

          <SectionHeading title="Your medications" />
          <div data-tip="meds.cabinet" style={{ display: "flex", flexDirection: "column", gap: space.gap }}>
            {activeMeds.length > 0 ? <ListGroup>{activeMeds.map(cabinetRow)}</ListGroup> : null}
            {pausedMeds.length > 0 ? <ListGroup label="Paused">{pausedMeds.map(cabinetRow)}</ListGroup> : null}
          </div>
        </>
      )}

      {detailMed ? (
        <MedDetailSheet
          med={detailMed}
          weekDates={weekDates}
          weekLogs={weekLogs}
          today={today}
          nextLabel={nextDoseLabel(detailMed, today)}
          error={detailError}
          onClose={() => setDetailId(null)}
          onEdit={openEdit}
          onRefill={openRefill}
          onHistory={setHistoryFor}
          onSetActive={handleSetActive}
          onDelete={(id) => { setDetailError(""); setDeleteConfirm(id); }}
        />
      ) : null}

      {answerFor ? (
        <Sheet visible title={nameOf(answerFor.med)} cancelLabel="Close" onCancel={() => setAnswerFor(null)}>
          <Card>
            <p style={text("secondary", "ink2")}>{scheduledLine(answerFor)}</p>
            <div style={{ display: "flex", gap: space[3], marginTop: space[7] }}>
              <div style={{ flex: 2, display: "flex" }}>
                <Button kind="primary" fill label="Taken" onPress={() => { const d = answerFor; setAnswerFor(null); handleTake(d); }} />
              </div>
              <div style={{ flex: 1, display: "flex" }}>
                <Button kind="soft" fill label="Skip" onPress={() => { const d = answerFor; setAnswerFor(null); handleSkip(d); }} />
              </div>
            </div>
          </Card>
        </Sheet>
      ) : null}

      {skippedFor ? (
        <Sheet
          visible
          title="Skipped dose"
          onCancel={() => setSkippedFor(null)}
          onSave={handleReasonSave}
          busy={reasonBusy}
          error={reasonError}
        >
          <p style={text("secondary", "ink2")}>{`${skippedFor.name} · ${skippedFor.time}`}</p>
          <ListGroup label="Reason (optional)">
            {/* choosing the chosen reason again clears it */}
            <OptionList
              label="Reason (optional)"
              options={SKIP_REASONS.map((r) => ({ value: r, label: r }))}
              value={reasonPick}
              onPreview={setReasonPick}
              onChange={(r) => setReasonPick((cur) => (cur === r ? null : r))}
            />
          </ListGroup>
          <Button
            kind="text"
            label="Undo skip"
            onPress={() => {
              const { log, doseKey, name } = skippedFor;
              setSkippedFor(null);
              // the same confirm a taken row's undo uses
              setUndoFor({ log, key: doseKey, title: "Undo this dose?", message: `${name}, skipped${log.skipReason ? ` · ${log.skipReason}` : ""}.` });
            }}
          />
        </Sheet>
      ) : null}

      {showModal ? (
        <MedFormSheet
          form={form}
          setForm={setForm}
          onSave={handleSave}
          onClose={() => setShowModal(false)}
          saving={saving}
          error={formError}
        />
      ) : null}

      {refillFor ? (
        <Sheet
          visible
          title="Refill"
          onCancel={() => setRefillFor(null)}
          onSave={handleRefill}
          busy={refillBusy}
          canSave={refillCount !== ""}
          error={refillError}
        >
          <ListGroup label={refillFor.name}>
            <div style={{ padding: `${space[5]}px ${space[7]}px` }}>
              <label htmlFor="refill-count" style={text("caption", "ink2", { display: "block", marginBottom: space[2] })}>How many now?</label>
              <input
                id="refill-count"
                type="number"
                min={0}
                max={9999}
                value={refillCount}
                onChange={(e) => setRefillCount(e.target.value)}
                style={{
                  width: "100%", boxSizing: "border-box", minHeight: size.touch, padding: `0 ${space[5]}px`,
                  borderRadius: radius.button, border: `1px solid ${c("control")}`, background: c("bg"), color: c("ink"), fontSize: 16,
                }}
              />
            </div>
          </ListGroup>
        </Sheet>
      ) : null}

      {historyFor ? (
        <MedHistoryModal open med={historyFor} token={token} onClose={() => setHistoryFor(null)} />
      ) : null}

      <ConfirmDialog
        visible={!!undoFor}
        title={undoFor?.title}
        message={undoFor?.message}
        confirmLabel="Undo"
        cancelLabel="Keep"
        onCancel={() => setUndoFor(null)}
        onConfirm={handleUndoLog}
      />

      <ConfirmDialog
        visible={!!deleteConfirm}
        title="Delete this medication?"
        message="All associated logs will also be deleted. This cannot be undone."
        confirmLabel={deleting ? "Deleting…" : "Delete"}
        destructive
        onCancel={() => setDeleteConfirm(null)}
        onConfirm={deleting ? undefined : () => handleDelete(deleteConfirm)}
      />

      {tips.show && <TipsOverlay screen="medications" tipsSeen={tips.tipsSeen} onDone={tips.done} />}
    </Screen>
  );
}

export default MedicationsPage;
