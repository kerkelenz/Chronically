import { Card, Button } from "../ui";
import { Chevron } from "../ui/ListRow";
import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";
import {
  formatApptLongDate, formatApptShortDate, formatApptTime, howSoon, joinParts, weekdayName,
} from "../lib/appointments";

// How one appointment looks on the Visits page: the next one as a card, any
// other as a row. The mobile twin is mobile/components/ApptCards.jsx.

const text = (name, color, extra) => ({ ...textStyle(name), color: c(color), margin: 0, ...extra });
const plainButton = { background: "none", border: "none", font: "inherit", textAlign: "left", width: "100%", cursor: "pointer", boxSizing: "border-box" };

/** The soonest appointment. Its details open it; the buttons get ready for it. */
export function NextApptCard({ appt, onOpen, onPrep, onSummary, summaryBusy, summaryDisabled, error }) {
  const when = `${weekdayName(appt.date)} at ${formatApptTime(appt.date)}`;
  const soon = howSoon(appt.date);
  return (
    <Card>
      <button
        type="button"
        onClick={onOpen}
        aria-label={[soon, appt.doctorName, appt.specialty, `${formatApptLongDate(appt.date)} at ${formatApptTime(appt.date)}`, appt.location].filter(Boolean).join(", ")}
        style={{ ...plainButton, padding: 0, display: "flex", alignItems: "flex-start", gap: space[6] }}
      >
        {/* the date again, as a picture: the label above says it in words */}
        <span
          aria-hidden="true"
          style={{
            width: 58, height: 62, flexShrink: 0, borderRadius: radius.button, background: c("accentSoft"),
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          }}
        >
          <span style={text("overline", "accentSoftInk")}>{weekdayName(appt.date, "short")}</span>
          <span style={{ color: c("accentSoftInk"), fontSize: 24, lineHeight: "28px", fontWeight: 700 }}>{new Date(appt.date).getDate()}</span>
        </span>
        <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", overflowWrap: "anywhere" }}>
          <span style={text("overline", "accent")}>{soon}</span>
          <span style={text("heading", "ink")}>{appt.doctorName}</span>
          <span style={text("secondary", "ink2")}>{joinParts(appt.specialty, when)}</span>
          {appt.location ? <span style={text("secondary", "ink2")}>{appt.location}</span> : null}
        </span>
        <span style={{ alignSelf: "center", display: "inline-flex" }}><Chevron /></span>
      </button>

      {appt.notesBefore ? (
        <div style={{ marginTop: space[6], paddingTop: space[6], borderTop: `1px solid ${c("line")}` }}>
          <p style={text("caption", "ink2", { fontWeight: 700, marginBottom: space[1] })}>What you want to bring up</p>
          <p style={text("secondary", "ink3", { whiteSpace: "pre-wrap", overflowWrap: "anywhere" })}>{appt.notesBefore}</p>
        </div>
      ) : null}

      <div style={{ display: "flex", gap: space[3], marginTop: space[7] }}>
        <div data-tip="appts.prep" style={{ flex: 1 }}>
          <Button
            fill
            label={appt.notesBefore ? "Edit notes" : "Prepare"}
            accessibilityLabel={`${appt.notesBefore ? "Edit notes" : "Prepare"} for ${appt.doctorName}`}
            onPress={onPrep}
          />
        </div>
        <div style={{ flex: 1 }}>
          <Button
            kind="soft"
            fill
            label="Visit summary"
            accessibilityLabel={`Visit summary for ${appt.doctorName}`}
            busy={summaryBusy}
            busyLabel="Preparing…"
            disabled={summaryDisabled}
            onPress={onSummary}
          />
        </div>
      </div>
      {error ? <p role="alert" style={text("caption", "caution", { fontWeight: 600, marginTop: space[5] })}>{error}</p> : null}
    </Card>
  );
}

/** One appointment in a list: its date, who it's with, and one line more. */
export function ApptRow({ appt, first, past = false, sublabel, value, onPress }) {
  const year = new Date(appt.date).getFullYear();
  const day = text("caption", past ? "ink2" : "accentSoftInk", { fontWeight: 700 });
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={[formatApptLongDate(appt.date), appt.doctorName, sublabel, value].filter(Boolean).join(", ")}
      style={{
        ...plainButton, display: "flex", alignItems: "center", gap: space[5], minHeight: size.rowTwoLine,
        padding: `${space[3]}px ${space[7]}px`, borderTop: first ? "none" : `1px solid ${c("line")}`,
      }}
    >
      <span style={{ width: 52, flexShrink: 0, display: "flex", flexDirection: "column" }}>
        <span style={day}>{formatApptShortDate(appt.date)}</span>
        {year !== new Date().getFullYear() ? <span style={day}>{year}</span> : null}
      </span>
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", overflowWrap: "anywhere" }}>
        <span style={text("bodyStrong", "ink")}>{appt.doctorName}</span>
        {sublabel ? (
          <span style={text("caption", "ink2", { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" })}>
            {sublabel}
          </span>
        ) : null}
      </span>
      {value ? <span style={text("secondary", "ink2")}>{value}</span> : null}
      <Chevron />
    </button>
  );
}
