import { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, TextInput, Pressable, ActivityIndicator } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Screen, LargeTitle, Card, ListGroup, ListRow, SectionHeading, Button, ProgressBar, Sheet, ConfirmDialog,
} from "../../components/ui";
import SpoonDayPicker, {
  shiftDate, monthOf, shiftMonth, weekStartOf, parseDateStr,
} from "../../components/SpoonDayPicker";
import { useTheme, textStyle } from "../../theme/useTheme";
import api from "../../lib/api";
import TipAnchor from "../../components/TipAnchor";
import TipsOverlay from "../../components/TipsOverlay";
import { useScreenTips } from "../../lib/tipsStore";
import { useTipScroll } from "../../lib/tipAnchors";
import { track } from "../../lib/analytics";

// ── Words ─────────────────────────────────────────────────────────────────────

const LOAD_ERROR = "We couldn't load your spoons. Check your connection and try again.";
const SAVE_ERROR = "Couldn't save that \u2014 try again in a moment.";

const todayStr = () => new Date().toLocaleDateString("en-CA");
const weekdayName = (dateStr) => parseDateStr(dateStr).toLocaleDateString("en-US", { weekday: "long" });
const shortDate = (dateStr) => parseDateStr(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const spoons = (n) => `${n} ${n === 1 ? "spoon" : "spoons"}`;
const activitiesWord = (n) => `${n} ${n === 1 ? "activity" : "activities"}`;

// the week strip is the default: seven days with real numbers answer "how is
// this week going" better than a month of small bars. Remembered per device.
const CAL_MODE_KEY = "spoon_calendar_mode";

// ── End-of-day reflection ─────────────────────────────────────────────────────

// The card only appears in the evening: asking at 9am how the day went is a
// question nobody can answer yet.
const REFLECTION_OPENS_HOUR = 17;
const REFLECTION_NOTE_MAX = 280;
const REFLECTION_COUNTER_FROM = 240;
const REFLECTION_CHOICES = [
  { value: "lighter", label: "Lighter than planned" },
  { value: "about_right", label: "About right" },
  { value: "heavier", label: "Heavier than planned" },
];

// Above this many spoons, pips stop being countable at a glance: one bar instead.
const PIPS_UP_TO = 24;

// ── Small pieces ──────────────────────────────────────────────────────────────

/** A labelled field as a list row: the label is visible, and is its name. */
function FieldRow({ label, first, hint, children }) {
  const { c, space } = useTheme();
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: c.line, paddingHorizontal: space[7], paddingVertical: space[3], gap: space[1] }}>
      <Text style={[textStyle("caption"), { color: c.ink2, fontWeight: "600" }]}>{label}</Text>
      {children}
      {hint ? <Text style={[textStyle("footnote"), { color: c.ink2 }]}>{hint}</Text> : null}
    </View>
  );
}

function useInputStyle() {
  const { c, radius, size, space } = useTheme();
  return {
    minHeight: size.touch,
    paddingHorizontal: space[5],
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: c.control,
    backgroundColor: c.bg,
    color: c.ink,
    fontSize: 16,
  };
}

/**
 * One spoon per pip, spent in the accent, the rest as track. Over budget just
 * means every pip is filled: the numbers beside it say the rest, no colour does.
 */
function Pips({ spent, budget, label }) {
  const { c } = useTheme();
  if (budget > PIPS_UP_TO) return <ProgressBar value={Math.min(spent, budget)} max={budget} label={label} />;
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {Array.from({ length: budget }, (_, i) => (
        <View key={i} style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: i < spent ? c.accent : c.track }} />
      ))}
    </View>
  );
}

/** One entry of the plan: tick it off at the left, open it anywhere else. */
function EntryRow({ entry, first, busy, onToggle, onOpen }) {
  const { c, size, space } = useTheme();
  const done = !!entry.completed;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", borderTopWidth: first ? 0 : 1, borderTopColor: c.line }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done, disabled: busy }}
        accessibilityLabel={`${entry.name}, ${done ? "done" : "not done"}`}
        onPress={busy ? undefined : onToggle}
        style={{ width: size.touch + space[5], minHeight: size.row, alignItems: "center", justifyContent: "center" }}
      >
        <View
          style={{
            width: 24, height: 24, borderRadius: 12,
            borderWidth: done ? 0 : 2, borderColor: c.control,
            backgroundColor: done ? c.accent : "transparent",
            alignItems: "center", justifyContent: "center",
          }}
        >
          {done ? <Ionicons name="checkmark" size={16} color={c.onAccent} /> : null}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${entry.name}, ${spoons(entry.cost)}. Change`}
        onPress={onOpen}
        style={({ pressed }) => ({
          flex: 1, flexDirection: "row", alignItems: "center", gap: space[5],
          minHeight: size.row, paddingRight: space[7], paddingVertical: space[3],
          backgroundColor: pressed ? c.bg : "transparent",
        })}
      >
        <Text style={[textStyle("bodyStrong"), { color: done ? c.ink2 : c.ink, flex: 1 }]}>{entry.name}</Text>
        <Text style={[textStyle("secondary"), { color: c.ink2 }]}>{spoons(entry.cost)}</Text>
      </Pressable>
    </View>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────

export default function SpoonCenterScreen() {
  const { c, space, scheme } = useTheme();
  const input = useInputStyle();

  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [day, setDay] = useState(null);
  const [entries, setEntries] = useState([]);
  const [activities, setActivities] = useState([]);
  const [baseline, setBaseline] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  // sheets
  const [showAdd, setShowAdd] = useState(false);
  const [showBaseline, setShowBaseline] = useState(false);
  const [showBudget, setShowBudget] = useState(false);
  const [entryFor, setEntryFor] = useState(null); // the entry being changed
  const [removeFor, setRemoveFor] = useState(null); // the entry about to be removed

  // form state
  const [editingCosts, setEditingCosts] = useState(false);
  const [search, setSearch] = useState("");
  const [baselineInput, setBaselineInput] = useState("");
  const [budgetInput, setBudgetInput] = useState("");
  const [customName, setCustomName] = useState("");
  const [customCost, setCustomCost] = useState("");
  const [entryCost, setEntryCost] = useState("");

  // busy and shown failures: every create has a busy state, so a double tap
  // never makes two; every failure is said where it happened
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const [toggling, setToggling] = useState(null); // an entry id
  const [planError, setPlanError] = useState("");
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetError, setSheetError] = useState("");

  // the day picker: the month and week on screen, their per-day summaries
  const [calMonth, setCalMonth] = useState(monthOf(todayStr()));
  // { month, days } and { start, days }: the key travels with the map so a
  // previous month's or week's summaries are never drawn for the one on screen
  const [monthDays, setMonthDays] = useState(null);
  const [calMode, setCalMode] = useState("week");
  const [calWeekStart, setCalWeekStart] = useState(weekStartOf(todayStr()));
  const [weekDays, setWeekDays] = useState(null);
  // this week's summaries, kept whenever the strip shows this week, for "This week"
  const [thisWeek, setThisWeek] = useState(null);

  // the end-of-day reflection
  const [reflectError, setReflectError] = useState("");
  const [showNoteEditor, setShowNoteEditor] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [clearConfirm, setClearConfirm] = useState(false);
  // first-visit tips come after the baseline question, never on top of it
  const tipScroll = useTipScroll();
  // the 17:00 gate is re-read on focus, so coming back in the evening shows the card
  const [nowHour, setNowHour] = useState(new Date().getHours());

  // the previous day's entries, offered as a starting point on an empty day
  const [prevEntries, setPrevEntries] = useState([]);

  // the day fetch's closure predates the month fetch, so it reads the map by ref
  const monthDaysRef = useRef(null);
  const baselinePromptedRef = useRef(false);
  const isFirstLoadRef = useRef(true);
  // once per session: a removed auto-filled entry must not come back on refocus
  const autoFillDoneRef = useRef(false);
  // the day loader's stale-response guard: only the last-requested day lands
  const dayRequestRef = useRef(0);

  // ── Data fetching ──────────────────────────────────────────────────────────

  async function fetchActivities() {
    const res = await api.get("/api/spoons/activities");
    return res.data.activities || [];
  }

  // applies a loaded day to the screen; the caller has checked it is still wanted
  function applyDay(data) {
    setDay(data.day);
    setEntries(data.entries || []);
    const bl = data.baseline;
    setBaseline(bl);
    if (bl === null && !baselinePromptedRef.current) {
      baselinePromptedRef.current = true;
      setBaselineInput("");
      setShowBaseline(true);
    }
  }

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const request = ++dayRequestRef.current;
      const current = () => active && request === dayRequestRef.current;
      if (isFirstLoadRef.current) setLoading(true);

      (async () => {
        try {
          const acts = await fetchActivities();
          const dayRes = await api.get(`/api/spoons/day?date=${selectedDate}`);
          if (!current()) return;
          setActivities(acts);
          applyDay(dayRes.data);
          setLoadError("");
          const dayData = dayRes.data;
          let currentEntries = dayData.entries || [];

          // auto-plan the pinned routine into an empty today
          if (selectedDate === todayStr() && !autoFillDoneRef.current) {
            autoFillDoneRef.current = true;
            const pinned = acts.filter((a) => a.pinned).sort((a, b) => a.name.localeCompare(b.name));
            if (dayData.day && currentEntries.length === 0 && pinned.length > 0) {
              const created = [];
              for (const act of pinned) {
                const res = await api.post(`/api/spoons/day/${dayData.day.id}/entries`, { name: act.name, cost: act.cost });
                created.push(res.data.entry);
              }
              if (created.length > 0) track("spoon_day_planned");
              currentEntries = created;
              if (current()) setEntries(created);
            }
          }

          // the empty state offers to copy the previous day's plan, so peek at
          // it — but only when the month view doesn't already know that day is
          // empty. GET /day creates the row it returns, so skipping the call
          // also keeps browsing the calendar from seeding days nobody planned
          if (currentEntries.length === 0) {
            const prevDate = shiftDate(selectedDate, -1);
            const known = monthDaysRef.current;
            const knownEmpty = known && known.month === monthOf(prevDate) && !(known.days[prevDate]?.planned > 0);
            if (knownEmpty) {
              if (current()) setPrevEntries([]);
            } else {
              const prevRes = await api.get(`/api/spoons/day?date=${prevDate}`);
              if (current()) setPrevEntries(prevRes.data.entries || []);
            }
          } else if (current()) {
            setPrevEntries([]);
          }
        } catch (err) {
          console.error("Spoon Center fetch failed:", err);
          if (current()) setLoadError(LOAD_ERROR);
        } finally {
          if (current()) {
            setLoading(false);
            isFirstLoadRef.current = false;
          }
        }
      })();

      return () => { active = false; };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedDate, reloadKey])
  );

  // one request per month for the grid. The endpoint is read-only, so paging
  // through months never creates day rows the user hasn't opened. Re-runs on
  // focus and when the viewed day changes, so an edited day keeps its bar
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        try {
          const res = await api.get(`/api/spoons/month?month=${calMonth}`);
          if (!active) return;
          const days = {};
          for (const d of res.data.days || []) days[d.date] = d;
          const next = { month: calMonth, days };
          monthDaysRef.current = next;
          setMonthDays(next);
        } catch (err) {
          console.error("Month fetch failed:", err);
          // an empty grid, never an error banner: the grid is a convenience
          if (active) {
            const next = { month: calMonth, days: {} };
            monthDaysRef.current = next;
            setMonthDays(next);
          }
        }
      })();
      return () => { active = false; };
    }, [calMonth, selectedDate])
  );

  // one request per week, for the same reasons as the month
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        try {
          const res = await api.get(`/api/spoons/week?date=${calWeekStart}`);
          if (!active) return;
          const days = {};
          for (const d of res.data.days || []) days[d.date] = d;
          setWeekDays({ start: calWeekStart, days });
          if (calWeekStart === weekStartOf(todayStr())) setThisWeek(days);
        } catch (err) {
          console.error("Week fetch failed:", err);
          // an empty strip, never an error banner: the week is a convenience
          if (active) setWeekDays({ start: calWeekStart, days: {} });
        }
      })();
      return () => { active = false; };
    }, [calWeekStart, selectedDate])
  );

  // the evening gate depends on the clock, so re-read it on focus
  useFocusEffect(useCallback(() => { setNowHour(new Date().getHours()); }, []));

  // which view the picker was left in
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(CAL_MODE_KEY)
      .then((v) => { if (active && v === "month") setCalMode("month"); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  function chooseCalMode(mode) {
    setCalMode(mode);
    AsyncStorage.setItem(CAL_MODE_KEY, mode).catch(() => {});
  }

  // ── Date navigation ────────────────────────────────────────────────────────

  // every path that changes the day goes through here, so the picker follows it
  function selectDate(date) {
    if (date === selectedDate) return;
    setLoading(true);
    setPlanError("");
    setReflectError("");
    setSelectedDate(date);
    setCalMonth(monthOf(date));
    setCalWeekStart(weekStartOf(date));
  }

  function showThisWeek() {
    chooseCalMode("week");
    setCalWeekStart(weekStartOf(todayStr()));
    tipScroll.scrollRef.current?.scrollTo?.({ y: 0, animated: true });
  }

  // ── Reflection ─────────────────────────────────────────────────────────────

  // Optimistic: the choice answers at once. A failure puts the old value back
  // and says so in the card — or, from the note sheet, in the sheet (`quiet`).
  async function saveReflection(body, optimistic, { quiet = false } = {}) {
    if (!day) return false;
    const previous = { reflection: day.reflection ?? null, reflectionNote: day.reflectionNote ?? null };
    setReflectError("");
    setDay((d) => ({ ...d, ...optimistic }));
    try {
      const res = await api.put(`/api/spoons/day/${day.id}/reflection`, body);
      setDay(res.data.day);
      return true;
    } catch (err) {
      console.error("Reflection save failed:", err);
      setDay((d) => ({ ...d, ...previous }));
      if (!quiet) setReflectError(SAVE_ERROR);
      return false;
    }
  }

  // Choosing the chosen answer again clears it — after asking, if a note would
  // go with it. No note key otherwise, so an existing note survives a change.
  function pickReflection(value) {
    if (!day) return;
    if (day.reflection === value) {
      if (day.reflectionNote) setClearConfirm(true);
      else clearReflection();
      return;
    }
    saveReflection({ reflection: value }, { reflection: value });
  }

  async function saveReflectionNote(text) {
    const note = text.trim();
    setSheetBusy(true);
    const ok = await saveReflection(
      { reflection: day.reflection, reflectionNote: note || null },
      { reflectionNote: note || null },
      { quiet: true },
    );
    setSheetBusy(false);
    if (ok) setShowNoteEditor(false);
    else setSheetError(SAVE_ERROR);
  }

  async function clearReflection() {
    setClearConfirm(false);
    await saveReflection({ reflection: null }, { reflection: null, reflectionNote: null });
  }

  // ── Entry actions ──────────────────────────────────────────────────────────

  async function toggleEntry(entry) {
    if (toggling) return;
    setToggling(entry.id);
    setPlanError("");
    try {
      const res = await api.put(`/api/spoons/entries/${entry.id}`, { completed: !entry.completed });
      setEntries((prev) => prev.map((e) => (e.id === entry.id ? res.data.entry : e)));
    } catch (err) {
      console.error("Toggle entry failed:", err);
      setPlanError(SAVE_ERROR);
    } finally {
      setToggling(null);
    }
  }

  function openEntry(entry) {
    setEntryCost(String(entry.cost));
    setSheetError("");
    setEntryFor(entry);
  }

  async function saveEntryCost() {
    const cost = parseInt(entryCost, 10);
    if (!entryFor || !cost || cost < 1 || sheetBusy) return;
    setSheetBusy(true);
    setSheetError("");
    try {
      const res = await api.put(`/api/spoons/entries/${entryFor.id}`, { cost });
      setEntries((prev) => prev.map((e) => (e.id === entryFor.id ? res.data.entry : e)));
      setEntryFor(null);
    } catch (err) {
      console.error("Update entry failed:", err);
      setSheetError(SAVE_ERROR);
    } finally {
      setSheetBusy(false);
    }
  }

  async function removeEntry() {
    const entry = removeFor;
    setRemoveFor(null);
    if (!entry) return;
    setPlanError("");
    try {
      await api.delete(`/api/spoons/entries/${entry.id}`);
      setEntries((prev) => prev.filter((e) => e.id !== entry.id));
    } catch (err) {
      console.error("Remove entry failed:", err);
      setPlanError(SAVE_ERROR);
    }
  }

  // ── Adding ────────────────────────────────────────────────────────────────

  function openAdd() {
    if (!day) return;
    setEditingCosts(false);
    setSearch("");
    setAddError("");
    setShowAdd(true);
  }

  async function addFromLibrary(activity) {
    if (!day || adding) return;
    setAdding(true);
    setAddError("");
    try {
      const res = await api.post(`/api/spoons/day/${day.id}/entries`, { name: activity.name, cost: activity.cost });
      // planning starts when the day's first entry lands
      if (entries.length === 0) track("spoon_day_planned");
      setEntries((prev) => [...prev, res.data.entry]);
      setShowAdd(false);
    } catch (err) {
      console.error("Add from library failed:", err);
      setAddError(SAVE_ERROR);
    } finally {
      setAdding(false);
    }
  }

  const customCostNum = parseInt(customCost, 10);
  const canCreate = !!customName.trim() && !!customCostNum && customCostNum >= 1;

  async function addCustomActivity() {
    if (!canCreate || !day || adding) return;
    setAdding(true);
    setAddError("");
    try {
      const actRes = await api.post("/api/spoons/activities", { name: customName.trim(), cost: customCostNum });
      const act = actRes.data.activity;
      setActivities((prev) => [...prev, act]);
      const entRes = await api.post(`/api/spoons/day/${day.id}/entries`, { name: act.name, cost: act.cost });
      if (entries.length === 0) track("spoon_day_planned");
      setEntries((prev) => [...prev, entRes.data.entry]);
      setCustomName("");
      setCustomCost("");
      setShowAdd(false);
    } catch (err) {
      console.error("Add custom failed:", err);
      setAddError(SAVE_ERROR);
    } finally {
      setAdding(false);
    }
  }

  async function updateActivityCost(id, rawVal) {
    const cost = parseInt(rawVal, 10);
    if (!cost || cost < 1) return;
    try {
      const res = await api.put(`/api/spoons/activities/${id}`, { cost });
      setActivities((prev) => prev.map((a) => (a.id === id ? res.data.activity : a)));
    } catch (err) {
      console.error("Update activity cost failed:", err);
      setAddError(SAVE_ERROR);
    }
  }

  async function archiveActivity(id) {
    try {
      await api.put(`/api/spoons/activities/${id}`, { archived: true });
      setActivities((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      console.error("Archive activity failed:", err);
      setAddError(SAVE_ERROR);
    }
  }

  async function togglePin(act) {
    try {
      const res = await api.put(`/api/spoons/activities/${act.id}`, { pinned: !act.pinned });
      setActivities((prev) => prev.map((a) => (a.id === act.id ? res.data.activity : a)));
    } catch (err) {
      console.error("Toggle pin failed:", err);
      setAddError(SAVE_ERROR);
    }
  }

  // add a batch of {name, cost} onto the selected day, skipping anything already
  // on it — shared by "copy the previous day" and "add my routine"
  async function addEntries(items) {
    if (!day || items.length === 0 || adding) return;
    setAdding(true);
    setPlanError("");
    try {
      const existing = new Set(entries.map((e) => e.name));
      const created = [];
      for (const item of items) {
        if (existing.has(item.name)) continue;
        const res = await api.post(`/api/spoons/day/${day.id}/entries`, { name: item.name, cost: item.cost });
        created.push(res.data.entry);
      }
      if (entries.length === 0 && created.length > 0) track("spoon_day_planned");
      if (created.length > 0) setEntries((prev) => [...prev, ...created]);
    } catch (err) {
      console.error("Bulk add failed:", err);
      setPlanError(SAVE_ERROR);
    } finally {
      setAdding(false);
    }
  }

  // ── Budget and baseline ──────────────────────────────────────────────────

  function openBudget() {
    if (!day) return;
    setBudgetInput(String(day.budget));
    setSheetError("");
    setShowBudget(true);
  }

  async function saveBudget() {
    if (!day || sheetBusy) return;
    const val = parseInt(budgetInput, 10);
    if (!val || val < 1) return;
    setSheetBusy(true);
    setSheetError("");
    try {
      const res = await api.put(`/api/spoons/day/${day.id}`, { budget: val });
      setDay(res.data.day);
      setShowBudget(false);
    } catch (err) {
      console.error("Save budget failed:", err);
      setSheetError(SAVE_ERROR);
    } finally {
      setSheetBusy(false);
    }
  }

  async function saveBaseline() {
    const val = parseInt(baselineInput, 10);
    if (!val || val < 1 || sheetBusy) return;
    setSheetBusy(true);
    setSheetError("");
    try {
      await api.put("/api/spoons/baseline", { baseline: val });
      setBaseline(val);
      setShowBaseline(false);
      // the day's budget follows a new baseline: load it again, guarded like any load
      const request = ++dayRequestRef.current;
      const res = await api.get(`/api/spoons/day?date=${selectedDate}`);
      if (request === dayRequestRef.current) applyDay(res.data);
    } catch (err) {
      console.error("Save baseline failed:", err);
      setSheetError(SAVE_ERROR);
    } finally {
      setSheetBusy(false);
    }
  }

  // ── Derived ────────────────────────────────────────────────────────────────

  const today = todayStr();
  const spent = entries.reduce((s, e) => s + e.cost, 0);
  const isToday = selectedDate === today;
  const isPast = selectedDate < today;
  const isFuture = selectedDate > today;
  const budget = day ? day.budget : 0;
  const over = day ? spent > day.budget : false;
  const left = Math.max(budget - spent, 0);
  const pinnedActivities = activities.filter((a) => a.pinned);

  // the count, in one sentence: what the pips say, for the eye and the ear
  const countSentence = over || isPast
    ? `You used ${spent} of ${budget}.`
    : isFuture
      ? `${left} left to plan.`
      : `${left} left for the rest of today.`;

  const planTitle = isToday
    ? "Today's plan"
    : isFuture ? `Plan for ${weekdayName(selectedDate)}` : `What ${weekdayName(selectedDate)} held`;

  // library: routine first, then alphabetical; filtered by the search
  const query = search.trim().toLowerCase();
  const sortedActivities = [...activities]
    .filter((a) => !query || a.name.toLowerCase().includes(query))
    .sort((a, b) => (!!a.pinned !== !!b.pinned ? (a.pinned ? -1 : 1) : a.name.localeCompare(b.name)));
  const routineRows = sortedActivities.filter((a) => a.pinned);
  const otherRows = sortedActivities.filter((a) => !a.pinned);

  // the viewed day drawn from live state, so edits land in its cell at once
  const liveCell = day && day.date === selectedDate
    ? {
      date: selectedDate,
      budget: day.budget,
      budgetEdited: day.budgetEdited,
      spent,
      planned: entries.length,
      completed: entries.filter((e) => e.completed).length,
      reflection: day.reflection ?? null,
      hasNote: !!(day.reflectionNote && day.reflectionNote.trim()),
    }
    : null;
  const calendarDays = monthDays && monthDays.month === calMonth
    ? liveCell && monthOf(selectedDate) === calMonth ? { ...monthDays.days, [selectedDate]: liveCell } : monthDays.days
    : null;
  const weekCells = weekDays && weekDays.start === calWeekStart
    ? liveCell && selectedDate >= calWeekStart && selectedDate <= shiftDate(calWeekStart, 6)
      ? { ...weekDays.days, [selectedDate]: liveCell }
      : weekDays.days
    : null;

  // this week's total, from its summaries (today's from live state); a day
  // with no row yet counts at the usual budget
  const thisWeekStart = weekStartOf(today);
  const thisWeekLine = (() => {
    if (!thisWeek) return null;
    const days = liveCell && selectedDate >= thisWeekStart && selectedDate <= shiftDate(thisWeekStart, 6)
      ? { ...thisWeek, [selectedDate]: liveCell }
      : thisWeek;
    let used = 0;
    let total = 0;
    for (let i = 0; i < 7; i++) {
      const s = days[shiftDate(thisWeekStart, i)];
      used += s?.spent ?? 0;
      total += s?.budget ?? baseline ?? 0;
    }
    return total > 0 ? `${used} of ${total} used` : null;
  })();

  /**
   * Never for a future day. For today, only from the evening — or already, if
   * they have answered. For a past day, only when there was a plan to compare
   * with, or an answer already given.
   */
  const showReflection = (() => {
    if (!day || selectedDate > today) return false;
    if (day.reflection) return true;
    if (selectedDate === today) return nowHour >= REFLECTION_OPENS_HOUR;
    return entries.length > 0;
  })();

  const tips = useScreenTips("spoons", {
    blocked: loading || showBaseline || showAdd || showBudget || showNoteEditor || clearConfirm || !!entryFor || !!removeFor,
  });

  // ── Render ─────────────────────────────────────────────────────────────────

  if (loading && !day && !loadError) {
    return (
      <Screen scroll={false} wash>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: space[3] }}>
          <ActivityIndicator size="large" color={c.onBgLink} />
          <Text style={[textStyle("footnote"), { color: c.onBg2 }]}>Loading…</Text>
        </View>
      </Screen>
    );
  }

  const emptySentence = isPast
    ? "Nothing was planned for this day — you can still fill it in."
    : isFuture
      ? `Nothing planned for ${weekdayName(selectedDate)} yet — sketch the day out ahead of time.`
      : "No activities planned yet — add the first one for your day.";

  return (
    <Screen wash scrollRef={tipScroll.scrollRef} onScroll={tipScroll.onScroll}>
      <LargeTitle title="Spoons" />

      {loadError ? (
        <Card>
          <Text style={[textStyle("secondary"), { color: c.ink3, marginBottom: space[5] }]}>{loadError}</Text>
          <Button kind="soft" label="Try again" onPress={() => { setLoadError(""); setReloadKey((k) => k + 1); }} />
        </Card>
      ) : null}

      {/* the days — outside the day's loading branch, so switching days never takes the picker away */}
      <TipAnchor id="spoons.calendar">
        <Card>
          <SpoonDayPicker
            mode={calMode}
            onMode={chooseCalMode}
            weekStart={calWeekStart}
            weekDays={weekCells}
            month={calMonth}
            monthDays={calendarDays}
            selectedDate={selectedDate}
            today={today}
            onSelectDate={selectDate}
            onMoveWeek={(delta) => setCalWeekStart((w) => shiftDate(w, delta * 7))}
            onMoveMonth={(delta) => setCalMonth((m) => shiftMonth(m, delta))}
          />
        </Card>
      </TipAnchor>

      {!loadError && day ? (
        <>
          {/* the budget */}
          <TipAnchor id="spoons.ring">
            <Card>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: space[5] }}>
                <View style={{ flex: 1 }}>
                  <Text style={[textStyle("display"), { color: c.ink }]}>{loading ? "–" : spent}</Text>
                  <Text style={[textStyle("cardTitle"), { color: c.ink2, fontWeight: "400" }]}>
                    {`of ${spoons(budget)} ${isFuture ? "planned" : "used"}`}
                  </Text>
                </View>
                <Button kind="text" label="Change" accessibilityLabel="Change this day's budget" onPress={openBudget} />
              </View>
              {loading ? (
                <ActivityIndicator color={c.accent} style={{ marginTop: space[5] }} />
              ) : (
                <View style={{ marginTop: space[5], gap: space[3] }}>
                  <Pips spent={spent} budget={budget} label={countSentence} />
                  <Text style={[textStyle("secondary"), { color: c.ink2 }]}>{countSentence}</Text>
                  {over ? (
                    <Text style={[textStyle("secondary"), { color: c.ink3 }]}>
                      That&apos;s a fuller day than usual — anything that can wait until tomorrow?
                    </Text>
                  ) : null}
                  {isToday && day.budgetEdited === false && baseline != null && day.budget !== baseline ? (
                    <Text style={[textStyle("caption"), { color: c.ink2 }]}>
                      {`Adjusted from your baseline (${baseline}) after today's check-in`}
                    </Text>
                  ) : null}
                  {isFuture && day.budgetEdited === false ? (
                    <Text style={[textStyle("caption"), { color: c.ink2 }]}>
                      Planning ahead — this budget will adjust once you check in that day.
                    </Text>
                  ) : null}
                </View>
              )}
            </Card>
          </TipAnchor>

          {/* the plan */}
          {!loading ? (
            <>
              <SectionHeading title={planTitle} action="Add" onAction={openAdd} />
              <TipAnchor id="spoons.activities">
                {entries.length === 0 ? (
                  <Card>
                    <Text style={[textStyle("secondary"), { color: c.ink3, marginBottom: space[5] }]}>{emptySentence}</Text>
                    <Button kind="soft" label="Add an activity" onPress={openAdd} />
                    {/* the auto-plan only runs for today, so any other day gets the routine on request */}
                    {!isToday && pinnedActivities.length > 0 ? (
                      <Button
                        kind="text"
                        label={`Add my routine (${activitiesWord(pinnedActivities.length)})`}
                        busy={adding}
                        busyLabel="Adding…"
                        onPress={() => addEntries([...pinnedActivities].sort((a, b) => a.name.localeCompare(b.name)))}
                      />
                    ) : null}
                    {prevEntries.length > 0 ? (
                      <Button
                        kind="text"
                        label={`Copy ${isToday ? "yesterday's" : "the day before's"} plan (${activitiesWord(prevEntries.length)})`}
                        busy={adding}
                        busyLabel="Adding…"
                        onPress={() => addEntries(prevEntries)}
                      />
                    ) : null}
                  </Card>
                ) : (
                  <ListGroup>
                    {entries.map((entry, i) => (
                      <EntryRow
                        key={entry.id}
                        entry={entry}
                        first={i === 0}
                        busy={toggling === entry.id}
                        onToggle={() => toggleEntry(entry)}
                        onOpen={() => openEntry(entry)}
                      />
                    ))}
                  </ListGroup>
                )}
              </TipAnchor>
              {planError ? (
                <Text accessibilityRole="alert" style={[textStyle("secondary"), { color: c.caution, fontWeight: "600" }]}>{planError}</Text>
              ) : null}
            </>
          ) : null}

          {/* the end-of-day reflection */}
          {!loading && showReflection ? (
            <TipAnchor id="spoons.reflection">
              <Card>
                <Text style={[textStyle("cardTitle"), { color: c.ink }]}>
                  {isToday ? "How did today actually go?" : "How did this day actually go?"}
                </Text>
                <Text style={[textStyle("caption"), { color: c.ink2, marginTop: space[1] }]}>One tap is enough. Only you see this.</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3], marginTop: space[5] }}>
                  {REFLECTION_CHOICES.map((choice) => (
                    <View key={choice.value} style={{ flexGrow: 1, flexBasis: 0, minWidth: 96 }}>
                      <Button
                        kind="soft"
                        fill
                        label={choice.label}
                        pressed={day.reflection === choice.value}
                        onPress={() => pickReflection(choice.value)}
                      />
                    </View>
                  ))}
                </View>
                {day.reflection ? (
                  <View style={{ marginTop: space[3], gap: space[1] }}>
                    {day.reflectionNote ? (
                      <Text style={[textStyle("secondary"), { color: c.ink3 }]}>{day.reflectionNote}</Text>
                    ) : null}
                    <Button
                      kind="text"
                      label={day.reflectionNote ? "Edit note" : "Add a note"}
                      onPress={() => { setNoteDraft(day.reflectionNote || ""); setSheetError(""); setShowNoteEditor(true); }}
                    />
                  </View>
                ) : null}
                {reflectError ? (
                  <Text accessibilityRole="alert" style={[textStyle("secondary"), { color: c.caution, fontWeight: "600", marginTop: space[3] }]}>
                    {reflectError}
                  </Text>
                ) : null}
              </Card>
            </TipAnchor>
          ) : null}

          {/* this week, at a glance */}
          <ListGroup>
            <ListRow first label="This week" value={thisWeekLine ?? undefined} chevron onPress={showThisWeek} />
          </ListGroup>
        </>
      ) : null}

      {/* ── the entry ──────────────────────────────────────────────────────── */}
      <Sheet
        visible={!!entryFor}
        title={entryFor?.name ?? ""}
        onCancel={() => setEntryFor(null)}
        onSave={saveEntryCost}
        canSave={!!parseInt(entryCost, 10) && parseInt(entryCost, 10) >= 1}
        busy={sheetBusy}
        error={sheetError || undefined}
      >
        <ListGroup>
          <FieldRow label="Spoons" first>
            <TextInput
              keyboardAppearance={scheme}
              style={input}
              keyboardType="number-pad"
              value={entryCost}
              onChangeText={setEntryCost}
              accessibilityLabel="Spoons"
              selectTextOnFocus
            />
          </FieldRow>
        </ListGroup>
        <Button
          kind="destructive"
          label="Remove from this day"
          onPress={() => { const e = entryFor; setEntryFor(null); setTimeout(() => setRemoveFor(e), 350); }}
        />
      </Sheet>

      <ConfirmDialog
        visible={!!removeFor}
        title={removeFor ? `Remove ${removeFor.name} from this day?` : ""}
        message="It stays in your activities, ready for another day."
        confirmLabel="Remove"
        cancelLabel="Keep"
        destructive
        onConfirm={removeEntry}
        onCancel={() => setRemoveFor(null)}
      />

      {/* ── the reflection note ────────────────────────────────────────────── */}
      <Sheet
        visible={showNoteEditor}
        title="Note"
        onCancel={() => setShowNoteEditor(false)}
        onSave={() => saveReflectionNote(noteDraft)}
        canSave={noteDraft.length <= REFLECTION_NOTE_MAX}
        busy={sheetBusy}
        error={sheetError || undefined}
      >
        <ListGroup>
          <FieldRow label="Note (optional)" first>
            <TextInput
              keyboardAppearance={scheme}
              style={[input, { minHeight: 96, paddingTop: space[3], textAlignVertical: "top" }]}
              value={noteDraft}
              onChangeText={setNoteDraft}
              multiline
              maxLength={REFLECTION_NOTE_MAX}
              placeholder="What made it lighter or heavier?"
              placeholderTextColor={c.ink2}
              accessibilityLabel="Note (optional)"
            />
            {noteDraft.length >= REFLECTION_COUNTER_FROM ? (
              <Text style={[textStyle("footnote"), { color: c.ink2, textAlign: "right" }]} accessibilityLiveRegion="polite">
                {noteDraft.length}/{REFLECTION_NOTE_MAX}
              </Text>
            ) : null}
          </FieldRow>
        </ListGroup>
        {day?.reflectionNote ? (
          <Button kind="destructive" label="Remove note" onPress={() => saveReflectionNote("")} />
        ) : null}
      </Sheet>

      <ConfirmDialog
        visible={clearConfirm}
        title="Clear this reflection?"
        message="Your note for this day will be removed too."
        confirmLabel="Clear"
        cancelLabel="Keep"
        destructive
        onConfirm={clearReflection}
        onCancel={() => setClearConfirm(false)}
      />

      {/* ── adding an activity ─────────────────────────────────────────────── */}
      <Sheet
        visible={showAdd}
        title="Add an activity"
        cancelLabel="Close"
        onCancel={() => setShowAdd(false)}
        onSave={addCustomActivity}
        canSave={canCreate}
        busy={adding}
        error={addError || undefined}
      >
        <ListGroup>
          <FieldRow label="Search or name an activity" first>
            <TextInput
              keyboardAppearance={scheme}
              style={input}
              value={search}
              onChangeText={(v) => {
                setSearch(v);
                // the name to create follows the search until it is typed over
                setCustomName((n) => (n === search ? v : n));
              }}
              placeholder="e.g. Shower"
              placeholderTextColor={c.ink2}
              accessibilityLabel="Search or name an activity"
              returnKeyType="search"
            />
          </FieldRow>
        </ListGroup>

        <Button
          kind="text"
          label={editingCosts ? "Done editing" : "Edit costs"}
          onPress={() => setEditingCosts((v) => !v)}
        />

        {activities.length === 0 ? (
          <Card>
            <Text style={[textStyle("secondary"), { color: c.ink3 }]}>No activities in library yet.</Text>
          </Card>
        ) : (
          [["Routine", routineRows], [routineRows.length ? "Activities" : undefined, otherRows]].map(([groupLabel, rows]) =>
            rows.length === 0 ? null : (
              <ListGroup key={groupLabel ?? "all"} label={groupLabel}>
                {rows.map((act, i) =>
                  editingCosts ? (
                    <View
                      key={act.id}
                      style={{ flexDirection: "row", alignItems: "center", gap: space[3], minHeight: 50, paddingHorizontal: space[7], paddingVertical: space[2], borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.line }}
                    >
                      <Text style={[textStyle("body"), { color: c.ink, flex: 1 }]}>{act.name}</Text>
                      <TextInput
                        keyboardAppearance={scheme}
                        key={`cost-${act.id}-${act.cost}`}
                        style={[input, { width: 64, textAlign: "center" }]}
                        keyboardType="number-pad"
                        defaultValue={String(act.cost)}
                        accessibilityLabel={`Spoon cost for ${act.name}`}
                        onEndEditing={(e) => updateActivityCost(act.id, e.nativeEvent.text)}
                        selectTextOnFocus
                      />
                      <Button kind="text" label="Hide" accessibilityLabel={`Hide ${act.name}`} onPress={() => archiveActivity(act.id)} />
                    </View>
                  ) : (
                    <ListRow
                      key={act.id}
                      first={i === 0}
                      label={act.name}
                      value={spoons(act.cost)}
                      accessibilityLabel={`Add ${act.name}, ${spoons(act.cost)}`}
                      disabled={adding}
                      onPress={() => addFromLibrary(act)}
                      trailing={
                        <Pressable
                          onPress={() => togglePin(act)}
                          hitSlop={10}
                          accessibilityRole="button"
                          accessibilityLabel={act.pinned ? `Unpin ${act.name} from routine` : `Pin ${act.name} to routine`}
                          style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}
                        >
                          <Ionicons name={act.pinned ? "pin" : "pin-outline"} size={16} color={act.pinned ? c.accent : c.control} />
                        </Pressable>
                      }
                    />
                  ),
                )}
              </ListGroup>
            ),
          )
        )}

        <ListGroup label="Create an activity">
          <FieldRow label="Activity name" first>
            <TextInput
              keyboardAppearance={scheme}
              style={input}
              value={customName}
              onChangeText={setCustomName}
              placeholder="Activity name"
              placeholderTextColor={c.ink2}
              accessibilityLabel="Activity name"
              returnKeyType="done"
            />
          </FieldRow>
          <FieldRow label="Spoon cost">
            <TextInput
              keyboardAppearance={scheme}
              style={input}
              keyboardType="number-pad"
              value={customCost}
              onChangeText={setCustomCost}
              placeholder="Cost"
              placeholderTextColor={c.ink2}
              accessibilityLabel="Spoon cost"
            />
          </FieldRow>
        </ListGroup>
        <Text style={[textStyle("footnote"), { color: c.ink2, paddingHorizontal: space[7] }]}>
          Save adds it to this day and keeps it in your activities.
        </Text>
      </Sheet>

      {/* ── this day's budget ──────────────────────────────────────────────── */}
      <Sheet
        visible={showBudget}
        title={isToday ? "Budget for today" : `Budget for ${weekdayName(selectedDate)}, ${shortDate(selectedDate)}`}
        onCancel={() => setShowBudget(false)}
        onSave={saveBudget}
        canSave={!!budgetInput && parseInt(budgetInput, 10) >= 1}
        busy={sheetBusy}
        error={sheetError || undefined}
      >
        <ListGroup>
          <FieldRow
            label={isToday ? "Today's spoon budget" : "This day's spoon budget"}
            first
            hint="Overrides the auto-computed budget for this day only. Future check-ins won't update it."
          >
            <TextInput
              keyboardAppearance={scheme}
              style={input}
              keyboardType="number-pad"
              value={budgetInput}
              onChangeText={setBudgetInput}
              accessibilityLabel={isToday ? "Today's spoon budget" : "This day's spoon budget"}
            />
          </FieldRow>
        </ListGroup>
        <Button
          kind="text"
          label="Change your usual budget"
          onPress={() => {
            setShowBudget(false);
            setBaselineInput(baseline != null ? String(baseline) : "");
            setSheetError("");
            setTimeout(() => setShowBaseline(true), 350);
          }}
        />
      </Sheet>

      {/* ── the usual daily budget (the baseline) ─────────────────────────── */}
      <Sheet
        visible={showBaseline}
        title="Usual daily budget"
        onCancel={() => setShowBaseline(false)}
        onSave={saveBaseline}
        canSave={!!baselineInput && parseInt(baselineInput, 10) >= 1}
        busy={sheetBusy}
        error={sheetError || undefined}
      >
        <Card>
          <View style={{ gap: space[3] }}>
            <Text style={[textStyle("secondary"), { color: c.ink3 }]}>
              🥄 Spoon theory is the community&apos;s shorthand for limited daily energy — each activity spends some of today&apos;s spoons.
            </Text>
            <Text style={[textStyle("caption"), { color: c.ink2 }]}>
              Examples (yours may differ): Shower 2 · Cooking a meal 2 · Errand 3 · Work meeting 2 · Social visit 3–4
            </Text>
            <Text style={[textStyle("caption"), { color: c.ink2 }]}>
              Most people start somewhere around 10–14. Yours is yours — change it anytime.
            </Text>
          </View>
        </Card>
        <ListGroup>
          <FieldRow
            label="How many spoons is a typical day for you?"
            first
            hint="Spoon Center will gently adjust your daily budget up or down based on how you feel each day."
          >
            <TextInput
              keyboardAppearance={scheme}
              style={input}
              keyboardType="number-pad"
              placeholder="e.g. 12"
              placeholderTextColor={c.ink2}
              value={baselineInput}
              onChangeText={setBaselineInput}
              accessibilityLabel="How many spoons is a typical day for you?"
            />
          </FieldRow>
        </ListGroup>
      </Sheet>

      {tips.show ? (
        <TipsOverlay screen="spoons" tipsSeen={tips.tipsSeen} onDone={tips.done} scroll={tipScroll} />
      ) : null}
    </Screen>
  );
}
