import { useState } from "react";
import { ListGroup, ListRow } from "../ui";
import { Chevron } from "../ui/ListRow";
import { ActionRow } from "./FormRows";
import { ApptRow } from "./ApptCards";
import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";
import {
  WEEKDAY_INITIALS, appointmentCount, atNoon, formatApptTime, joinParts, monthWeeks, splitAppointments, toDateOnly,
} from "../lib/appointments";

const text = (name, color, extra) => ({ ...textStyle(name), color: c(color), margin: 0, ...extra });
const week = { display: "grid", gridTemplateColumns: "repeat(7, 1fr)" };
const dayName = (ymd) => atNoon(ymd).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

/**
 * The month, closed until asked for. A dot marks a day with something on it:
 * accent when an appointment is still coming up, grey when they are all past or
 * cancelled. The day's name says how many, and the rows under the grid say
 * what each one is, so the colour is never the only signal.
 * The mobile twin is mobile/components/ApptCalendar.jsx.
 */
export default function ApptCalendar({ appointments, onOpen, onAdd }) {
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

  const arrow = (label, n) => (
    <button
      type="button"
      aria-label={label}
      onClick={() => move(n)}
      style={{
        width: size.iconButton, height: size.iconButton, borderRadius: radius.round, border: "none", background: c("bg"),
        cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center",
        transform: n < 0 ? "rotate(180deg)" : undefined,
      }}
    >
      <Chevron />
    </button>
  );

  const cell = (ymd) => {
    const on = ymd === selected;
    const isToday = ymd === today;
    const count = byDay[ymd]?.length ?? 0;
    return (
      <button
        key={ymd}
        type="button"
        aria-label={`${dayName(ymd)}, ${appointmentCount(count)}`}
        aria-pressed={on}
        onClick={() => setSelected(on ? null : ymd)}
        style={{
          minHeight: size.touch, padding: 0, border: "none", borderRadius: radius.segment, cursor: "pointer", fontFamily: "inherit",
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3,
          background: on ? c("accentSoft") : "transparent",
        }}
      >
        <span style={text("secondary", isToday ? "accent" : "ink", { fontWeight: isToday || on ? 700 : 400 })}>{Number(ymd.slice(8))}</span>
        <span
          data-testid={count ? `dot-${ymd}` : undefined}
          style={{ width: 4, height: 4, borderRadius: 2, background: !count ? "transparent" : comingDays.has(ymd) ? c("accent") : c("control") }}
        />
      </button>
    );
  };

  return (
    <ListGroup>
      <ListRow first label="Calendar" value={monthLabel} chevron expanded={open} onPress={() => setOpen((v) => !v)} />
      {open ? (
        <>
          <div style={{ padding: `0 ${space[5]}px ${space[5]}px` }}>
            <div style={{ display: "flex", alignItems: "center", gap: space[3], paddingLeft: space[2], marginBottom: space[2] }}>
              <h3 style={text("cardTitle", "ink", { flex: 1 })}>{monthLabel}</h3>
              {arrow("Previous month", -1)}
              {arrow("Next month", 1)}
            </div>
            <div aria-hidden="true" style={week}>
              {WEEKDAY_INITIALS.map((w, i) => <span key={i} style={text("footnote", "ink2", { fontWeight: 600, textAlign: "center" })}>{w}</span>)}
            </div>
            {monthWeeks(month.getFullYear(), month.getMonth()).map((days, w) => (
              <div key={w} style={week}>{days.map((ymd, i) => (ymd ? cell(ymd) : <span key={`pad-${i}`} />))}</div>
            ))}
          </div>
          {selected ? (
            <div style={{ borderTop: `1px solid ${c("line")}` }}>
              <p style={text("caption", "ink2", { fontWeight: 600, padding: `${space[5]}px ${space[7]}px 0` })}>
                {dayAppts.length ? dayName(selected) : `${dayName(selected)}: no appointments`}
              </p>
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
            </div>
          ) : null}
        </>
      ) : null}
    </ListGroup>
  );
}
