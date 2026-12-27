import { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator, RefreshControl, Platform } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Screen, LargeTitle, Card, ListGroup, ListRow, SectionHeading, Button, PillButton,
  SegmentedControl, OptionList, ProgressBar, Sheet, ConfirmDialog,
} from "../../components/ui";
import MedHistorySheet from "../../components/MedHistorySheet";
import MedEditSheet from "../../components/MedEditSheet";
import api from "../../lib/api";
import { track } from "../../lib/analytics";
import TipAnchor from "../../components/TipAnchor";
import TipsOverlay from "../../components/TipsOverlay";
import { useScreenTips } from "../../lib/tipsStore";
import { useTipScroll } from "../../lib/tipAnchors";
import { buildTodayDoses, logDoseTaken } from "../../lib/todayDoses";
import { useTheme, textStyle } from "../../theme/useTheme";
import {
  SKIP_REASONS,
  formatTime,
  resolvePattern,
  expectedDosesOn,
  describeSchedule,
  nextDueDate,
  supplyLine,
  helpedLine,
  HELPED_CHOICES,
} from "../../theme/medications";
import { doseAmount, doseState, dueOverline } from "../../theme/doseDisplay";

// ── Constants ─────────────────────────────────────────────────────────────────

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
  // supply, as strings because they come from text inputs. `supplyDirty` is
  // what lets an edit leave the count alone: the field is prefilled with the
  // computed *remaining*, so sending it untouched would silently restart the
  // supply period with a smaller number.
  supplyCount: "",
  unitsPerDose: "1",
  refillReminderDays: "7",
  remindRefill: true,
  supplyDirty: false,
};

const LOAD_ERROR = "We couldn't load your medications. Check your connection and try again.";
const SAVE_ERROR = "Couldn't save, try again";

// due / later / "Not logged" windows and the dose words: theme/doseDisplay
// (paired with the web, so both screens say exactly the same thing)

const medName = (med) => (med.dosage ? `${med.name} ${med.dosage}` : med.name);

// ── Date/time helpers ─────────────────────────────────────────────────────────

function ymdToDate(ymd) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatTakenAt(isoString) {
  const d = new Date(isoString);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${m} ${ampm}`;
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

// ── Today: one dose row ───────────────────────────────────────────────────────
// Neutral all day: an unanswered dose is never red, never "missed", no
// countdowns. "Not logged" is grey text and nothing else.

function TodayDoseRow({ dose, state, first, timeWidth, onTimeLayout, busy, failed, onTake, onSkip, onAnswer, onUndo, onReason }) {
  const { c, size, space } = useTheme();
  const { med, slot, log } = dose;
  const name = medName(med);
  const time = slot ? formatTime(slot) : "Any time";
  const spokenTime = slot ? formatTime(slot) : "any time";

  let status = null;
  let label;
  let onPress = null;
  if (state === "taken") {
    const at = formatTakenAt(log.takenAt);
    label = `${name}, ${spokenTime}, taken at ${at}`;
    onPress = onUndo;
    status = (
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
        <Ionicons name="checkmark-circle" size={18} color={c.success} />
        <Text style={[textStyle("secondary"), { color: c.successInk, fontWeight: "600" }]}>Taken</Text>
      </View>
    );
  } else if (state === "skipped") {
    // a reason is never required; the row is where one can be added or changed
    label = log.skipReason
      ? `${name}, ${spokenTime}, skipped, ${log.skipReason.toLowerCase()}. Change`
      : `${name}, ${spokenTime}, skipped. Add a reason`;
    onPress = onReason;
    status = <Text style={[textStyle("secondary"), { color: c.ink2 }]}>Skipped</Text>;
  } else if (state === "later") {
    label = `${name}, ${spokenTime}, later`;
    onPress = onAnswer;
    status = <Text style={[textStyle("secondary"), { color: c.ink2 }]}>Later</Text>;
  } else if (state === "missed") {
    label = `${name}, ${spokenTime}, not logged`;
    onPress = onAnswer;
    status = <Text style={[textStyle("secondary"), { color: c.ink2 }]}>Not logged</Text>;
  }

  const sub = state === "skipped" && log.skipReason ? log.skipReason : doseAmount(med);
  const body = (
    <>
      <Text
        numberOfLines={1}
        onLayout={(e) => onTimeLayout(e.nativeEvent.layout.width)}
        style={[textStyle("caption"), { color: c.ink2, fontWeight: "600", minWidth: timeWidth, flexShrink: 0 }]}
      >
        {time}
      </Text>
      <View style={{ flex: 1 }}>
        <Text style={[textStyle("bodyStrong"), { color: c.ink }]}>{name}</Text>
        <Text style={[textStyle("caption"), { color: c.ink2 }]}>{sub}</Text>
      </View>
      {state === "due" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
          <PillButton
            label={busy ? "Saving…" : "Taken"}
            accessibilityLabel={`Taken: ${name}, ${spokenTime}`}
            onPress={busy ? undefined : onTake}
          />
          <Button kind="text" label="Skip" accessibilityLabel={`Skip ${name}, ${spokenTime}`} onPress={onSkip} disabled={busy} />
        </View>
      ) : status}
    </>
  );
  const rowStyle = {
    flexDirection: "row",
    alignItems: "center",
    gap: space[5],
    minHeight: size.rowTwoLine,
    paddingVertical: space[3],
    paddingHorizontal: space[7],
  };

  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: c.line }}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={onPress}
          style={({ pressed }) => [rowStyle, pressed && { backgroundColor: c.bg }]}
        >
          {body}
        </Pressable>
      ) : (
        <View style={rowStyle}>{body}</View>
      )}
      {failed ? (
        <Text
          accessibilityRole="alert"
          style={[textStyle("caption"), { color: c.caution, fontWeight: "600", paddingHorizontal: space[7], paddingBottom: space[3] }]}
        >
          {SAVE_ERROR}
        </Text>
      ) : null}
    </View>
  );
}

// ── Medication detail: the last seven days ────────────────────────────────────

/** taken | skipped | not_logged | none, for one medication on one day. */
function dayStatus(med, day, weekLogs) {
  const dayLogs = weekLogs.filter((l) => l.medicationId === med.id && l.date === day);
  const taken = dayLogs.filter((l) => l.status === "taken").length;
  const skipped = dayLogs.filter((l) => l.status === "skipped").length;
  if (resolvePattern(med).kind === "as_needed") return taken > 0 ? "taken" : "none";
  const expected = expectedDosesOn(med, day).length;
  if (expected === 0) return "none";
  if (taken >= expected) return "taken";
  if (skipped > 0 && taken + skipped >= expected) return "skipped";
  return "not_logged";
}

function WeekDots({ med, weekDates, weekLogs }) {
  const { c, space } = useTheme();
  const days = weekDates.map((day) => ({ day, status: dayStatus(med, day, weekLogs) }));
  const count = (s) => days.filter((d) => d.status === s).length;
  const label = `Last 7 days: taken ${count("taken")}, skipped ${count("skipped")}, not logged ${count("not_logged")}`;
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: "row", justifyContent: "space-between", gap: space[2] }}>
      {days.map(({ day, status }) => (
        <View key={day} style={{ alignItems: "center", gap: space[1], flex: 1 }}>
          <View
            style={{
              width: 20,
              height: 20,
              borderRadius: 10,
              backgroundColor: status === "taken" ? c.success : status === "not_logged" ? c.track : "transparent",
              borderWidth: status === "skipped" ? 2 : 0,
              borderColor: c.control,
            }}
          />
          <Text style={[textStyle("footnote"), { color: c.ink2 }]}>
            {ymdToDate(day).toLocaleDateString("en-US", { weekday: "narrow" })}
          </Text>
        </View>
      ))}
    </View>
  );
}

// ── MedicationsScreen ─────────────────────────────────────────────────────────

export default function MedicationsScreen() {
  const { c, size, space, radius, scheme } = useTheme();
  const [medications, setMedications] = useState([]);
  const [weekLogs, setWeekLogs] = useState([]); // last 7 days incl. today
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // dose actions
  const [actionLoading, setActionLoading] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [reasonFor, setReasonFor] = useState(null); // a skipped dose: { log, doseKey, name, time }
  const [reasonValue, setReasonValue] = useState(null);
  const [reasonBusy, setReasonBusy] = useState(false);
  const [reasonError, setReasonError] = useState("");
  const [answerFor, setAnswerFor] = useState(null); // a later or not-logged dose answered early
  const [undoFor, setUndoFor] = useState(null); // { log, doseKey, label }
  const [timeWidth, setTimeWidth] = useState(0);

  // add/edit/delete
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [detailId, setDetailId] = useState(null);
  const [detailError, setDetailError] = useState("");
  const [detailBusy, setDetailBusy] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [refillFor, setRefillFor] = useState(null);
  const [historyFor, setHistoryFor] = useState(null);
  // set when a "did it help?" push brought us here
  const [helpedPrompt, setHelpedPrompt] = useState(null);
  const [refillCount, setRefillCount] = useState("");
  const [refillBusy, setRefillBusy] = useState(false);
  const [refillError, setRefillError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const tipScroll = useTipScroll();
  const tips = useScreenTips("medications", {
    blocked: loading || !!error || showModal || deleteConfirm !== null || refillFor !== null ||
      historyFor !== null || helpedPrompt !== null || detailId !== null || reasonFor !== null ||
      answerFor !== null || undoFor !== null,
  });

  const isFirstLoadRef = useRef(true);
  const today = new Date().toLocaleDateString("en-CA");
  const weekDates = lastNDates(7, today);
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  // one sheet at a time: iOS can't present a modal while another is leaving
  const thenOpen = (fn) => setTimeout(fn, Platform.OS === "ios" ? 350 : 0);

  // ── Fetch ─────────────────────────────────────────────────────────────────
  // One range call covers both: today's list reads the today slice, the
  // detail's dots read the whole week.

  const load = async () => {
    const [medsRes, logsRes] = await Promise.all([
      api.get("/api/medications"),
      api.get(`/api/medications/logs?startDate=${weekDates[0]}&endDate=${today}`),
    ]);
    setMedications(medsRes.data.medications || []);
    setWeekLogs(logsRes.data.logs || []);
    setError(null);
  };

  useFocusEffect(
    useCallback(() => {
      let active = true;
      if (isFirstLoadRef.current) setLoading(true);

      (async () => {
        try {
          const [medsRes, logsRes] = await Promise.all([
            api.get("/api/medications"),
            api.get(`/api/medications/logs?startDate=${weekDates[0]}&endDate=${today}`),
          ]);
          if (!active) return;
          setMedications(medsRes.data.medications || []);
          setWeekLogs(logsRes.data.logs || []);
          setError(null);
          isFirstLoadRef.current = false;
        } catch {
          if (!active) return;
          setError(LOAD_ERROR);
        } finally {
          if (active) setLoading(false);
        }
      })();

      return () => { active = false; };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
  );

  async function onRefresh() {
    setRefreshing(true);
    try {
      await load();
    } catch {
      setError(LOAD_ERROR);
    } finally {
      setRefreshing(false);
    }
  }

  // ── Dose actions ──────────────────────────────────────────────────────────

  async function handleTake(dose) {
    const { doseKey } = dose;
    if (actionLoading) return;
    setActionLoading(doseKey);
    setActionError(null);
    try {
      // shared with Today (lib/todayDoses), so both log a dose the same way
      const res = await logDoseTaken(dose, today);
      setWeekLogs((prev) => [...prev, res.data.log]);
      applyMedFromLog(res);
    } catch {
      setActionError(doseKey);
    } finally {
      setActionLoading(null);
    }
  }

  // skip logs immediately, no reason required — the skipped row offers one after
  async function handleSkip(dose) {
    const { med, slot, doseKey } = dose;
    if (actionLoading) return;
    setActionLoading(doseKey);
    setActionError(null);
    try {
      const res = await api.post("/api/medications/logs", {
        medicationId: med.id,
        date: today,
        scheduledTime: slot,
        status: "skipped",
      });
      track("medication_logged", { status: "skipped" });
      setWeekLogs((prev) => [...prev, res.data.log]);
      applyMedFromLog(res);
    } catch {
      setActionError(doseKey);
    } finally {
      setActionLoading(null);
    }
  }

  function openReason(dose) {
    setReasonValue(dose.log?.skipReason ?? null);
    setReasonError("");
    setReasonFor({
      log: dose.log,
      doseKey: dose.doseKey,
      name: medName(dose.med),
      time: dose.slot ? formatTime(dose.slot) : "any time today",
    });
  }

  // the reason is optional and can be added, changed or cleared (null) afterwards
  async function handleReasonSave() {
    if (!reasonFor || reasonBusy) return;
    setReasonBusy(true);
    setReasonError("");
    try {
      const res = await api.put(`/api/medications/logs/${reasonFor.log.id}`, { skipReason: reasonValue });
      setWeekLogs((prev) => prev.map((l) => (l.id === reasonFor.log.id ? res.data.log : l)));
      applyMedFromLog(res);
      setReasonFor(null);
    } catch {
      setReasonError(SAVE_ERROR);
    } finally {
      setReasonBusy(false);
    }
  }

  async function handlePrnLog(med) {
    const doseKey = `prn-${med.id}`;
    if (actionLoading) return;
    setActionLoading(doseKey);
    setActionError(null);
    try {
      const res = await api.post("/api/medications/logs", {
        medicationId: med.id,
        date: today,
        scheduledTime: null,
        takenAt: new Date().toISOString(),
        status: "taken",
      });
      track("medication_logged", { status: "taken" });
      setWeekLogs((prev) => [...prev, res.data.log]);
      applyMedFromLog(res);
    } catch {
      setActionError(doseKey);
    } finally {
      setActionLoading(null);
    }
  }

  // Optimistic: the choice responds at once and reverts if the save fails.
  // Choosing the selected one again clears the rating back to null.
  async function handleHelped(log, value) {
    const next = log.helped === value ? null : value;
    const previous = log.helped ?? null;
    setActionError(null);
    setWeekLogs((prev) => prev.map((l) => (l.id === log.id ? { ...l, helped: next } : l)));
    try {
      const res = await api.put(`/api/medications/logs/${log.id}`, { helped: next });
      setWeekLogs((prev) => prev.map((l) => (l.id === log.id ? res.data.log : l)));
      applyMedFromLog(res);
    } catch (err) {
      console.error("Error saving rating:", err);
      setWeekLogs((prev) => prev.map((l) => (l.id === log.id ? { ...l, helped: previous } : l)));
      setActionError(`helped-${log.id}`);
    }
  }

  // A tap on the follow-up push lands here with ?helpedLogId=. Wait until the
  // logs are loaded, then open the sheet only if that dose still exists, was
  // taken and is unrated. The param is cleared either way, so coming back to
  // the tab does not reopen it.
  const params = useLocalSearchParams();
  const router = useRouter();
  const handledHelpedParam = useRef(null);

  useEffect(() => {
    const raw = params?.helpedLogId;
    const id = Array.isArray(raw) ? raw[0] : raw;
    if (!id || loading) return;
    if (handledHelpedParam.current === id) return;
    handledHelpedParam.current = id;

    const log = weekLogs.find((l) => String(l.id) === String(id));
    const med = log && medications.find((m) => m.id === log.medicationId);
    if (log && med && log.status === "taken" && log.helped == null) {
      setHelpedPrompt({ log, med });
    }
    router.setParams({ helpedLogId: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params?.helpedLogId, loading, weekLogs, medications]);

  // A tap on the refill push lands here with ?medId=. That medication's detail
  // is where its supply line and Refill live, so opening it is the whole job.
  const handledMedParam = useRef(null);

  useEffect(() => {
    const raw = params?.medId;
    const id = Array.isArray(raw) ? raw[0] : raw;
    if (!id || loading) return;
    if (handledMedParam.current === id) return;
    handledMedParam.current = id;

    // only for a medication that is still there
    const med = medications.find((m) => String(m.id) === String(id));
    if (med) openDetail(med);
    router.setParams({ medId: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params?.medId, loading, medications]);

  async function handleUndo() {
    if (!undoFor) return;
    const { log, doseKey } = undoFor;
    setUndoFor(null);
    setActionLoading(doseKey);
    setActionError(null);
    try {
      const res = await api.delete(`/api/medications/logs/${log.id}`);
      applyMedFromLog(res);
      setWeekLogs((prev) => prev.filter((l) => l.id !== log.id));
    } catch {
      setActionError(doseKey);
    } finally {
      setActionLoading(null);
    }
  }

  // ── Medication actions ────────────────────────────────────────────────────

  function openDetail(med) {
    setDetailError("");
    setDetailId(med.id);
  }

  function openAdd() {
    setForm({ ...EMPTY_FORM, startDate: today });
    setSaveError("");
    setShowModal(true);
  }

  function openEdit(med) {
    const p = resolvePattern(med);
    const pattern = ["daily", "specific_days", "every_n_days", "monthly", "as_needed"].includes(p.kind)
      ? p.kind
      : "daily";
    const anchorYmd =
      med.startDate || new Date(med.createdAt).toLocaleDateString("en-CA");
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
    setSaveError("");
    setShowModal(true);
  }

  // saving always writes the canonical shape — the legacy enums are never written again
  async function handleSave() {
    if (!form.name.trim()) return;
    setSaving(true);
    setSaveError("");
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
    // somebody opened the sheet to change something else.
    if (form.supplyDirty) {
      payload.supplyCount = form.supplyCount === "" ? null : Number(form.supplyCount);
    }
    try {
      if (form.id) {
        const res = await api.put(`/api/medications/${form.id}`, payload);
        setMedications((prev) =>
          prev.map((m) => (m.id === form.id ? res.data.medication : m))
        );
      } else {
        const res = await api.post("/api/medications", payload);
        setMedications((prev) => [...prev, res.data.medication]);
      }
      setShowModal(false);
    } catch {
      setSaveError("Couldn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  // Log responses carry the medication, decorated with its recomputed supply
  // and rating counts, so the screen updates without a refetch. Older server
  // builds don't send it, hence the guard.
  function applyMedFromLog(res) {
    const med = res?.data?.medication;
    if (med) setMedications((prev) => prev.map((m) => (m.id === med.id ? med : m)));
  }

  function openRefill(med) {
    // prefilled with what was last counted, not what is left: a refill is a
    // fresh count of a full pack
    setRefillCount(String(med.supplyCount ?? ""));
    setRefillError("");
    setRefillFor(med);
  }

  async function handleRefill() {
    if (!refillFor || refillBusy) return;
    setRefillBusy(true);
    setRefillError("");
    try {
      const res = await api.post(`/api/medications/${refillFor.id}/refill`, {
        supplyCount: Number(refillCount),
      });
      setMedications((prev) => prev.map((m) => (m.id === refillFor.id ? res.data.medication : m)));
      setRefillFor(null);
    } catch (err) {
      setRefillError(err?.response?.data?.error || "Couldn't save that. Please try again.");
    } finally {
      setRefillBusy(false);
    }
  }

  async function handleSetActive(med, nextActive) {
    if (detailBusy) return;
    setDetailBusy(true);
    setDetailError("");
    try {
      const res = await api.put(`/api/medications/${med.id}`, { active: nextActive });
      setMedications((prev) =>
        prev.map((m) => (m.id === med.id ? res.data.medication : m))
      );
    } catch {
      setDetailError("Couldn't save. Please try again.");
    } finally {
      setDetailBusy(false);
    }
  }

  async function handleDelete(id) {
    if (deleting) return;
    setDeleting(true);
    try {
      await api.delete(`/api/medications/${id}`);
      setMedications((prev) => prev.filter((m) => m.id !== id));
      setWeekLogs((prev) => prev.filter((l) => l.medicationId !== id));
      setDeleteConfirm(null);
      setDetailId(null);
    } catch {
      setDeleteConfirm(null);
      setDetailError("Couldn't delete that. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  // ── Derived ───────────────────────────────────────────────────────────────

  const todayLogs = weekLogs.filter((l) => l.date === today);
  const activeMeds = medications.filter((m) => m.active);
  const pausedMeds = medications.filter((m) => !m.active);
  const prnMeds = activeMeds.filter((m) => resolvePattern(m).kind === "as_needed");

  // today's scheduled doses, built the same way Today builds them (lib/todayDoses)
  const doses = buildTodayDoses(medications, weekLogs, today).map((d) => ({ ...d, state: doseState(d, nowMinutes) }));
  // the first unanswered dose whose time has come, up to four hours ago; after
  // that it rests in the list as "Not logged" (theme/doseDisplay), still answerable
  const dueNow = doses.find((d) => d.state === "due");

  // today progress: expected scheduled slots (PRN excluded) vs those logged
  const todayExpected = doses.length;
  const todayLogged = doses.filter((d) => d.log).length;
  const allLogged = todayExpected > 0 && todayLogged === todayExpected;

  // tips point at one dose row (the first still to log) and the first "Did it help?"
  const tipDoseKey = (doses.find((d) => !d.log) || doses[0])?.doseKey;
  const tipHelpedLogId = prnMeds
    .map((m) => todayLogs.find((l) => l.medicationId === m.id))
    .find(Boolean)?.id;

  const detailMed = detailId != null ? medications.find((m) => m.id === detailId) : null;
  const onTimeLayout = (w) => setTimeWidth((cur) => (w > cur ? Math.ceil(w) : cur));

  // ── Pieces ────────────────────────────────────────────────────────────────

  const title = (
    <LargeTitle
      title="Medications"
      trailing={
        <TipAnchor id="meds.add">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add a medication"
            onPress={openAdd}
            style={({ pressed }) => ({
              width: size.iconButton,
              height: size.iconButton,
              borderRadius: radius.round,
              backgroundColor: c.accentSoft,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Ionicons name="add" size={24} color={c.accent} />
          </Pressable>
        </TipAnchor>
      }
    />
  );

  const medRow = (med, i) => {
    const isPrn = resolvePattern(med).kind === "as_needed";
    // computed on the server: the client only holds seven days of logs
    const supply = supplyLine(med.supply, isPrn);
    const sublabel = supply ? `${describeSchedule(med)} · ${supply}` : describeSchedule(med);
    return (
      <ListRow
        key={med.id}
        first={i === 0}
        label={medName(med)}
        sublabel={sublabel}
        accessibilityLabel={`${medName(med)}, ${sublabel}`}
        sublabelTone={med.supply?.low ? "caution" : "default"}
        chevron
        onPress={() => openDetail(med)}
      />
    );
  };

  // ── Render ────────────────────────────────────────────────────────────────

  let content;
  if (loading) {
    content = (
      <Card>
        <View style={{ alignItems: "center", gap: space[3] }}>
          <ActivityIndicator color={c.accent} />
          <Text style={[textStyle("secondary"), { color: c.ink }]}>Loading medications…</Text>
          <Text style={[textStyle("footnote"), { color: c.ink2, textAlign: "center" }]}>
            The server may take a moment to wake up.
          </Text>
        </View>
      </Card>
    );
  } else if (error) {
    content = (
      <Card>
        <Text style={[textStyle("secondary"), { color: c.ink }]}>{error}</Text>
        <View style={{ marginTop: space[5] }}>
          <Button kind="soft" label="Try again" onPress={onRefresh} />
        </View>
      </Card>
    );
  } else {
    content = (
      <>
        {dueNow ? (
          <Card>
            <Text style={[textStyle("overline"), { color: c.accent }]}>
              {dueOverline(dueNow, nowMinutes)}
            </Text>
            <Text accessibilityRole="header" style={[textStyle("heading"), { color: c.ink, marginTop: space[1] }]}>
              {medName(dueNow.med)}
            </Text>
            <Text style={[textStyle("secondary"), { color: c.ink2 }]}>
              {dueNow.slot
                ? `${doseAmount(dueNow.med)}, scheduled for ${formatTime(dueNow.slot)}`
                : `${doseAmount(dueNow.med)}, any time today`}
            </Text>
            <View style={{ flexDirection: "row", gap: space[3], marginTop: space[6] }}>
              <View style={{ flex: 2 }}>
                <Button
                  kind="primary"
                  fill
                  label="Taken"
                  busy={actionLoading === dueNow.doseKey}
                  busyLabel="Saving…"
                  accessibilityLabel={`Taken: ${medName(dueNow.med)}`}
                  onPress={() => handleTake(dueNow)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button kind="soft" fill label="Skip" accessibilityLabel={`Skip ${medName(dueNow.med)}`} onPress={() => handleSkip(dueNow)} disabled={actionLoading === dueNow.doseKey} />
              </View>
            </View>
            {actionError === dueNow.doseKey ? (
              <Text accessibilityRole="alert" style={[textStyle("caption"), { color: c.caution, fontWeight: "600", marginTop: space[3] }]}>
                {SAVE_ERROR}
              </Text>
            ) : null}
            <Text style={[textStyle("footnote"), { color: c.ink2, marginTop: space[5] }]}>
              Taken or skipped are both honest answers.
            </Text>
          </Card>
        ) : null}

        <SectionHeading title="Today" />
        {activeMeds.length === 0 ? (
          <Card>
            <Text style={[textStyle("secondary"), { color: c.ink3 }]}>No medications here yet. Add one whenever you like.</Text>
          </Card>
        ) : doses.length === 0 ? (
          <Card>
            <Text style={[textStyle("secondary"), { color: c.ink3 }]}>
              Nothing scheduled today — your as-needed medications are below.
            </Text>
          </Card>
        ) : (
          <View style={{ gap: space[2] }}>
            <View style={{ gap: space[2] }}>
              <Text style={[textStyle("caption"), { color: c.onBg2 }]}>
                {`${todayLogged} of ${todayExpected} ${todayExpected === 1 ? "dose" : "doses"} logged`}
              </Text>
              <ProgressBar
                value={todayLogged}
                max={todayExpected}
                label={`${todayLogged} of ${todayExpected} ${todayExpected === 1 ? "dose" : "doses"} logged`}
              />
            </View>
            <TipAnchor id="meds.today">
              <ListGroup>
                {doses.map((dose, i) => (
                  <TipAnchor key={dose.doseKey} id={dose.doseKey === tipDoseKey ? "meds.dose" : null}>
                    <TodayDoseRow
                      dose={dose}
                      state={dose.state}
                      first={i === 0}
                      timeWidth={timeWidth}
                      onTimeLayout={onTimeLayout}
                      busy={actionLoading === dose.doseKey}
                      failed={actionError === dose.doseKey}
                      onTake={() => handleTake(dose)}
                      onSkip={() => handleSkip(dose)}
                      onReason={() => openReason(dose)}
                      onAnswer={() => setAnswerFor(dose)}
                      onUndo={() => setUndoFor({ log: dose.log, doseKey: dose.doseKey, name: medName(dose.med) })}
                    />
                  </TipAnchor>
                ))}
              </ListGroup>
            </TipAnchor>
            {allLogged ? (
              <Text style={[textStyle("footnote"), { color: c.onBg2, paddingHorizontal: space[7] }]}>All logged for today</Text>
            ) : null}
          </View>
        )}

        {prnMeds.length > 0 ? (
          <>
            <SectionHeading title="As needed" />
            <ListGroup>
              {prnMeds.map((med, mi) => {
                const prnKey = `prn-${med.id}`;
                const logs = todayLogs.filter((l) => l.medicationId === med.id);
                const last = logs[logs.length - 1];
                return (
                  <View key={med.id} style={{ borderTopWidth: mi === 0 ? 0 : 1, borderTopColor: c.line }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: space[5], minHeight: size.rowTwoLine, paddingVertical: space[3], paddingHorizontal: space[7] }}>
                      <View style={{ flex: 1 }}>
                        <Text style={[textStyle("bodyStrong"), { color: c.ink }]}>{medName(med)}</Text>
                        <Text style={[textStyle("caption"), { color: c.ink2 }]}>
                          {last ? `Last taken at ${formatTakenAt(last.takenAt)}` : "No doses logged today"}
                        </Text>
                      </View>
                      <PillButton
                        kind="soft"
                        label={actionLoading === prnKey ? "Saving…" : "Log a dose"}
                        accessibilityLabel={`Log a dose of ${med.name}`}
                        onPress={actionLoading === prnKey ? undefined : () => handlePrnLog(med)}
                      />
                    </View>
                    {actionError === prnKey ? (
                      <Text accessibilityRole="alert" style={[textStyle("caption"), { color: c.caution, fontWeight: "600", paddingHorizontal: space[7], paddingBottom: space[3] }]}>
                        {SAVE_ERROR}
                      </Text>
                    ) : null}
                    {logs.map((l) => (
                      <View key={l.id} style={{ borderTopWidth: 1, borderTopColor: c.line }}>
                        <ListRow
                          first
                          label={`Taken at ${formatTakenAt(l.takenAt)}`}
                          accessibilityLabel={`${med.name}, taken at ${formatTakenAt(l.takenAt)}. Undo`}
                          onPress={() => setUndoFor({ log: l, doseKey: `log-${l.id}`, name: med.name })}
                        />
                        {actionError === `log-${l.id}` ? (
                          <Text accessibilityRole="alert" style={[textStyle("caption"), { color: c.caution, fontWeight: "600", paddingHorizontal: space[7], paddingBottom: space[3] }]}>
                            {SAVE_ERROR}
                          </Text>
                        ) : null}
                        {/* Their own note on how it went. Optional, and choosing
                            the chosen one again clears it. */}
                        <TipAnchor id={l.id === tipHelpedLogId ? "meds.helped" : null}>
                          <View style={{ marginHorizontal: space[5], marginBottom: space[5], padding: space[5], gap: space[3], borderRadius: radius.tile, backgroundColor: c.bg }}>
                            <Text style={[textStyle("caption"), { color: c.ink2, fontWeight: "600" }]}>Did it help?</Text>
                            <SegmentedControl
                              label={`Did it help? ${med.name}, taken at ${formatTakenAt(l.takenAt)}`}
                              options={HELPED_CHOICES}
                              value={l.helped ?? null}
                              onChange={(v) => handleHelped(l, v)}
                            />
                            {actionError === `helped-${l.id}` ? (
                              <Text accessibilityRole="alert" style={[textStyle("caption"), { color: c.caution, fontWeight: "600" }]}>
                                {SAVE_ERROR}
                              </Text>
                            ) : null}
                          </View>
                        </TipAnchor>
                      </View>
                    ))}
                  </View>
                );
              })}
            </ListGroup>
          </>
        ) : null}

        {medications.length > 0 ? (
          <>
            <SectionHeading title="Your medications" />
            {activeMeds.length > 0 ? (
              <TipAnchor id="meds.cabinet">
                <ListGroup>{activeMeds.map(medRow)}</ListGroup>
              </TipAnchor>
            ) : null}
            {pausedMeds.length > 0 ? <ListGroup label="Paused">{pausedMeds.map(medRow)}</ListGroup> : null}
          </>
        ) : null}
      </>
    );
  }

  return (
    <>
      <Screen
        wash
        scrollRef={tipScroll.scrollRef}
        onScroll={tipScroll.onScroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.onBgLink} colors={[c.onBgLink]} />}
      >
        {title}
        {content}
      </Screen>

      {/* ── Sheets ───────────────────────────────────────────────────────────── */}
      {showModal ? (
        <MedEditSheet
          visible
          form={form}
          setForm={setForm}
          onSave={handleSave}
          onCancel={() => setShowModal(false)}
          saving={saving}
          saveError={saveError}
        />
      ) : null}

      {/* a skipped dose: an optional reason, added, changed or cleared; or undo the skip */}
      <Sheet
        visible={!!reasonFor}
        title="Skipped dose"
        onCancel={() => setReasonFor(null)}
        onSave={handleReasonSave}
        busy={reasonBusy}
        error={reasonError || undefined}
      >
        {reasonFor ? (
          <Text style={[textStyle("secondary"), { color: c.ink2 }]}>{`${reasonFor.name}, ${reasonFor.time}`}</Text>
        ) : null}
        <OptionList
          label="Reason (optional)"
          options={SKIP_REASONS.map((r) => ({ value: r, label: r }))}
          value={reasonValue}
          // choosing the selected reason again clears it
          onChange={(v) => setReasonValue((prev) => (prev === v ? null : v))}
        />
        <Button
          kind="text"
          label="Undo skip"
          onPress={() => {
            const r = reasonFor;
            setReasonFor(null);
            thenOpen(() => setUndoFor({ log: r.log, doseKey: r.doseKey, name: r.name }));
          }}
        />
      </Sheet>

      {/* answering a later or not-logged dose early: the same two answers */}
      <Sheet
        visible={!!answerFor}
        title={answerFor ? medName(answerFor.med) : ""}
        cancelLabel="Close"
        onCancel={() => setAnswerFor(null)}
      >
        {answerFor ? (
          <>
            <Text style={[textStyle("secondary"), { color: c.ink2 }]}>
              {answerFor.slot ? `${doseAmount(answerFor.med)}, scheduled for ${formatTime(answerFor.slot)}` : `${doseAmount(answerFor.med)}, any time today`}
            </Text>
            <View style={{ flexDirection: "row", gap: space[3] }}>
              <View style={{ flex: 2 }}>
                <Button
                  kind="primary"
                  fill
                  label="Taken"
                  onPress={() => { const d = answerFor; setAnswerFor(null); handleTake(d); }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button kind="soft" fill label="Skip" onPress={() => { const d = answerFor; setAnswerFor(null); handleSkip(d); }} />
              </View>
            </View>
          </>
        ) : null}
      </Sheet>

      <ConfirmDialog
        visible={!!undoFor}
        title="Undo this dose?"
        message={
          undoFor?.log?.status === "taken"
            ? `${undoFor.name}, taken at ${formatTakenAt(undoFor.log.takenAt)}.`
            : `${undoFor?.name}, skipped${undoFor?.log?.skipReason ? ` · ${undoFor.log.skipReason}` : ""}.`
        }
        confirmLabel="Undo"
        cancelLabel="Keep"
        onConfirm={handleUndo}
        onCancel={() => setUndoFor(null)}
      />

      {/* medication detail: everything about one medication, and what to do with it */}
      <Sheet
        visible={!!detailMed}
        title={detailMed?.name ?? ""}
        cancelLabel="Close"
        onCancel={() => setDetailId(null)}
        error={detailError || undefined}
      >
        {detailMed ? (() => {
          const med = detailMed;
          const paused = !med.active;
          const isPrn = resolvePattern(med).kind === "as_needed";
          const supply = supplyLine(med.supply, isPrn);
          const rated = helpedLine(med.helped);
          const next = !paused ? nextDoseLabel(med, today) : null;
          return (
            <>
              <Card>
                <View style={{ gap: space[2] }}>
                  {med.dosage ? <Text style={[textStyle("bodyStrong"), { color: c.ink }]}>{med.dosage}</Text> : null}
                  <Text style={[textStyle("secondary"), { color: c.ink3 }]}>{describeSchedule(med)}</Text>
                  {next ? <Text style={[textStyle("caption"), { color: c.ink2 }]}>{next}</Text> : null}
                  {supply ? (
                    <Text style={[textStyle("caption"), med.supply?.low ? { color: c.caution, fontWeight: "600" } : { color: c.ink2 }]}>
                      {supply}
                    </Text>
                  ) : null}
                  {rated ? <Text style={[textStyle("caption"), { color: c.ink2 }]}>{rated}</Text> : null}
                  {med.notes && med.notes.trim() !== "" ? (
                    <Text style={[textStyle("secondary"), { color: c.ink3 }]}>{med.notes}</Text>
                  ) : null}
                </View>
                {!paused ? (
                  <View style={{ marginTop: space[6] }}>
                    <WeekDots med={med} weekDates={weekDates} weekLogs={weekLogs} />
                  </View>
                ) : null}
              </Card>
              <ListGroup>
                <ListRow first label="Edit" chevron onPress={() => { setDetailId(null); thenOpen(() => openEdit(med)); }} />
                {med.supply ? (
                  <ListRow label="Refill" chevron onPress={() => { setDetailId(null); thenOpen(() => openRefill(med)); }} />
                ) : null}
                <ListRow label="History" chevron onPress={() => { setDetailId(null); thenOpen(() => setHistoryFor(med)); }} />
                <ListRow
                  label={paused ? "Resume" : "Pause"}
                  value={detailBusy ? "Saving…" : undefined}
                  chevron
                  disabled={detailBusy}
                  onPress={() => handleSetActive(med, paused)}
                />
              </ListGroup>
              <View style={{ alignItems: "flex-start" }}>
                <Button kind="destructive" label="Delete this medication" onPress={() => setDeleteConfirm(med.id)} />
              </View>
              {/* inside the sheet, so iOS can show it over the sheet */}
              <ConfirmDialog
                visible={deleteConfirm === med.id}
                title="Delete this medication?"
                message="All associated logs will also be deleted. This cannot be undone."
                confirmLabel="Delete"
                destructive
                onCancel={() => setDeleteConfirm(null)}
                onConfirm={() => handleDelete(med.id)}
              />
            </>
          );
        })() : null}
      </Sheet>

      {/* Refill — one number, because that is the whole interaction */}
      <Sheet
        visible={!!refillFor}
        title="Refill"
        onCancel={() => setRefillFor(null)}
        onSave={handleRefill}
        canSave={refillCount !== ""}
        busy={refillBusy}
        error={refillError || undefined}
      >
        <ListGroup label={refillFor?.name}>
          <View style={{ padding: space[7], gap: space[1] }}>
            <Text style={[textStyle("caption"), { color: c.ink2, fontWeight: "600" }]}>How many now?</Text>
            <TextInput
              keyboardAppearance={scheme}
              value={refillCount}
              onChangeText={setRefillCount}
              keyboardType="number-pad"
              accessibilityLabel="How many now?"
              style={{
                minHeight: size.touch, paddingHorizontal: space[5], borderRadius: radius.button,
                borderWidth: 1, borderColor: c.control, backgroundColor: c.bg, color: c.ink, fontSize: 16,
              }}
            />
          </View>
        </ListGroup>
      </Sheet>

      {/* Opened by tapping the "Did it help?" push. One tap answers and closes;
          nothing is required, hence "Not now" rather than a cancel. */}
      <Sheet
        visible={!!helpedPrompt}
        title={helpedPrompt ? `Did ${helpedPrompt.med.name} help?` : ""}
        cancelLabel="Not now"
        onCancel={() => setHelpedPrompt(null)}
      >
        {helpedPrompt ? (
          <Text style={[textStyle("secondary"), { color: c.ink2 }]}>Taken at {formatTakenAt(helpedPrompt.log.takenAt)}</Text>
        ) : null}
        <View style={{ gap: space[3] }}>
          {HELPED_CHOICES.map((choice) => (
            <Button
              key={choice.value}
              kind="soft"
              fill
              label={choice.label}
              onPress={async () => {
                const target = helpedPrompt;
                setHelpedPrompt(null);
                if (target) await handleHelped(target.log, choice.value);
              }}
            />
          ))}
        </View>
      </Sheet>

      {historyFor ? (
        <MedHistorySheet visible med={historyFor} onClose={() => setHistoryFor(null)} />
      ) : null}

      {tips.show && (
        <TipsOverlay screen="medications" tipsSeen={tips.tipsSeen} onDone={tips.done} scroll={tipScroll} />
      )}
    </>
  );
}
