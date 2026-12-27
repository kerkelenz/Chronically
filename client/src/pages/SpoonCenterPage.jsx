import { useState, useEffect, useRef } from "react";
import axios from "axios";
import { useAuth } from "../hooks/useAuth";
import { track } from "../lib/analytics";
import TipsOverlay from "../components/TipsOverlay";
import { useScreenTips } from "../lib/tipsStore";
import {
  Screen, LargeTitle, Card, ListGroup, ListRow, SectionHeading, Button, SegmentedControl,
  ProgressBar, Sheet, ConfirmDialog,
} from "../ui";
import { Chevron } from "../ui/ListRow";
import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";

const API = import.meta.env.VITE_API_URL;

function todayDateStr() {
  return new Date().toLocaleDateString("en-CA");
}

// parse a YYYY-MM-DD string as local noon so we never cross a date boundary
function parseDateStr(dateStr) {
  return new Date(dateStr + "T12:00:00");
}

function formatDateLabel(dateStr) {
  const today = todayDateStr();
  const yd = parseDateStr(today); yd.setDate(yd.getDate() - 1);
  const tm = parseDateStr(today); tm.setDate(tm.getDate() + 1);
  const yesterday = yd.toLocaleDateString("en-CA");
  const tomorrow  = tm.toLocaleDateString("en-CA");
  if (dateStr === today)     return "Today";
  if (dateStr === yesterday) return "Yesterday";
  if (dateStr === tomorrow)  return "Tomorrow";
  return parseDateStr(dateStr).toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric",
  });
}

function formatFullDate(dateStr) {
  return parseDateStr(dateStr).toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric", year: "numeric",
  });
}

const weekdayOf = (dateStr) => parseDateStr(dateStr).toLocaleDateString("en-US", { weekday: "long" });

// ── Month helpers (a month key is "YYYY-MM") ─────────────────────────────────

function monthOf(dateStr) {
  return dateStr.slice(0, 7);
}

function shiftMonth(month, delta) {
  const [year, mon] = month.split("-").map(Number);
  const d = new Date(year, mon - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(month) {
  const [year, mon] = month.split("-").map(Number);
  return new Date(year, mon - 1, 1).toLocaleDateString("en-US", {
    month: "long", year: "numeric",
  });
}

// Sunday-first, to match buildMonthGrid. Never mix the two conventions.
function weekStartOf(dateStr) {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() - d.getDay());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// whole days, via local noon like parseDateStr, so a clock change cannot shift it
function shiftDateStr(dateStr, delta) {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// "Dec 20 – 26", "Nov 29 – Dec 5", "Dec 28 – Jan 3"
function formatWeekLabel(startStr) {
  const start = parseDateStr(startStr);
  const end = parseDateStr(shiftDateStr(startStr, 6));
  const left = start.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const right = start.getMonth() === end.getMonth()
    ? end.toLocaleDateString("en-US", { day: "numeric" })
    : end.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${left} \u2013 ${right}`;
}

const CAL_MODE_KEY = "spoonCalendarMode";

// Today's card only appears in the evening: asking at 9am how the day went is
// a question nobody can answer yet.
const REFLECTION_OPENS_HOUR = 17;
const REFLECTION_NOTE_MAX = 280;
const REFLECTION_COUNTER_FROM = 240;
const REFLECTION_CHOICES = [
  { value: "lighter", label: "Lighter than planned" },
  { value: "about_right", label: "About right" },
  { value: "heavier", label: "Heavier than planned" },
];
const REFLECTION_WORDS = {
  lighter: "lighter than planned",
  about_right: "about right",
  heavier: "heavier than planned",
};

const LOAD_ERROR = "We couldn't load your spoons. Check your connection and try again.";
const ACTION_ERROR = "Couldn't save that. Please try again.";
// above this many spoons, pips stop being countable and a bar says it better
const MAX_PIPS = 24;

// Week is the default: seven days with real numbers answers "how is this week
// going" better than a month of tiny bars. The choice is remembered per device.
function readCalModePref() {
  try {
    return localStorage.getItem(CAL_MODE_KEY) === "month" ? "month" : "week";
  } catch {
    return "week";
  }
}

const spoons = (n) => `${n} ${n === 1 ? "spoon" : "spoons"}`;
const text = (name, color = "ink", extra) => ({ ...textStyle(name), color: c(color), margin: 0, ...extra });

// ── The day picker ──────────────────────────────────────────────────────────

const WEEKDAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"];

// the grid a month is drawn on, Sunday-first, padded with nulls so every row is
// full - blank cells render as gaps rather than the neighbouring months' days
function buildMonthGrid(month) {
  const [year, mon] = month.split("-").map(Number);
  const lead = new Date(year, mon - 1, 1).getDay(); // 0 = Sunday
  const daysInMonth = new Date(year, mon, 0).getDate();
  const cells = Array(lead).fill(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${month}-${String(d).padStart(2, "0")}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

// one accessible name for everything a cell shows
function cellLabel(date, summary, isFuture) {
  const planned = !!summary && summary.planned > 0;
  // a future day cannot have been reflected on
  const reflected = !!summary && summary.reflection != null && !isFuture;
  return `${formatFullDate(date)}${
    planned
      ? `: ${summary.spent} of ${spoons(summary.budget)} ${isFuture ? "planned" : "used"}`
      : ": nothing planned"
  }${reflected ? `. You noted it felt ${REFLECTION_WORDS[summary.reflection]}` : ""}`;
}

/**
 * One day: the date and a bar of spent over budget, capped at full — never a
 * warning colour. A day with no plan shows only its date: no 0/12. Null is nothing.
 */
function DayCell({ date, initial, summary, isSelected, isToday, isFuture, onSelect, compact }) {
  const planned = !!summary && summary.planned > 0;
  const ratio = planned && summary.budget > 0 ? Math.min(summary.spent / summary.budget, 1) : 0;
  const reflected = !compact && !!summary && summary.reflection != null && !isFuture;
  const fg = isSelected ? "onAccent" : isToday ? "accent" : "ink";
  const barW = compact ? 16 : 22;
  const barH = compact ? 3 : 4;
  return (
    <button
      type="button"
      onClick={() => onSelect(date)}
      aria-label={cellLabel(date, summary, isFuture)}
      aria-pressed={isSelected}
      style={{
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: compact ? 3 : 4,
        minHeight: compact ? size.touch : 72, padding: `${space[2]}px 0`, borderRadius: radius.segmentThumb,
        border: "none", cursor: "pointer",
        background: isSelected ? c("accent") : "transparent",
      }}
    >
      {initial ? <span style={text("footnote", isSelected ? "onAccent" : "ink2", { fontWeight: 600 })}>{initial}</span> : null}
      <span style={text(compact ? "caption" : "cardTitle", fg, compact ? { fontWeight: isToday || isSelected ? 700 : 400 } : null)}>
        {Number(date.slice(8))}
      </span>
      <span
        aria-hidden="true"
        style={{
          width: barW, height: barH, borderRadius: 2, overflow: "hidden",
          // the selected cell's track is the on-accent colour, faint, so it follows the theme
          background: planned ? (isSelected ? `color-mix(in srgb, ${c("onAccent")} 35%, transparent)` : c("track")) : "transparent",
        }}
      >
        {planned ? (
          <span style={{ display: "block", height: "100%", width: `${Math.max(Math.round(ratio * 100), 12)}%`, background: isSelected ? c("onAccent") : c("accent") }} />
        ) : null}
      </span>
      {reflected ? <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 3, background: isSelected ? c("onAccent") : c("control") }} /> : null}
    </button>
  );
}

function RoundButton({ label, onPress, children }) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={label}
      style={{
        width: size.iconButton, height: size.iconButton, borderRadius: radius.round, flexShrink: 0,
        border: "none", background: c("accentSoft"), color: c("accentSoftInk"), cursor: "pointer",
        display: "inline-flex", alignItems: "center", justifyContent: "center",
      }}
    >
      {children}
    </button>
  );
}

const Arrow = ({ left }) => (
  <span style={{ display: "inline-flex", transform: left ? "rotate(180deg)" : "none", color: c("accentSoftInk") }}><Chevron /></span>
);

/** Spent as pips, one per spoon of budget, or a bar above MAX_PIPS. One text alternative. */
function SpoonPips({ spent, budget, label }) {
  if (budget > MAX_PIPS) return <ProgressBar value={Math.min(spent, budget)} max={budget} label={label} />;
  return (
    <div role="img" aria-label={label} style={{ display: "flex", flexWrap: "wrap", gap: space[1] }}>
      {Array.from({ length: budget }, (_, i) => (
        <span key={i} style={{ width: 14, height: 14, borderRadius: 7, background: i < spent ? c("accent") : c("track") }} />
      ))}
    </div>
  );
}

/** A labelled field row inside a ListGroup. */
function FieldRow({ id, label, children, first }) {
  return (
    <div style={{ padding: `${space[5]}px ${space[7]}px`, borderTop: first ? "none" : `1px solid ${c("line")}`, display: "flex", flexDirection: "column", gap: space[2] }}>
      <label htmlFor={id} style={text("caption", "ink2", { fontWeight: 600 })}>{label}</label>
      {children}
    </div>
  );
}

const inputStyle = {
  width: "100%", boxSizing: "border-box", minHeight: size.touch, padding: `0 ${space[5]}px`,
  borderRadius: radius.button, border: `1px solid ${c("control")}`, background: c("bg"), color: c("ink"),
  fontSize: 16,
};

// ── Main page ─────────────────────────────────────────────────────────────────
export default function SpoonCenterPage() {
  const { token } = useAuth();
  const hdrs = { Authorization: `Bearer ${token}` };

  const [selectedDate, setSelectedDate]   = useState(todayDateStr());
  const [day,          setDay]            = useState(null);
  const [entries,      setEntries]        = useState([]);
  const [activities,   setActivities]     = useState([]);
  const [actsError,    setActsError]      = useState(false);
  const [baseline,     setBaseline]       = useState(null);
  const [loading,      setLoading]        = useState(true);
  const [dayError,     setDayError]       = useState(false);

  // calendar: the month on screen, its per-day summaries, and whether it's open
  const [calMonth,     setCalMonth]       = useState(monthOf(todayDateStr()));
  // { month, days: { [date]: summary } } — the key travels with the map so a
  // map from the previous month is never mistaken for the one on screen
  const [monthDays,    setMonthDays]      = useState(null);
  const [calMode,      setCalMode]        = useState(readCalModePref);
  const [calWeekStart, setCalWeekStart]   = useState(() => weekStartOf(todayDateStr()));
  // { start, days: { [date]: summary } } — the key travels with the map so a
  // previous week's summaries are never drawn for the week on screen
  const [weekDays,     setWeekDays]       = useState(null);

  // the end-of-day reflection
  const [reflectError, setReflectError]   = useState("");
  const [showNoteEditor, setShowNoteEditor] = useState(false);
  const [noteDraft,    setNoteDraft]      = useState("");
  const [clearConfirm, setClearConfirm]   = useState(false);

  // the previous day's entries, offered as a starting point on an empty day
  const [prevEntries,  setPrevEntries]    = useState([]);

  // sheet visibility
  const [showAdd,        setShowAdd]        = useState(false);
  const [showBaseline,   setShowBaseline]   = useState(false);
  const [showBudgetEdit, setShowBudgetEdit] = useState(false);
  const [editEntry,      setEditEntry]      = useState(null); // { entry, cost }
  const [removeConfirm,  setRemoveConfirm]  = useState(false);

  // form state
  const [baselineInput, setBaselineInput] = useState("");
  const [budgetInput,   setBudgetInput]   = useState("");
  const [search,        setSearch]        = useState("");
  const [customCost,    setCustomCost]    = useState("");
  const [editingCosts,  setEditingCosts]  = useState(false);

  // busy and error per action: every create has a busy state, so a double tap adds once
  const [busy,       setBusy]       = useState(null); // "custom" | "bulk" | "budget" | "baseline" | "entry" | "note" | `add-${id}`
  const [togglingId, setTogglingId] = useState(null);
  const [sheetError, setSheetError] = useState("");
  const [planError,  setPlanError]  = useState("");
  const busyRef = useRef(null);
  const begin = (key) => {
    if (busyRef.current) return false;
    busyRef.current = key;
    setBusy(key);
    return true;
  };
  const end = () => { busyRef.current = null; setBusy(null); };

  // first-visit tips come after the baseline question, never on top of it
  const tips = useScreenTips("spoons", {
    blocked: loading || showBaseline || showAdd || showBudgetEdit || showNoteEditor || clearConfirm || !!editEntry,
  });

  // loadDay's closure predates the month fetch, so it reads the map through a ref
  const monthDaysRef = useRef(null);
  const daysCardRef = useRef(null);

  const baselinePromptedRef = useRef(false);
  // once per session: a removed auto-filled entry must not come back on revisit
  const autoFillDoneRef = useRef(false);
  // the day the screen last asked for: a slower answer for another day is dropped
  const dayRequestRef = useRef(0);

  // ── API helpers ─────────────────────────────────────────────────────────────

  const loadActivities = async () => {
    const res = await axios.get(`${API}/api/spoons/activities`, { headers: hdrs });
    const acts = res.data.activities || [];
    setActivities(acts);
    setActsError(false);
    return acts;
  };

  const loadDay = async (date, acts = activities) => {
    const request = ++dayRequestRef.current;
    const current = () => request === dayRequestRef.current;
    setLoading(true);
    setDayError(false);
    try {
      const res = await axios.get(`${API}/api/spoons/day?date=${date}`, { headers: hdrs });
      if (!current()) return;
      setDay(res.data.day);
      setEntries(res.data.entries);
      const bl = res.data.baseline;
      setBaseline(bl);
      if (bl === null && !baselinePromptedRef.current) {
        baselinePromptedRef.current = true;
        setBaselineInput("");
        setShowBaseline(true);
      }

      let currentEntries = res.data.entries || [];

      // auto-plan the pinned routine into an empty today
      if (date === todayDateStr() && !autoFillDoneRef.current) {
        autoFillDoneRef.current = true;
        const pinned = acts
          .filter((a) => a.pinned)
          .sort((a, b) => a.name.localeCompare(b.name));
        if (res.data.day && currentEntries.length === 0 && pinned.length > 0) {
          const created = [];
          for (const act of pinned) {
            const entRes = await axios.post(
              `${API}/api/spoons/day/${res.data.day.id}/entries`,
              { name: act.name, cost: act.cost },
              { headers: hdrs },
            );
            created.push(entRes.data.entry);
          }
          if (created.length > 0) track("spoon_day_planned");
          currentEntries = created;
          if (current()) setEntries(created);
        }
      }

      // the empty state offers to copy the previous day's plan, so peek at it -
      // but only when the month view doesn't already know that day is empty.
      // GET /day creates the row it returns, so skipping the call also keeps
      // browsing the calendar from seeding days nobody planned
      if (currentEntries.length === 0) {
        const prev = parseDateStr(date);
        prev.setDate(prev.getDate() - 1);
        const prevDate = prev.toLocaleDateString("en-CA");
        const known = monthDaysRef.current;
        const knownEmpty =
          known &&
          known.month === monthOf(prevDate) &&
          !(known.days[prevDate]?.planned > 0);
        if (knownEmpty) {
          if (current()) setPrevEntries([]);
        } else {
          const prevRes = await axios.get(
            `${API}/api/spoons/day?date=${prevDate}`,
            { headers: hdrs },
          );
          if (current()) setPrevEntries(prevRes.data.entries || []);
        }
      } else if (current()) {
        setPrevEntries([]);
      }
    } catch (err) {
      console.error("Failed to load day:", err);
      if (current()) setDayError(true);
    } finally {
      if (current()) setLoading(false);
    }
  };

  useEffect(() => {
    if (!token) return;
    (async () => {
      let acts = activities;
      try {
        acts = await loadActivities();
      } catch (err) {
        console.error("Load activities failed:", err);
        setActsError(true); // the add sheet says so
      }
      loadDay(selectedDate, acts);
    })();
  }, [token, selectedDate]); // eslint-disable-line react-hooks/exhaustive-deps

  // one request per month for the calendar. the endpoint is read-only, so
  // paging through months never creates day rows the user hasn't opened.
  // re-runs when the viewed day changes too, so a day that was edited and then
  // navigated away from keeps its bar in the grid
  useEffect(() => {
    if (!token) return;
    let active = true;
    (async () => {
      try {
        const res = await axios.get(`${API}/api/spoons/month?month=${calMonth}`, {
          headers: hdrs,
        });
        if (!active) return;
        const days = {};
        for (const d of res.data.days || []) days[d.date] = d;
        const next = { month: calMonth, days };
        monthDaysRef.current = next;
        setMonthDays(next);
      } catch (err) {
        console.error("Month fetch failed:", err);
        // an empty grid, never an error banner: the calendar is a convenience
        if (active) {
          const next = { month: calMonth, days: {} };
          monthDaysRef.current = next;
          setMonthDays(next);
        }
      }
    })();
    return () => { active = false; };
  }, [token, calMonth, selectedDate]); // eslint-disable-line react-hooks/exhaustive-deps

  // one request per week, for the same reasons as the month: read-only, so
  // paging never creates rows, and it re-runs when the viewed day changes so an
  // edited day keeps its numbers in the strip
  useEffect(() => {
    if (!token) return;
    let active = true;
    (async () => {
      try {
        const res = await axios.get(`${API}/api/spoons/week?date=${calWeekStart}`, {
          headers: hdrs,
        });
        if (!active) return;
        const days = {};
        for (const d of res.data.days || []) days[d.date] = d;
        setWeekDays({ start: calWeekStart, days });
      } catch (err) {
        console.error("Week fetch failed:", err);
        // an empty strip, never an error banner: the week is a convenience
        if (active) setWeekDays({ start: calWeekStart, days: {} });
      }
    })();
    return () => { active = false; };
  }, [token, calWeekStart, selectedDate]); // eslint-disable-line react-hooks/exhaustive-deps

  // and which mode it was left in
  useEffect(() => {
    try {
      localStorage.setItem(CAL_MODE_KEY, calMode);
    } catch {
      // private mode / storage disabled - the preference just won't stick
    }
  }, [calMode]);

  // ── Date nav ────────────────────────────────────────────────────────────────

  // every path that changes the day goes through here so the calendar's month
  // always follows the day being viewed
  const selectDate = (date) => {
    if (date === selectedDate) return;
    setPlanError("");
    setSelectedDate(date);
    setCalMonth(monthOf(date));
    setCalWeekStart(weekStartOf(date));
  };

  // ── Reflection ──────────────────────────────────────────────────────────────

  // Optimistic: the choice answers at once. A failure puts the old value back
  // and says so where it happened.
  const saveReflection = async (body, optimistic) => {
    if (!day) return false;
    const previous = { reflection: day.reflection ?? null, reflectionNote: day.reflectionNote ?? null };
    setReflectError("");
    setDay((d) => ({ ...d, ...optimistic }));
    try {
      const res = await axios.put(`${API}/api/spoons/day/${day.id}/reflection`, body, { headers: hdrs });
      setDay(res.data.day);
      return true;
    } catch (err) {
      console.error("Reflection save failed:", err);
      setDay((d) => ({ ...d, ...previous }));
      setReflectError("Couldn't save that \u2014 try again in a moment.");
      return false;
    }
  };

  // no note key, so an existing note survives changing the answer; the chosen
  // answer tapped again clears it, asking first when a note would go with it
  const pickReflection = (value) => {
    if (!day) return;
    if (day.reflection === value) {
      if (day.reflectionNote) setClearConfirm(true);
      else clearReflection();
      return;
    }
    saveReflection({ reflection: value }, { reflection: value });
  };

  const saveReflectionNote = async (note = noteDraft) => {
    if (!begin("note")) return;
    const trimmed = note.trim();
    const ok = await saveReflection(
      { reflection: day.reflection, reflectionNote: trimmed || null },
      { reflectionNote: trimmed || null },
    );
    end();
    if (ok) setShowNoteEditor(false);
    else setSheetError("Couldn't save that \u2014 try again in a moment.");
  };

  const clearReflection = async () => {
    setClearConfirm(false);
    await saveReflection({ reflection: null }, { reflection: null, reflectionNote: null });
  };

  // ── Entry actions ───────────────────────────────────────────────────────────

  const toggleEntry = async (entry) => {
    if (togglingId === entry.id) return;
    setTogglingId(entry.id);
    setPlanError("");
    try {
      const res = await axios.put(
        `${API}/api/spoons/entries/${entry.id}`,
        { completed: !entry.completed },
        { headers: hdrs },
      );
      setEntries((prev) => prev.map((e) => e.id === entry.id ? res.data.entry : e));
    } catch (err) {
      console.error("Toggle entry failed:", err);
      setPlanError(ACTION_ERROR);
    } finally {
      setTogglingId(null);
    }
  };

  const openEntry = (entry) => {
    setSheetError("");
    setEditEntry({ entry, cost: String(entry.cost) });
  };

  const saveEntryCost = async () => {
    if (!editEntry) return;
    const val = parseInt(editEntry.cost);
    if (!val || val < 1) return;
    if (!begin("entry")) return;
    setSheetError("");
    try {
      const res = await axios.put(
        `${API}/api/spoons/entries/${editEntry.entry.id}`,
        { cost: val },
        { headers: hdrs },
      );
      setEntries((prev) => prev.map((e) => (e.id === editEntry.entry.id ? res.data.entry : e)));
      setEditEntry(null);
    } catch (err) {
      console.error("Save entry cost failed:", err);
      setSheetError(ACTION_ERROR);
    } finally {
      end();
    }
  };

  const removeEntry = async (id) => {
    setRemoveConfirm(false);
    if (!begin("entry")) return;
    setSheetError("");
    try {
      await axios.delete(`${API}/api/spoons/entries/${id}`, { headers: hdrs });
      setEntries((prev) => prev.filter((e) => e.id !== id));
      setEditEntry(null);
    } catch (err) {
      console.error("Remove entry failed:", err);
      setSheetError("Couldn't remove that. Please try again.");
    } finally {
      end();
    }
  };

  // ── Add-sheet actions ───────────────────────────────────────────────────────

  const openAdd = () => {
    if (!day) return;
    setSheetError("");
    setSearch("");
    setCustomCost("");
    setEditingCosts(false);
    setShowAdd(true);
  };

  const addFromLibrary = async (activity) => {
    if (!day) return;
    if (!begin(`add-${activity.id}`)) return;
    setSheetError("");
    try {
      const res = await axios.post(
        `${API}/api/spoons/day/${day.id}/entries`,
        { name: activity.name, cost: activity.cost },
        { headers: hdrs },
      );
      // planning starts when the day's first entry lands
      if (entries.length === 0) track("spoon_day_planned");
      setEntries((prev) => [...prev, res.data.entry]);
      setShowAdd(false);
    } catch (err) {
      console.error("Add from library failed:", err);
      setSheetError(ACTION_ERROR);
    } finally {
      end();
    }
  };

  const addCustom = async () => {
    const name = search.trim();
    if (!name || !customCost || !day) return;
    if (!begin("custom")) return;
    setSheetError("");
    try {
      // save to library so it's reusable
      const actRes = await axios.post(
        `${API}/api/spoons/activities`,
        { name, cost: parseInt(customCost) },
        { headers: hdrs },
      );
      const act = actRes.data.activity;
      setActivities((prev) => [...prev, act]);
      // then snapshot onto the day
      const entRes = await axios.post(
        `${API}/api/spoons/day/${day.id}/entries`,
        { name: act.name, cost: act.cost },
        { headers: hdrs },
      );
      if (entries.length === 0) track("spoon_day_planned");
      setEntries((prev) => [...prev, entRes.data.entry]);
      setSearch("");
      setCustomCost("");
      setShowAdd(false);
    } catch (err) {
      console.error("Add custom failed:", err);
      setSheetError(ACTION_ERROR);
    } finally {
      end();
    }
  };

  // save an activity's cost on blur (value comes directly from the input to avoid stale closure)
  const saveActivityCost = async (id, rawVal) => {
    const val = parseInt(rawVal);
    if (!val || val < 1) return;
    try {
      const res = await axios.put(
        `${API}/api/spoons/activities/${id}`,
        { cost: val },
        { headers: hdrs },
      );
      setActivities((prev) => prev.map((a) => a.id === id ? res.data.activity : a));
    } catch (err) {
      console.error("Save activity cost failed:", err);
      setSheetError(ACTION_ERROR);
    }
  };

  const archiveActivity = async (id) => {
    try {
      await axios.put(`${API}/api/spoons/activities/${id}`, { archived: true }, { headers: hdrs });
      setActivities((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      console.error("Archive activity failed:", err);
      setSheetError(ACTION_ERROR);
    }
  };

  const togglePin = async (act) => {
    try {
      const res = await axios.put(
        `${API}/api/spoons/activities/${act.id}`,
        { pinned: !act.pinned },
        { headers: hdrs },
      );
      setActivities((prev) => prev.map((a) => (a.id === act.id ? res.data.activity : a)));
    } catch (err) {
      console.error("Toggle pin failed:", err);
      setSheetError(ACTION_ERROR);
    }
  };

  // add a batch of {name, cost} onto the selected day, skipping anything already
  // on it - shared by "copy the previous day" and "add my routine"
  const addEntries = async (items) => {
    if (!day || items.length === 0) return;
    if (!begin("bulk")) return;
    setPlanError("");
    try {
      const existing = new Set(entries.map((e) => e.name));
      const created = [];
      for (const item of items) {
        if (existing.has(item.name)) continue;
        const res = await axios.post(
          `${API}/api/spoons/day/${day.id}/entries`,
          { name: item.name, cost: item.cost },
          { headers: hdrs },
        );
        created.push(res.data.entry);
      }
      if (entries.length === 0 && created.length > 0) track("spoon_day_planned");
      if (created.length > 0) setEntries((prev) => [...prev, ...created]);
    } catch (err) {
      console.error("Bulk add failed:", err);
      setPlanError(ACTION_ERROR);
    } finally {
      end();
    }
  };

  const copyPreviousDay = () => addEntries(prevEntries);

  // the pinned routine auto-fills today only; this puts it on any other day
  const addRoutine = () =>
    addEntries(
      [...pinnedActivities].sort((a, b) => a.name.localeCompare(b.name))
    );

  // ── Baseline & budget ───────────────────────────────────────────────────────

  const openBaseline = () => {
    setSheetError("");
    setShowBudgetEdit(false);
    setBaselineInput(baseline != null ? String(baseline) : "");
    setShowBaseline(true);
  };

  const saveBaseline = async () => {
    const val = parseInt(baselineInput);
    if (!val || val < 1) return;
    if (!begin("baseline")) return;
    setSheetError("");
    try {
      await axios.put(`${API}/api/spoons/baseline`, { baseline: val }, { headers: hdrs });
      setBaseline(val);
      setShowBaseline(false);
      end();
      await loadDay(selectedDate);
      return;
    } catch (err) {
      console.error("Save baseline failed:", err);
      setSheetError(ACTION_ERROR);
    }
    end();
  };

  const saveBudget = async () => {
    if (!day) return;
    const val = parseInt(budgetInput);
    if (!val || val < 1) return;
    if (!begin("budget")) return;
    setSheetError("");
    try {
      const res = await axios.put(
        `${API}/api/spoons/day/${day.id}`,
        { budget: val },
        { headers: hdrs },
      );
      setDay(res.data.day);
      setShowBudgetEdit(false);
    } catch (err) {
      console.error("Save budget failed:", err);
      setSheetError(ACTION_ERROR);
    } finally {
      end();
    }
  };

  // ── Derived ─────────────────────────────────────────────────────────────────

  const today   = todayDateStr();
  const spent   = entries.reduce((s, e) => s + e.cost, 0);
  const over    = day ? spent > day.budget : false;
  const isToday = selectedDate === today;
  const isPast  = selectedDate < today;
  const isFuture = selectedDate > today;
  const pinnedActivities = activities.filter((a) => a.pinned);

  // library sorted routine-first, then alphabetical, narrowed by the search
  const query = search.trim().toLowerCase();
  const sortedActivities = [...activities]
    .sort((a, b) => {
      if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
      return a.name.localeCompare(b.name);
    })
    .filter((a) => !query || a.name.toLowerCase().includes(query));
  const routineRows = sortedActivities.filter((a) => a.pinned);
  const otherRows = sortedActivities.filter((a) => !a.pinned);

  // the grid draws the fetched month, with the day being viewed overlaid from
  // live state so edits land in its cell without waiting for a refetch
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

  const calendarDays =
    monthDays && monthDays.month === calMonth
      ? liveCell && monthOf(selectedDate) === calMonth
        ? { ...monthDays.days, [selectedDate]: liveCell }
        : monthDays.days
      : null;

  const weekCells =
    weekDays && weekDays.start === calWeekStart
      ? liveCell && selectedDate >= calWeekStart && selectedDate <= shiftDateStr(calWeekStart, 6)
        ? { ...weekDays.days, [selectedDate]: liveCell }
        : weekDays.days
      : null;

  // this week's totals, for the row at the bottom (only when this week is the one loaded)
  const thisWeekStart = weekStartOf(today);
  const thisWeekTotals = weekCells && calWeekStart === thisWeekStart
    ? Object.values(weekCells).reduce((t, d) => ({ spent: t.spent + (d.spent || 0), budget: t.budget + (d.budget || 0) }), { spent: 0, budget: 0 })
    : null;

  /**
   * Never for a future day. For today, only from the evening — or already, if
   * they have answered. For a past day, only when there was a plan to compare
   * with, or an answer already given.
   */
  const showReflection = (() => {
    if (!day || selectedDate > today) return false;
    if (day.reflection) return true;
    if (selectedDate === today) return new Date().getHours() >= REFLECTION_OPENS_HOUR;
    return entries.length > 0;
  })();
  const reflectionQuestion = selectedDate === today ? "How did today actually go?" : "How did this day actually go?";

  // the budget card's words: spent over budget, in the day's own tense
  const budget = day?.budget ?? 0;
  const left = Math.max(budget - spent, 0);
  const countLine = over
    ? `You used ${spent} of ${budget}.`
    : isFuture
      ? `${left} left to plan.`
      : isPast
        ? `You used ${spent} of ${budget}.`
        : `${left} left for the rest of today.`;

  const planTitle = isToday ? "Today's plan" : isFuture ? `Plan for ${weekdayOf(selectedDate)}` : `What ${weekdayOf(selectedDate)} held`;


  const weekValue = thisWeekTotals && thisWeekTotals.budget > 0 ? `${thisWeekTotals.spent} of ${thisWeekTotals.budget} used` : undefined;

  const showThisWeek = () => {
    setCalMode("week");
    setCalWeekStart(thisWeekStart);
    daysCardRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <Screen wash>
      <LargeTitle title="Spoons" />

      {/* ── Days ─────────────────────────────────────────────────────────── */}
      <div ref={daysCardRef} data-tip="spoons.calendar">
        <Card>
          <div style={{ display: "flex", flexDirection: "column", gap: space[5] }}>
            <div style={{ display: "flex", alignItems: "center", gap: space[3] }}>
              <RoundButton
                label={calMode === "week" ? "Previous week" : "Previous month"}
                onPress={() => (calMode === "week"
                  ? setCalWeekStart((w) => shiftDateStr(w, -7))
                  : setCalMonth((m) => shiftMonth(m, -1)))}
              >
                <Arrow left />
              </RoundButton>
              <h2 style={text("cardTitle", "ink", { flex: 1, textAlign: "center" })}>
                {calMode === "week" ? formatWeekLabel(calWeekStart) : formatMonthLabel(calMonth)}
              </h2>
              <RoundButton
                label={calMode === "week" ? "Next week" : "Next month"}
                onPress={() => (calMode === "week"
                  ? setCalWeekStart((w) => shiftDateStr(w, 7))
                  : setCalMonth((m) => shiftMonth(m, 1)))}
              >
                <Arrow />
              </RoundButton>
            </div>

            <>
                {/* Week | Month. One card, two modes: the card owns day selection and the live overlay. */}
                <SegmentedControl
                  label="View"
                  options={[{ value: "week", label: "Week" }, { value: "month", label: "Month" }]}
                  value={calMode}
                  onChange={setCalMode}
                />
                {calMode === "week" ? (
                  <>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: space[1], opacity: weekCells ? 1 : 0.5 }}>
                      {Array.from({ length: 7 }, (_, i) => shiftDateStr(calWeekStart, i)).map((date, i) => (
                        <DayCell
                          key={date}
                          date={date}
                          initial={WEEKDAY_INITIALS[i]}
                          summary={weekCells?.[date]}
                          isSelected={date === selectedDate}
                          isToday={date === today}
                          isFuture={date > today}
                          onSelect={selectDate}
                        />
                      ))}
                    </div>
                    <p style={text("footnote", "ink2")}>A dot means you noted how the day felt.</p>
                  </>
                ) : (
                  <div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", marginBottom: space[1] }} aria-hidden="true">
                      {WEEKDAY_INITIALS.map((w, i) => (
                        <span key={i} style={text("footnote", "ink2", { fontWeight: 600, textAlign: "center" })}>{w}</span>
                      ))}
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 2, opacity: calendarDays ? 1 : 0.5 }}>
                      {buildMonthGrid(calMonth).map((date, i) =>
                        date ? (
                          <DayCell
                            key={date}
                            compact
                            date={date}
                            summary={calendarDays?.[date]}
                            isSelected={date === selectedDate}
                            isToday={date === today}
                            isFuture={date > today}
                            onSelect={selectDate}
                          />
                        ) : (
                          <span key={`pad-${i}`} />
                        ),
                      )}
                    </div>
                  </div>
                )}
            </>
          </div>
        </Card>
      </div>

      {dayError ? (
        <Card>
          <p style={text("secondary", "ink3", { marginBottom: space[5] })}>{LOAD_ERROR}</p>
          <Button kind="soft" label="Try again" onPress={() => loadDay(selectedDate)} />
        </Card>
      ) : loading || !day ? (
        <Card>
          <p role="status" style={text("secondary", "ink2")}>Loading…</p>
        </Card>
      ) : (
        <>
          {/* ── Budget ─────────────────────────────────────────────────── */}
          <div data-tip="spoons.ring">
            <Card>
              <div style={{ display: "flex", flexDirection: "column", gap: space[5] }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: space[5] }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={text("display")}>{spent}</p>
                    <p style={text("cardTitle", "ink2", { fontWeight: 400 })}>
                      of {spoons(budget)} {isFuture ? "planned" : "used"}
                    </p>
                  </div>
                  <Button
                    kind="text"
                    label="Change"
                    accessibilityLabel={isToday ? "Change today's budget" : "Change this day's budget"}
                    onPress={() => { setSheetError(""); setBudgetInput(String(day.budget)); setShowBudgetEdit(true); }}
                  />
                </div>

                <SpoonPips spent={spent} budget={budget} label={countLine} />

                <div style={{ display: "flex", flexDirection: "column", gap: space[2] }}>
                  <p style={text("secondary", "ink2")}>{countLine}</p>
                  {over ? (
                    <p style={text("secondary", "ink3")}>
                      That&apos;s a fuller day than usual — anything that can wait until tomorrow?
                    </p>
                  ) : null}
                  {isToday && day.budgetEdited === false && baseline != null && day.budget !== baseline ? (
                    <p style={text("caption", "ink2")}>Adjusted from your baseline ({baseline}) after today&apos;s check-in</p>
                  ) : null}
                  {isFuture && day.budgetEdited === false ? (
                    <p style={text("caption", "ink2")}>Planning ahead — this budget will adjust once you check in that day.</p>
                  ) : null}
                </div>
              </div>
            </Card>
          </div>

          {/* ── The plan ───────────────────────────────────────────────── */}
          <SectionHeading title={planTitle} action="Add" onAction={openAdd} />
          <div data-tip="spoons.activities">
            {entries.length === 0 ? (
              <Card>
                <div style={{ display: "flex", flexDirection: "column", gap: space[5], alignItems: "flex-start" }}>
                  <p style={text("secondary", "ink3")}>
                    {isPast
                      ? "Nothing was planned for this day — you can still fill it in."
                      : isFuture
                        ? `Nothing planned for ${formatDateLabel(selectedDate)} yet — sketch the day out ahead of time.`
                        : "No activities planned yet — add the first one for your day."}
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: space[3] }}>
                    <Button kind="soft" label="Add an activity" onPress={openAdd} />
                    {/* the auto-plan only runs for today, so any other day gets the routine on request */}
                    {!isToday && pinnedActivities.length > 0 ? (
                      <Button
                        kind="soft"
                        label={`Add my routine (${pinnedActivities.length} ${pinnedActivities.length === 1 ? "activity" : "activities"})`}
                        busy={busy === "bulk"}
                        busyLabel="Adding…"
                        onPress={addRoutine}
                      />
                    ) : null}
                    {prevEntries.length > 0 ? (
                      <Button
                        kind="soft"
                        label={`Copy ${isToday ? "yesterday's" : "the day before's"} plan (${prevEntries.length} ${prevEntries.length === 1 ? "activity" : "activities"})`}
                        busy={busy === "bulk"}
                        busyLabel="Adding…"
                        onPress={copyPreviousDay}
                      />
                    ) : null}
                  </div>
                </div>
              </Card>
            ) : (
              <ListGroup>
                {entries.map((entry, idx) => (
                  <div
                    key={entry.id}
                    style={{ display: "flex", alignItems: "center", borderTop: idx === 0 ? "none" : `1px solid ${c("line")}` }}
                  >
                    {/* the checkbox ticks it; the rest of the row opens it */}
                    <label style={{ width: size.touch + space[5], minHeight: size.row, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={entry.completed}
                        onChange={() => toggleEntry(entry)}
                        aria-label={`${entry.name}, ${entry.completed ? "done" : "not done"}`}
                        style={{ width: 22, height: 22, accentColor: c("accent"), cursor: "pointer", margin: 0 }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => openEntry(entry)}
                      aria-label={`${entry.name}, ${spoons(entry.cost)}. Change`}
                      style={{
                        flex: 1, minWidth: 0, minHeight: size.row, display: "flex", alignItems: "center", gap: space[5],
                        padding: `${space[3]}px ${space[7]}px ${space[3]}px 0`, border: "none", background: "none",
                        textAlign: "left", cursor: "pointer", font: "inherit",
                      }}
                    >
                      <span style={text("bodyStrong", entry.completed ? "ink2" : "ink", { flex: 1, minWidth: 0 })}>{entry.name}</span>
                      <span style={text("secondary", "ink2")}>{spoons(entry.cost)}</span>
                      <Chevron />
                    </button>
                  </div>
                ))}
              </ListGroup>
            )}
            {planError ? <p role="alert" style={text("caption", "caution", { fontWeight: 600, marginTop: space[2], paddingInline: space[7] })}>{planError}</p> : null}
          </div>

          {/* ── End-of-day reflection ──────────────────────────────────── */}
          {showReflection ? (
            <div data-tip="spoons.reflection">
              <Card>
                <div style={{ display: "flex", flexDirection: "column", gap: space[5] }}>
                  <div>
                    <h2 style={text("cardTitle")}>{reflectionQuestion}</h2>
                    <p style={text("caption", "ink2", { marginTop: space[1] })}>One tap is enough. Only you see this.</p>
                  </div>
                  <div role="group" aria-label={reflectionQuestion} style={{ display: "flex", flexWrap: "wrap", gap: space[3] }}>
                    {REFLECTION_CHOICES.map((choice) => (
                      <Button
                        key={choice.value}
                        kind="soft"
                        label={choice.label}
                        pressed={day.reflection === choice.value}
                        onPress={() => pickReflection(choice.value)}
                      />
                    ))}
                  </div>
                  {day.reflection ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: space[2], alignItems: "flex-start" }}>
                      {day.reflectionNote ? (
                        <p style={text("secondary", "ink3", { whiteSpace: "pre-line" })}>{day.reflectionNote}</p>
                      ) : null}
                      <Button
                        kind="text"
                        label={day.reflectionNote ? "Edit note" : "Add a note"}
                        onPress={() => { setSheetError(""); setNoteDraft(day.reflectionNote || ""); setShowNoteEditor(true); }}
                      />
                    </div>
                  ) : null}
                  {reflectError ? <p role="alert" style={text("caption", "caution", { fontWeight: 600 })}>{reflectError}</p> : null}
                </div>
              </Card>
            </div>
          ) : null}

          {/* ── This week ──────────────────────────────────────────────── */}
          <ListGroup>
            <ListRow
              first
              label="This week"
              value={weekValue}
              chevron
              accessibilityLabel={`This week${weekValue ? `, ${weekValue}` : ""}. Show it`}
              onPress={showThisWeek}
            />
          </ListGroup>
        </>
      )}

      {/* ── Reflection note ─────────────────────────────────────────────── */}
      {showNoteEditor ? (
        <Sheet
          visible
          title="Note"
          onCancel={() => setShowNoteEditor(false)}
          onSave={() => saveReflectionNote()}
          canSave={noteDraft.length <= REFLECTION_NOTE_MAX}
          busy={busy === "note"}
          error={sheetError}
        >
          <ListGroup>
            <FieldRow id="reflection-note" label="Note (optional)" first>
              <textarea
                id="reflection-note"
                aria-label="Note (optional)"
                rows={3}
                maxLength={REFLECTION_NOTE_MAX}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="What made it lighter or heavier?"
                style={{ ...inputStyle, padding: space[5], resize: "none" }}
              />
              {noteDraft.length >= REFLECTION_COUNTER_FROM ? (
                <p aria-live="polite" style={text("caption", "ink2", { textAlign: "right" })}>{noteDraft.length}/{REFLECTION_NOTE_MAX}</p>
              ) : null}
            </FieldRow>
          </ListGroup>
          {day?.reflectionNote ? (
            <Button kind="destructive" label="Remove note" onPress={() => saveReflectionNote("")} />
          ) : null}
        </Sheet>
      ) : null}

      <ConfirmDialog
        visible={clearConfirm}
        title="Clear this reflection?"
        message="Your note for this day will be removed too."
        confirmLabel="Clear"
        cancelLabel="Keep"
        destructive
        onCancel={() => setClearConfirm(false)}
        onConfirm={clearReflection}
      />

      {/* ── An entry ────────────────────────────────────────────────────── */}
      {editEntry ? (
        <Sheet
          visible
          title={editEntry.entry.name}
          onCancel={() => setEditEntry(null)}
          onSave={saveEntryCost}
          canSave={parseInt(editEntry.cost) >= 1}
          busy={busy === "entry"}
          error={sheetError}
        >
          <ListGroup>
            <FieldRow id="entry-cost" label="Spoons" first>
              <input
                id="entry-cost"
                aria-label="Spoons"
                type="number"
                min={1}
                value={editEntry.cost}
                onChange={(e) => setEditEntry({ ...editEntry, cost: e.target.value })}
                style={inputStyle}
              />
            </FieldRow>
          </ListGroup>
          <Button kind="destructive" label="Remove from this day" onPress={() => setRemoveConfirm(true)} />
        </Sheet>
      ) : null}

      <ConfirmDialog
        visible={removeConfirm && !!editEntry}
        title={editEntry ? `Remove ${editEntry.entry.name} from this day?` : ""}
        message="It stays in your activities, ready for another day."
        confirmLabel="Remove"
        cancelLabel="Keep"
        destructive
        onCancel={() => setRemoveConfirm(false)}
        onConfirm={() => removeEntry(editEntry.entry.id)}
      />

      {/* ── Add an activity ─────────────────────────────────────────────── */}
      {showAdd ? (
        <Sheet
          visible
          title="Add an activity"
          cancelLabel="Close"
          onCancel={() => setShowAdd(false)}
          onSave={addCustom}
          saveLabel="Save"
          canSave={!!search.trim() && parseInt(customCost) >= 1}
          busy={busy === "custom"}
          error={sheetError || (actsError ? "Couldn't load your activities. Close this and try again." : "")}
        >
          <ListGroup>
            <FieldRow id="activity-search" label="Search or name an activity" first>
              <input
                id="activity-search"
                aria-label="Search or name an activity"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="e.g. Shower"
                style={inputStyle}
              />
            </FieldRow>
          </ListGroup>

          {sortedActivities.length === 0 && !query ? (
            <p style={text("secondary", "ink2")}>No activities yet — add one below.</p>
          ) : null}

          {[["Routine", routineRows], [routineRows.length ? "Your activities" : null, otherRows]].map(([groupLabel, rows]) =>
            rows.length ? (
              <ListGroup key={groupLabel || "all"} label={groupLabel || undefined}>
                {rows.map((act, i) => (
                  <div key={act.id} style={{ display: "flex", alignItems: "center", borderTop: i === 0 ? "none" : `1px solid ${c("line")}` }}>
                    {!editingCosts ? (
                      <>
                        <button
                          type="button"
                          onClick={() => addFromLibrary(act)}
                          disabled={!!busy}
                          aria-label={`Add ${act.name}, ${spoons(act.cost)}`}
                          style={{
                            flex: 1, minWidth: 0, minHeight: size.row, display: "flex", alignItems: "center", gap: space[5],
                            padding: `${space[3]}px ${space[7]}px`, border: "none", background: "none", textAlign: "left",
                            cursor: busy ? "default" : "pointer", font: "inherit",
                          }}
                        >
                          <span style={text("body", "ink", { flex: 1, minWidth: 0 })}>{act.name}</span>
                          <span style={text("secondary", "ink2")}>{busy === `add-${act.id}` ? "Adding…" : spoons(act.cost)}</span>
                        </button>
                        <Button
                          kind="text"
                          label={act.pinned ? "Unpin" : "Pin"}
                          accessibilityLabel={act.pinned ? `Unpin ${act.name} from routine` : `Pin ${act.name} to routine`}
                          onPress={() => togglePin(act)}
                        />
                      </>
                    ) : (
                      <div style={{ flex: 1, display: "flex", alignItems: "center", gap: space[3], padding: `${space[2]}px ${space[7]}px` }}>
                        <span style={text("body", "ink", { flex: 1, minWidth: 0 })}>{act.name}</span>
                        <input
                          type="number"
                          min={1}
                          defaultValue={act.cost}
                          aria-label={`Spoon cost for ${act.name}`}
                          onBlur={(e) => saveActivityCost(act.id, e.target.value)}
                          style={{ ...inputStyle, width: 72, textAlign: "center" }}
                        />
                        <Button kind="text" label="Hide" accessibilityLabel={`Hide ${act.name}`} onPress={() => archiveActivity(act.id)} />
                      </div>
                    )}
                  </div>
                ))}
              </ListGroup>
            ) : null,
          )}

          {activities.length > 0 ? (
            <Button kind="text" label={editingCosts ? "Done editing" : "Edit costs"} onPress={() => setEditingCosts((v) => !v)} />
          ) : null}

          <ListGroup label="Create">
            <FieldRow id="activity-name" label="Activity name" first>
              <input id="activity-name" aria-label="Activity name" type="text" value={search} onChange={(e) => setSearch(e.target.value)} style={inputStyle} />
            </FieldRow>
            <FieldRow id="activity-cost" label="Spoon cost">
              <input id="activity-cost" aria-label="Spoon cost" type="number" min={1} value={customCost} onChange={(e) => setCustomCost(e.target.value)} placeholder="e.g. 2" style={inputStyle} />
            </FieldRow>
          </ListGroup>
          <p style={text("footnote", "ink2")}>Save adds it to this day and keeps it in your activities.</p>
        </Sheet>
      ) : null}

      {/* ── Usual daily budget ──────────────────────────────────────────── */}
      {showBaseline ? (
        <Sheet
          visible
          title="Usual daily budget"
          onCancel={() => setShowBaseline(false)}
          onSave={saveBaseline}
          canSave={!!baselineInput && parseInt(baselineInput) >= 1}
          busy={busy === "baseline"}
          error={sheetError}
        >
          <Card>
            <div style={{ display: "flex", flexDirection: "column", gap: space[3] }}>
              <p style={text("secondary", "ink3")}>
                🥄 Spoon theory is the community&apos;s shorthand for limited daily energy — each activity spends some of today&apos;s spoons.
              </p>
              <p style={text("caption", "ink2")}>
                Examples (yours may differ): Shower 2 · Cooking a meal 2 · Errand 3 · Work meeting 2 · Social visit 3–4
              </p>
              <p style={text("caption", "ink2")}>
                Most people start somewhere around 10–14. Yours is yours — change it anytime.
              </p>
            </div>
          </Card>
          <ListGroup>
            <FieldRow id="spoons-baseline" label="How many spoons is a typical day for you?" first>
              <input
                id="spoons-baseline"
                aria-label="How many spoons is a typical day for you?"
                type="number"
                min={1}
                placeholder="e.g. 12"
                value={baselineInput}
                onChange={(e) => setBaselineInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && saveBaseline()}
                style={inputStyle}
              />
            </FieldRow>
          </ListGroup>
          <p style={text("footnote", "ink2")}>
            Spoon Center will gently adjust your daily budget up or down based on how you feel each day.
          </p>
        </Sheet>
      ) : null}

      {/* ── Budget for this day ─────────────────────────────────────────── */}
      {showBudgetEdit && day ? (
        <Sheet
          visible
          title={isToday ? "Budget for today" : `Budget for ${parseDateStr(selectedDate).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}`}
          onCancel={() => setShowBudgetEdit(false)}
          onSave={saveBudget}
          canSave={!!budgetInput && parseInt(budgetInput) >= 1}
          busy={busy === "budget"}
          error={sheetError}
        >
          <ListGroup>
            <FieldRow id="day-budget" label={isToday ? "Today's spoon budget" : "This day's spoon budget"} first>
              <input
                id="day-budget"
                aria-label={isToday ? "Today's spoon budget" : "This day's spoon budget"}
                type="number"
                min={1}
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && saveBudget()}
                style={inputStyle}
              />
            </FieldRow>
          </ListGroup>
          <p style={text("footnote", "ink2")}>
            Overrides the auto-computed budget for this day only. Future check-ins won&apos;t update it.
          </p>
          <Button kind="text" label="Change your usual budget" onPress={openBaseline} />
        </Sheet>
      ) : null}

      {tips.show && <TipsOverlay screen="spoons" tipsSeen={tips.tipsSeen} onDone={tips.done} />}
    </Screen>
  );
}
