import { useState } from "react";
import { Text, View } from "react-native";
import { Sheet, OptionList, ListGroup, Button } from "./ui";
import { PickerRow, SwitchRow } from "./FormRows";
import { useTheme, textStyle } from "../theme/useTheme";
import { localToday } from "../theme/flareHelpers";
import {
  REPORT_SECTIONS, SECTION_KEYS, RANGE_PRESETS, MAX_RANGE_DAYS,
  addDays, isYmd, resolveReportOptions, describeRange, normalizeReportPrefs,
} from "../theme/reportOptions";
import { saveReportPrefs } from "../lib/reportPrefs";

// the two choices beyond the presets; their dates are never remembered
const RANGE_CHOICES = [
  ...RANGE_PRESETS.map((p) => ({ value: p.key, label: p.label })),
  { value: "since", label: "Since a date…" },
  { value: "custom", label: "Custom dates…" },
];

// Weather and notes live inside the daily health log, so they mean nothing
// without it
const NEEDS_DAILY_LOG = ["weather", "notes"];

const toYmd = (d) => d.toLocaleDateString("en-CA");
const atNoon = (ymd) => new Date(`${ymd}T12:00:00`);

/**
 * "Doctor report": the dates and the sections, then Create report. Opens on the
 * remembered choice (`prefs`, loaded by the screen); the screen remounts it
 * (via `key`) each time it opens so it never shows last time's half-edit.
 * The web twin is client/src/components/ReportOptionsModal.jsx.
 */
export default function ReportOptionsSheet({ visible, onClose, onExport, prefs }) {
  const { c, space } = useTheme();
  const today = localToday();
  const earliest = addDays(today, -MAX_RANGE_DAYS);
  const [saved] = useState(() => normalizeReportPrefs(prefs));
  const [choice, setChoice] = useState(saved.preset);
  const [dates, setDates] = useState({ sinceFrom: "", customFrom: "", customTo: today });
  const [sections, setSections] = useState(() => new Set(saved.sections));
  const [picker, setPicker] = useState(null); // which date field is open on iOS

  const preset = RANGE_PRESETS.find((p) => p.key === choice);
  const span = preset
    ? { from: addDays(today, -preset.days), to: today }
    : choice === "since"
      ? { from: dates.sinceFrom, to: today }
      : { from: dates.customFrom, to: dates.customTo };
  const range = isYmd(span.from) && isYmd(span.to) ? resolveReportOptions(span, today) : null;

  // weather and notes alone, with the daily log off, would export an empty report
  const printable = [...sections].filter((k) => !(NEEDS_DAILY_LOG.includes(k) && !sections.has("dailyLog")));
  const error = printable.length === 0
    ? "Choose at least one section."
    : !isYmd(span.from)
      ? "Choose a start date."
      : !isYmd(span.to)
        ? "Choose an end date."
        : "";

  const choose = (key) => { setChoice(key); setPicker(null); };

  const toggle = (key) => {
    if (NEEDS_DAILY_LOG.includes(key) && !sections.has("dailyLog")) return;
    setSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  const reset = () => {
    choose(RANGE_PRESETS[0].key);
    setSections(new Set(SECTION_KEYS));
  };

  const exportNow = async () => {
    if (error || !range) return;
    await saveReportPrefs({ preset: preset ? choice : null, sections: [...sections] });
    onExport({
      from: range.from,
      to: range.to,
      // all on is sent as "all", so the default resolves exactly like {}
      sections: sections.size === SECTION_KEYS.length ? undefined : SECTION_KEYS.filter((k) => sections.has(k)),
    });
  };

  const minFor = (field) =>
    field === "customTo" && isYmd(dates.customFrom) ? dates.customFrom : earliest;

  const dateRow = (field, label, first) => (
    <PickerRow
      first={first}
      mode="date"
      label={label}
      value={dates[field] ? atNoon(dates[field]) : null}
      display={dates[field]}
      placeholder="Choose a date"
      min={atNoon(minFor(field))}
      max={atNoon(today)}
      open={picker === field}
      onToggle={() => setPicker((p) => (p === field ? null : field))}
      onChange={(d) => setDates((s) => ({ ...s, [field]: toYmd(d) }))}
    />
  );
  const note = [textStyle("footnote"), { color: c.ink2, paddingHorizontal: space[7] }];

  return (
    <Sheet
      visible={visible}
      title="Doctor report"
      onCancel={onClose}
      onSave={exportNow}
      saveLabel="Create report"
      canSave={!error}
      error={error || undefined}
    >
      <OptionList label="Dates" options={RANGE_CHOICES} value={choice} onChange={choose} />
      {choice === "since" ? <ListGroup>{dateRow("sinceFrom", "From", true)}</ListGroup> : null}
      {choice === "custom" ? (
        <ListGroup>
          {dateRow("customFrom", "From", true)}
          {dateRow("customTo", "To")}
        </ListGroup>
      ) : null}
      {range ? <Text style={note} accessibilityLiveRegion="polite">{describeRange(range)}</Text> : null}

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
      <View>
        <Button kind="text" label="Reset to default" onPress={reset} />
        <Text style={note}>Opens your device&apos;s share options — save to Files or send it anywhere.</Text>
      </View>
    </Sheet>
  );
}
