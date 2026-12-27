import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ListGroup, ListRow } from "./ui";
import { ActionRow } from "./FormRows";
import { ApptRow } from "./ApptCards";
import { useTheme, textStyle } from "../theme/useTheme";
import {
  WEEKDAY_INITIALS, appointmentCount, atNoon, formatApptTime, joinParts, monthWeeks, splitAppointments, toDateOnly,
} from "../theme/appointments";

const dayName = (ymd) => atNoon(ymd).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

/**
 * The month, closed until asked for. A dot marks a day with something on it:
 * accent when an appointment is still coming up, grey when they are all past or
 * cancelled. The day's name says how many, and the rows under the grid say
 * what each one is, so the colour is never the only signal.
 * The web twin is client/src/components/ApptCalendar.jsx.
 */
export default function ApptCalendar({ appointments, onOpen, onAdd }) {
  const { c, radius, size, space } = useTheme();
  const today = toDateOnly(new Date());
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [selected, setSelected] = useState(null);

  const byDay = {};
  for (const a of appointments) (byDay[toDateOnly(a.date)] ??= []).push(a);
  const comingDays = new Set(splitAppointments(appointments).upcoming.map((a) => toDateOnly(a.date)));
  const dayAppts = selected ? [...(byDay[selected] ?? [])].sort((a, b) => new Date(a.date) - new Date(b.date)) : [];

  const move = (n) => { setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1)); setSelected(null); };
  const monthLabel = month.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const arrow = (icon, label, n) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => move(n)}
      style={({ pressed }) => ({
        width: size.iconButton, height: size.iconButton, borderRadius: radius.round, alignItems: "center", justifyContent: "center",
        backgroundColor: pressed ? c.accentSoft : c.bg,
      })}
    >
      <Ionicons name={icon} size={18} color={c.ink} />
    </Pressable>
  );

  const cell = (ymd) => {
    const on = ymd === selected;
    const isToday = ymd === today;
    const count = byDay[ymd]?.length ?? 0;
    return (
      <Pressable
        key={ymd}
        accessibilityRole="button"
        accessibilityLabel={`${dayName(ymd)}, ${appointmentCount(count)}`}
        accessibilityState={{ selected: on }}
        onPress={() => setSelected(on ? null : ymd)}
        style={({ pressed }) => ({
          flex: 1, minHeight: size.touch, alignItems: "center", justifyContent: "center", gap: 3, borderRadius: radius.segment,
          backgroundColor: on ? c.accentSoft : pressed ? c.bg : "transparent",
        })}
      >
        <Text style={[textStyle("secondary"), { color: isToday ? c.accent : c.ink, fontWeight: isToday || on ? "700" : "400" }]}>
          {Number(ymd.slice(8))}
        </Text>
        <View
          testID={count ? `dot-${ymd}` : undefined}
          style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: !count ? "transparent" : comingDays.has(ymd) ? c.accent : c.control }}
        />
      </Pressable>
    );
  };

  return (
    <ListGroup>
      <ListRow first label="Calendar" value={monthLabel} chevron expanded={open} onPress={() => setOpen((v) => !v)} />
      {open ? (
        <>
          <View style={{ paddingHorizontal: space[5], paddingBottom: space[5], gap: space[1] }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[3], paddingLeft: space[2], marginBottom: space[1] }}>
              <Text accessibilityRole="header" style={[textStyle("cardTitle"), { color: c.ink, flex: 1 }]}>{monthLabel}</Text>
              {arrow("chevron-back", "Previous month", -1)}
              {arrow("chevron-forward", "Next month", 1)}
            </View>
            <View style={{ flexDirection: "row" }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              {WEEKDAY_INITIALS.map((w, i) => (
                <Text key={i} style={[textStyle("footnote"), { color: c.ink2, fontWeight: "600", flex: 1, textAlign: "center" }]}>{w}</Text>
              ))}
            </View>
            {monthWeeks(month.getFullYear(), month.getMonth()).map((week, w) => (
              <View key={w} style={{ flexDirection: "row" }}>
                {week.map((ymd, i) => (ymd ? cell(ymd) : <View key={`pad-${i}`} style={{ flex: 1 }} />))}
              </View>
            ))}
          </View>
          {selected ? (
            <View style={{ borderTopWidth: 1, borderTopColor: c.line }}>
              <Text style={[textStyle("caption"), { color: c.ink2, fontWeight: "600", paddingHorizontal: space[7], paddingTop: space[5] }]}>
                {dayAppts.length ? dayName(selected) : `${dayName(selected)}: no appointments`}
              </Text>
              {dayAppts.map((a, i) => (
                <ApptRow
                  key={a.id}
                  first={i === 0}
                  appt={a}
                  past={!comingDays.has(selected) || a.status !== "upcoming"}
                  sublabel={joinParts(a.specialty, formatApptTime(a.date))}
                  value={a.status === "cancelled" ? "Cancelled" : a.status === "completed" ? "Completed" : undefined}
                  onPress={() => onOpen(a)}
                />
              ))}
              <ActionRow first={dayAppts.length === 0} label="Add an appointment on this day" onPress={() => onAdd(selected)} />
            </View>
          ) : null}
        </>
      ) : null}
    </ListGroup>
  );
}
