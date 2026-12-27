import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, textStyle, withAlpha } from "../theme/useTheme";
import { SegmentedControl } from "./ui";

// ── Dates (a date is "YYYY-MM-DD", a month "YYYY-MM", a week its Sunday) ──────

export const parseDateStr = (dateStr) => new Date(dateStr + "T12:00:00");

export function shiftDate(dateStr, delta) {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() + delta);
  return d.toLocaleDateString("en-CA");
}

export const monthOf = (dateStr) => dateStr.slice(0, 7);

export function shiftMonth(month, delta) {
  const [year, mon] = month.split("-").map(Number);
  const d = new Date(year, mon - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function formatMonthLabel(month) {
  const [year, mon] = month.split("-").map(Number);
  return new Date(year, mon - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

// Sunday-first, to match the month grid. Never mix the two conventions.
export function weekStartOf(dateStr) {
  return shiftDate(dateStr, -parseDateStr(dateStr).getDay());
}

// "Dec 20 – 26", "Nov 29 – Dec 5", "Dec 28 – Jan 3"
export function formatWeekLabel(startStr) {
  const start = parseDateStr(startStr);
  const end = parseDateStr(shiftDate(startStr, 6));
  const left = start.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const right = start.getMonth() === end.getMonth()
    ? String(end.getDate())
    : end.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${left} \u2013 ${right}`;
}

export function formatFullDate(dateStr) {
  return parseDateStr(dateStr).toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric", year: "numeric",
  });
}

const WEEKDAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"];

export const REFLECTION_WORDS = {
  lighter: "lighter than planned",
  about_right: "about right",
  heavier: "heavier than planned",
};

// the grid a month is drawn on, Sunday-first, padded with nulls so every row is
// full — blank cells are gaps rather than the neighbouring months' days
function buildMonthGrid(month) {
  const [year, mon] = month.split("-").map(Number);
  const lead = new Date(year, mon - 1, 1).getDay();
  const daysInMonth = new Date(year, mon, 0).getDate();
  const cells = Array(lead).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(`${month}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

const spoonsSentence = (summary, isFuture) =>
  `${summary.spent} of ${summary.budget} ${summary.budget === 1 ? "spoon" : "spoons"} ${isFuture ? "planned" : "used"}`;

/**
 * One day: its date, and a bar of spent over budget. The bar carries the
 * amount only, never a judgement: going over fills it, in the same colour.
 * The selected day is filled; today, when not selected, has its number in
 * the accent. A day with a reflection has a small dot; its answer is in the
 * name, not in a colour.
 */
function DayCell({ date, initial, summary, isSelected, isToday, isFuture, onSelect, compact }) {
  const { c, space } = useTheme();
  const planned = !!summary && summary.planned > 0;
  const ratio = planned && summary.budget > 0 ? Math.min(summary.spent / summary.budget, 1) : 0;
  // a future day cannot have been reflected on, so it never shows the dot
  const reflected = !compact && !!summary && summary.reflection != null && !isFuture;

  // the names each view has always used
  const label = compact
    ? `${formatFullDate(date)}${planned ? `: ${spoonsSentence(summary, isFuture)}` : ": nothing planned"}`
    : `${formatFullDate(date)}${planned ? `: ${spoonsSentence(summary, isFuture)}` : ": nothing planned"}${
      reflected ? `. You noted it felt ${REFLECTION_WORDS[summary.reflection]}` : ""}`;

  const ink = isSelected ? c.onAccent : isToday ? c.accent : c.ink;
  const barTrack = isSelected ? withAlpha(c.onAccent, 0.35) : c.track;
  const barFill = isSelected ? c.onAccent : c.accent;
  const barW = compact ? 16 : 22;
  const barH = compact ? 3 : 4;

  return (
    <Pressable
      onPress={() => onSelect(date)}
      // seven to a row: on a 375 phone a day is 43 wide, and this takes in the gaps
      hitSlop={{ left: 1, right: 1 }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isSelected }}
      style={({ pressed }) => ({
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        gap: compact ? 3 : space[1],
        minHeight: compact ? 44 : 72,
        paddingVertical: compact ? space[1] : space[3],
        borderRadius: 12,
        backgroundColor: isSelected ? c.accent : pressed ? c.bg : "transparent",
      })}
    >
      {initial ? (
        <Text style={[textStyle("footnote"), { color: isSelected ? c.onAccent : c.ink2, fontWeight: "600" }]}>{initial}</Text>
      ) : null}
      <Text style={[textStyle(compact ? "secondary" : "cardTitle"), { color: ink, fontWeight: isToday || isSelected ? "700" : compact ? "400" : "700" }]}>
        {Number(date.slice(8))}
      </Text>
      {/* only a day with a plan has a bar: an empty track would read as 0 of 12 */}
      <View style={{ width: barW, height: barH, borderRadius: barH / 2, backgroundColor: planned ? barTrack : "transparent", overflow: "hidden" }}>
        {planned ? <View style={{ width: `${Math.round(ratio * 100)}%`, height: "100%", backgroundColor: barFill }} /> : null}
      </View>
      {reflected ? (
        <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: isSelected ? c.onAccent : c.control }} />
      ) : null}
    </Pressable>
  );
}

function RoundButton({ icon, label, onPress }) {
  const { c, radius, size } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: size.iconButton,
        height: size.iconButton,
        borderRadius: radius.round,
        backgroundColor: pressed ? c.accentSoft : c.bg,
        alignItems: "center",
        justifyContent: "center",
      })}
    >
      <Ionicons name={icon} size={18} color={c.ink} />
    </Pressable>
  );
}

/**
 * The days, a week or a month at a time. Paging never selects or writes
 * anything: the summaries come from read-only endpoints.
 */
export default function SpoonDayPicker({
  mode, onMode, weekStart, weekDays, month, monthDays, selectedDate, today, onSelectDate, onMoveWeek, onMoveMonth,
}) {
  const { c, space } = useTheme();
  const isWeek = mode === "week";
  const label = isWeek ? formatWeekLabel(weekStart) : formatMonthLabel(month);
  const unit = isWeek ? "week" : "month";
  const move = isWeek ? onMoveWeek : onMoveMonth;

  const cellProps = (date) => ({
    date,
    isSelected: date === selectedDate,
    isToday: date === today,
    isFuture: date > today,
    onSelect: onSelectDate,
  });

  return (
    <View style={{ gap: space[5] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
        <Text style={[textStyle("cardTitle"), { color: c.ink, flex: 1 }]} accessibilityRole="header">{label}</Text>
        <RoundButton icon="chevron-back" label={`Previous ${unit}`} onPress={() => move(-1)} />
        <RoundButton icon="chevron-forward" label={`Next ${unit}`} onPress={() => move(1)} />
      </View>
      <SegmentedControl
        label="View"
        options={[{ value: "week", label: "Week" }, { value: "month", label: "Month" }]}
        value={mode}
        onChange={onMode}
      />

      {isWeek ? (
        <View style={{ flexDirection: "row", gap: 2 }}>
          {Array.from({ length: 7 }, (_, i) => shiftDate(weekStart, i)).map((date, i) => (
            <DayCell key={date} initial={WEEKDAY_INITIALS[i]} summary={weekDays?.[date]} {...cellProps(date)} />
          ))}
        </View>
      ) : (
        <View style={{ gap: space[1] }}>
          <View style={{ flexDirection: "row" }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            {WEEKDAY_INITIALS.map((w, i) => (
              <Text key={i} style={[textStyle("footnote"), { color: c.ink2, fontWeight: "600", flex: 1, textAlign: "center" }]}>{w}</Text>
            ))}
          </View>
          {chunk(buildMonthGrid(month), 7).map((row, r) => (
            <View key={r} style={{ flexDirection: "row", gap: 2 }}>
              {row.map((date, i) =>
                date
                  ? <DayCell key={date} compact summary={monthDays?.[date]} {...cellProps(date)} />
                  : <View key={`pad-${r}-${i}`} style={{ flex: 1 }} />,
              )}
            </View>
          ))}
        </View>
      )}
      {isWeek ? (
        <Text style={[textStyle("footnote"), { color: c.ink2 }]}>A dot means you noted how the day felt.</Text>
      ) : null}
    </View>
  );
}

function chunk(list, n) {
  const out = [];
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n));
  return out;
}
