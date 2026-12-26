import { useState } from "react";
import { Sheet, ListGroup, Card, SegmentedControl, OptionList, Chip, Button } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";
import { formatTime } from "../utils/medicationHelpers";

// The add/edit form on the new Sheet: the same fields, validation and request as
// before, grouped into labelled rows. Saving is the page's own handler.

const MED_TYPES = [
  { value: "pill", label: "Pill" },
  { value: "injection", label: "Injection" },
  { value: "infusion", label: "Infusion" },
  { value: "supplement", label: "Supplement" },
  { value: "sublingual", label: "Sublingual" },
  { value: "topical", label: "Topical" },
  { value: "patch", label: "Patch" },
  { value: "gummy", label: "Gummy" },
  { value: "drops", label: "Drops" },
];

// the scheduled patterns; "as needed" is the other side of "How it's taken"
const PATTERN_OPTIONS = [
  { value: "daily", label: "Every day" },
  { value: "specific_days", label: "Specific days" },
  { value: "every_n_days", label: "Every N days" },
  { value: "monthly", label: "Monthly" },
];

// display Mon-first; stored ints stay 0=Sun … 6=Sat
const DAY_CHIPS = [
  { d: 1, label: "Mon", name: "Monday" },
  { d: 2, label: "Tue", name: "Tuesday" },
  { d: 3, label: "Wed", name: "Wednesday" },
  { d: 4, label: "Thu", name: "Thursday" },
  { d: 5, label: "Fri", name: "Friday" },
  { d: 6, label: "Sat", name: "Saturday" },
  { d: 0, label: "Sun", name: "Sunday" },
];

const MAX_TIMES = 4;

const fieldStyle = {
  width: "100%",
  boxSizing: "border-box",
  minHeight: size.touch,
  padding: `0 ${space[5]}px`,
  borderRadius: radius.button,
  border: `1px solid ${c("line")}`,
  background: c("bg"),
  color: c("ink"),
  fontSize: 16,
  fontFamily: "inherit",
};
const labelStyle = { ...textStyle("caption"), color: c("ink2"), display: "block", marginBottom: space[2] };
const help = { ...textStyle("footnote"), color: c("ink2"), margin: `${space[2]}px 0 0` };

const rowStyle = (first) => ({ padding: `${space[5]}px ${space[7]}px`, borderTop: first ? "none" : `1px solid ${c("line")}` });

/** A row inside a ListGroup: a hairline above, unless first. */
function FieldRow({ first, children, hint }) {
  return (
    <div style={rowStyle(first)}>
      {children}
      {hint ? <p style={help}>{hint}</p> : null}
    </div>
  );
}

/** A labelled input row; the label wraps the input, so it is the input's name. */
function InputField({ label, first, hint, after, ...input }) {
  return (
    <FieldRow first={first} hint={hint}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: space[3] }}>
        <label style={{ flex: 1, minWidth: 0 }}>
          <span style={labelStyle}>{label}</span>
          <input {...input} style={fieldStyle} />
        </label>
        {after ?? null}
      </div>
    </FieldRow>
  );
}

function SelectField({ label, first, options, ...select }) {
  return (
    <FieldRow first={first}>
      <label>
        <span style={labelStyle}>{label}</span>
        <select {...select} style={fieldStyle}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
    </FieldRow>
  );
}

function TextAreaField({ label, first, ...area }) {
  return (
    <FieldRow first={first}>
      <label>
        <span style={labelStyle}>{label}</span>
        <textarea {...area} style={{ ...fieldStyle, padding: `${space[3]}px ${space[5]}px`, resize: "vertical" }} />
      </label>
    </FieldRow>
  );
}

/** A switch row: the whole row toggles; a checkbox with role="switch" underneath. */
function SwitchRow({ label, checked, onChange, first }) {
  return (
    <label
      style={{
        display: "flex", alignItems: "center", gap: space[5], minHeight: size.row,
        padding: `${space[3]}px ${space[7]}px`, borderTop: first ? "none" : `1px solid ${c("line")}`, cursor: "pointer",
      }}
    >
      <span style={{ ...textStyle("body"), color: c("ink"), flex: 1 }}>{label}</span>
      <input type="checkbox" role="switch" className="ui-visually-hidden" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden="true"
        style={{
          width: 51, height: 31, borderRadius: 16, flexShrink: 0, position: "relative",
          background: checked ? c("accent") : c("track"), transition: "background 150ms",
        }}
      >
        <span
          style={{
            position: "absolute", top: 2, left: checked ? 22 : 2, width: 27, height: 27, borderRadius: 14,
            background: c("card"), transition: "left 150ms",
          }}
        />
      </span>
    </label>
  );
}

// "about a week" at the default, otherwise the days, singular when one (as on mobile)
function reminderSentence(days) {
  if (days === 7) return "You'll get one reminder when about a week is left.";
  return `You'll get one reminder when about ${days} ${days === 1 ? "day is" : "days are"} left.`;
}

export default function MedFormSheet({ form, setForm, onSave, onClose, saving, error }) {
  // open already when the medication is being tracked, so an existing count is
  // visible rather than hidden behind a switch that reads "off"
  const [supplyOpen, setSupplyOpen] = useState(form.supplyCount !== "");
  // where "On a schedule" goes back to after a look at "As needed"
  const [lastScheduled, setLastScheduled] = useState(form.pattern === "as_needed" ? "daily" : form.pattern);
  const isPrnForm = form.pattern === "as_needed";
  const showStartDate = form.pattern === "every_n_days" || form.pattern === "monthly";
  const needsDays = form.pattern === "specific_days" && form.daysOfWeek.length === 0;
  const canSave = !!form.name.trim() && !needsDays;

  const setPattern = (key) => {
    let times = form.scheduledTimes;
    if (key === "as_needed") times = [];
    else if (times.length === 0) times = ["08:00"];
    if (key !== "as_needed") setLastScheduled(key);
    setForm({ ...form, pattern: key, scheduledTimes: times });
  };

  const toggleDay = (d) => {
    const days = form.daysOfWeek.includes(d) ? form.daysOfWeek.filter((x) => x !== d) : [...form.daysOfWeek, d];
    setForm({ ...form, daysOfWeek: days });
  };

  // turning supply off clears the count, which is how a medication stops being
  // tracked (the same request clearing the field used to send)
  const setTracking = (on) => {
    setSupplyOpen(on);
    if (!on && form.supplyCount !== "") setForm({ ...form, supplyCount: "", supplyDirty: true });
  };

  return (
    <Sheet
      visible
      title={form.id ? "Edit medication" : "Add medication"}
      onCancel={onClose}
      onSave={onSave}
      busy={saving}
      canSave={canSave}
      error={error}
    >
      <ListGroup>
        <InputField label="Name" first type="text" value={form.name} placeholder="e.g. Baclofen"
          onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <SelectField label="Form" options={MED_TYPES} value={form.type}
          onChange={(e) => setForm({ ...form, type: e.target.value })} />
        <InputField label="Strength (optional)" type="text" value={form.dosage} placeholder="e.g. 20mg"
          onChange={(e) => setForm({ ...form, dosage: e.target.value })} />
        <InputField label="Each dose" type="number" min={0.5} max={50} step={0.5} value={form.unitsPerDose}
          onChange={(e) => setForm({ ...form, unitsPerDose: e.target.value })} />
      </ListGroup>

      <SegmentedControl
        label="How it's taken"
        options={[{ value: "scheduled", label: "On a schedule" }, { value: "as_needed", label: "As needed" }]}
        value={isPrnForm ? "as_needed" : "scheduled"}
        onChange={(v) => setPattern(v === "as_needed" ? "as_needed" : lastScheduled)}
      />

      {isPrnForm ? (
        <Card>
          <p style={{ ...textStyle("secondary"), color: c("ink3"), margin: 0 }}>
            No schedule and no reminders. Log a dose whenever you take one, and afterwards you can note whether it helped.
          </p>
        </Card>
      ) : (
        <>
          <OptionList label="Schedule" options={PATTERN_OPTIONS} value={form.pattern} onChange={setPattern} />

          {form.pattern === "specific_days" || form.type === "patch" || form.pattern === "every_n_days" || showStartDate ? (
            <ListGroup>
              {form.pattern === "specific_days" ? (
                <FieldRow first>
                  <p style={labelStyle}>Which days?</p>
                  <div role="group" aria-label="Which days?" style={{ display: "flex", flexWrap: "wrap", gap: space[2] }}>
                    {DAY_CHIPS.map(({ d, label, name }) => (
                      <Chip key={d} variant="outline" label={label} accessibilityLabel={name}
                        selected={form.daysOfWeek.includes(d)} onPress={() => toggleDay(d)} />
                    ))}
                  </div>
                  {needsDays ? <p style={help}>Pick at least one day.</p> : null}
                </FieldRow>
              ) : null}
              {form.pattern === "every_n_days" ? (
                <InputField label="Every how many days?" first type="number" min={1} max={90} value={form.intervalDays}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    if (!isNaN(n)) setForm({ ...form, intervalDays: Math.min(90, Math.max(1, n)) });
                  }} />
              ) : null}
              {showStartDate ? (
                <InputField first={form.pattern === "monthly"} type="date" value={form.startDate}
                  label={form.pattern === "monthly" ? "Starts on (sets the day of the month)" : "Starting from"}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
              ) : null}
              {form.type === "patch" ? (
                <InputField label="Remove after how many hours?" first={form.pattern === "daily"}
                  hint="We'll remind you this long after you log the patch on."
                  type="number" min={1} max={168} value={form.removalOffsetHours}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    if (!isNaN(n)) setForm({ ...form, removalOffsetHours: Math.min(168, Math.max(1, n)) });
                  }} />
              ) : null}
            </ListGroup>
          ) : null}

          <ListGroup label="Times">
            {form.scheduledTimes.map((t, i) => (
              <InputField key={i} label={`Dose time ${i + 1}`} first={i === 0} type="time" value={t || "08:00"}
                onChange={(e) => {
                  const times = [...form.scheduledTimes];
                  times[i] = e.target.value;
                  setForm({ ...form, scheduledTimes: times });
                }}
                after={
                  <button type="button" aria-label={`Remove ${formatTime(t || "08:00")}`}
                    onClick={() => setForm({ ...form, scheduledTimes: form.scheduledTimes.filter((_, idx) => idx !== i) })}
                    style={{ width: size.touch, height: size.touch, flexShrink: 0, border: "none", borderRadius: radius.round, background: c("accentSoft"), color: c("accentSoftInk"), cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                      <path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    </svg>
                  </button>
                }
              />
            ))}
            {form.scheduledTimes.length < MAX_TIMES ? (
              <div style={{ padding: `${space[1]}px ${space[5]}px`, borderTop: form.scheduledTimes.length ? `1px solid ${c("line")}` : "none" }}>
                <Button kind="text" label="Add a time"
                  onPress={() => setForm({ ...form, scheduledTimes: [...form.scheduledTimes, "08:00"] })} />
              </div>
            ) : null}
          </ListGroup>
          <p style={{ ...help, marginTop: -space[3], paddingInline: space[7] }}>Optional — leave empty for anytime.</p>
        </>
      )}

      <ListGroup label="Supply">
        <SwitchRow label="Track supply" checked={supplyOpen} onChange={setTracking} first />
        {supplyOpen ? (
          <>
            <InputField label="How many on hand" hint="Pills, patches, pens — whatever you count by."
              type="number" min={0} max={9999} value={form.supplyCount} placeholder="e.g. 60"
              onChange={(e) => setForm({ ...form, supplyCount: e.target.value, supplyDirty: true })} />
            {isPrnForm ? null : (
              <>
                <SwitchRow label="Remind me before I run out" checked={form.remindRefill}
                  onChange={(on) => setForm({ ...form, remindRefill: on })} />
                {form.remindRefill ? (
                  <InputField label="Days left before reminding" type="number" min={1} max={60} value={form.refillReminderDays}
                    // 1 to 60, as on mobile; empty while typing falls back to 7 on save
                    onChange={(e) => {
                      const n = parseInt(e.target.value, 10);
                      setForm({ ...form, refillReminderDays: e.target.value === "" || isNaN(n) ? "" : String(Math.min(60, Math.max(1, n))) });
                    }} />
                ) : null}
              </>
            )}
          </>
        ) : null}
      </ListGroup>
      {supplyOpen && (isPrnForm || form.remindRefill) ? (
        <p style={{ ...help, marginTop: -space[3], paddingInline: space[7] }}>
          {isPrnForm
            ? "As-needed medications show a count, without an estimate."
            : reminderSentence(Number(form.refillReminderDays) || 7)}
        </p>
      ) : null}

      <ListGroup>
        <TextAreaField label="Notes (optional)" first rows={3} value={form.notes} placeholder="Any notes…"
          onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </ListGroup>
    </Sheet>
  );
}
