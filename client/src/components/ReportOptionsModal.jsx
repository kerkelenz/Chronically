import { useState } from "react";
import { Sheet, OptionList, ListGroup, Button } from "../ui";
import { InputRow, SwitchRow } from "./FormRows";
import { c, textStyle } from "../theme/applyTheme";
import { space } from "../theme/tokens";
import { localToday } from "../utils/flareHelpers";
import {
  REPORT_SECTIONS, SECTION_KEYS, RANGE_PRESETS, MAX_RANGE_DAYS,
  addDays, isYmd, resolveReportOptions, describeRange,
} from "../utils/reportOptions";
import { loadReportPrefs, saveReportPrefs } from "../utils/reportPrefs";

// the two choices beyond the presets; their dates are never remembered
const RANGE_CHOICES = [
  ...RANGE_PRESETS.map((p) => ({ value: p.key, label: p.label })),
  { value: "since", label: "Since a date…" },
  { value: "custom", label: "Custom dates…" },
];

// Weather and notes live inside the daily health log, so they mean nothing
// without it
const NEEDS_DAILY_LOG = ["weather", "notes"];

/**
 * "Doctor report": the dates and the sections, then Create report. Opens on the
 * remembered choice; the parent remounts it (via `key`) each time it opens so
 * it never shows a half-edited state from last time.
 */
export default function ReportOptionsModal({ open, onClose, onExport }) {
  const today = localToday();
  const earliest = addDays(today, -MAX_RANGE_DAYS);
  const [saved] = useState(loadReportPrefs);
  const [choice, setChoice] = useState(saved.preset);
  const [sinceFrom, setSinceFrom] = useState("");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState(today);
  const [sections, setSections] = useState(() => new Set(saved.sections));

  const preset = RANGE_PRESETS.find((p) => p.key === choice);
  const dates = preset
    ? { from: addDays(today, -preset.days), to: today }
    : choice === "since"
      ? { from: sinceFrom, to: today }
      : { from: customFrom, to: customTo };
  const datesValid = isYmd(dates.from) && isYmd(dates.to);
  const range = datesValid ? resolveReportOptions(dates, today) : null;

  // weather and notes alone, with the daily log off, would export an empty report
  const printable = [...sections].filter((k) => !(NEEDS_DAILY_LOG.includes(k) && !sections.has("dailyLog")));
  const error = printable.length === 0
    ? "Choose at least one section."
    : !isYmd(dates.from)
      ? "Choose a start date."
      : !isYmd(dates.to)
        ? "Choose an end date."
        : "";

  const toggle = (key) => {
    if (NEEDS_DAILY_LOG.includes(key) && !sections.has("dailyLog")) return;
    setSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const reset = () => {
    setChoice(RANGE_PRESETS[0].key);
    setSections(new Set(SECTION_KEYS));
  };

  const handleExport = () => {
    if (error || !range) return;
    saveReportPrefs({ preset: preset ? choice : null, sections: [...sections] });
    onExport({
      from: range.from,
      to: range.to,
      // all on is sent as "all", so the default resolves exactly like {}
      sections: sections.size === SECTION_KEYS.length ? undefined : SECTION_KEYS.filter((k) => sections.has(k)),
    });
  };

  const dateRow = (label, value, onChange, min, first) => (
    <InputRow first={first} label={label} type="date" value={value} min={min} max={today} onChange={(e) => onChange(e.target.value)} />
  );

  return (
    <Sheet
      visible={open}
      title="Doctor report"
      onCancel={onClose}
      onSave={handleExport}
      saveLabel="Create report"
      canSave={!error}
      error={error || undefined}
    >
      <OptionList label="Dates" options={RANGE_CHOICES} value={choice} onChange={setChoice} />
      {choice === "since" ? <ListGroup>{dateRow("From", sinceFrom, setSinceFrom, earliest, true)}</ListGroup> : null}
      {choice === "custom" ? (
        <ListGroup>
          {dateRow("From", customFrom, setCustomFrom, earliest, true)}
          {dateRow("To", customTo, setCustomTo, isYmd(customFrom) ? customFrom : earliest)}
        </ListGroup>
      ) : null}
      <p aria-live="polite" style={{ ...textStyle("footnote"), color: c("ink2"), margin: 0, paddingInline: space[7] }}>
        {range ? describeRange(range) : ""}
      </p>

      <ListGroup label="Include">
        {REPORT_SECTIONS.map((s, i) => (
          <SwitchRow
            key={s.key}
            first={i === 0}
            label={s.label}
            value={sections.has(s.key)}
            disabled={NEEDS_DAILY_LOG.includes(s.key) && !sections.has("dailyLog")}
            onChange={() => toggle(s.key)}
          />
        ))}
      </ListGroup>
      <div><Button kind="text" label="Reset to default" onPress={reset} /></div>
    </Sheet>
  );
}
