import { useState } from "react";
import { View, Text, TextInput, Pressable, Switch, Platform } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { Sheet, ListGroup, ListRow, OptionList, SegmentedControl, Chip, Card, Button } from "./ui";
import { useTheme, textStyle } from "../theme/useTheme";
import { formatTime, pluralDays } from "../theme/medications";

/**
 * Add or edit a medication, on the redesign's Sheet. Same fields, validation,
 * messages and request as before; the screen owns the form state and the save.
 */

export const TYPE_OPTIONS = ["pill", "injection", "infusion", "supplement", "sublingual", "topical", "patch", "gummy", "drops"];
const typeName = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// "As needed" is the How-it's-taken switch, not one of these
const SCHEDULE_PATTERNS = [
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

export const MAX_TIMES = 4;

function timeStrToDate(timeStr) {
  const d = new Date();
  const [h, m] = (timeStr || "08:00").split(":").map(Number);
  d.setHours(h, m, 0, 0);
  return d;
}
const dateToTimeStr = (date) =>
  `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
const ymdToDate = (ymd) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const formatYmd = (ymd) =>
  ymd ? ymdToDate(ymd).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";

/** A labelled text field as a list row: the label is visible, and is its name. */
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
    borderColor: c.line,
    backgroundColor: c.bg,
    color: c.ink,
    fontSize: 16,
  };
}

export default function MedEditSheet({ visible, form, setForm, onSave, onCancel, saving, saveError }) {
  const { c, space } = useTheme();
  const input = useInputStyle();
  const [editingTimeIndex, setEditingTimeIndex] = useState(null);
  const [editingStartDate, setEditingStartDate] = useState(false);
  const [choosingType, setChoosingType] = useState(false);
  // on already when the medication is being tracked, so an existing count shows
  const [supplyOpen, setSupplyOpen] = useState(form.supplyCount !== "");

  const asNeeded = form.pattern === "as_needed";
  const showStartDate = form.pattern === "every_n_days" || form.pattern === "monthly";
  const needsDays = form.pattern === "specific_days" && form.daysOfWeek.length === 0;
  const canSave = !!form.name.trim() && !needsDays;

  function handlePatternChange(key) {
    let times = form.scheduledTimes;
    if (key === "as_needed") times = [];
    else if (times.length === 0) times = ["08:00"];
    setForm({ ...form, pattern: key, scheduledTimes: times });
    setEditingTimeIndex(null);
    setEditingStartDate(false);
  }

  function toggleDay(d) {
    const days = form.daysOfWeek.includes(d) ? form.daysOfWeek.filter((x) => x !== d) : [...form.daysOfWeek, d];
    setForm({ ...form, daysOfWeek: days });
  }

  function handleTimeChange(event, date) {
    if (Platform.OS === "android") {
      setEditingTimeIndex(null);
      if (event.type === "dismissed" || !date) return;
    } else if (!date) return;
    const newTimes = [...form.scheduledTimes];
    newTimes[editingTimeIndex] = dateToTimeStr(date);
    setForm({ ...form, scheduledTimes: newTimes });
  }

  function handleStartDateChange(event, date) {
    if (Platform.OS === "android") {
      setEditingStartDate(false);
      if (event.type === "dismissed" || !date) return;
    } else if (!date) return;
    setForm({ ...form, startDate: date.toLocaleDateString("en-CA") });
  }

  const addTime = () => {
    if (form.scheduledTimes.length >= MAX_TIMES) return;
    setForm({ ...form, scheduledTimes: [...form.scheduledTimes, "08:00"] });
  };
  const removeTime = (i) => {
    setForm({ ...form, scheduledTimes: form.scheduledTimes.filter((_, idx) => idx !== i) });
    setEditingTimeIndex(null);
  };

  // turning supply off forgets the count, so the medication stops being tracked
  const setTracking = (on) => {
    setSupplyOpen(on);
    if (!on && form.supplyCount !== "") setForm({ ...form, supplyCount: "", supplyDirty: true });
  };

  const reminderDays = Number(form.refillReminderDays) || 7;
  const supplyNote = asNeeded
    ? "As-needed medications show a count, without an estimate."
    : form.remindRefill
      ? reminderDays === 7
        ? "You'll get one reminder when about a week is left."
        : `You'll get one reminder when about ${pluralDays(reminderDays)} ${reminderDays === 1 ? "is" : "are"} left.`
      : null;

  const picker = (props) => (
    <View style={{ paddingHorizontal: space[5], paddingBottom: space[3] }}>
      <DateTimePicker display={Platform.OS === "ios" ? "spinner" : "default"} themeVariant="light" {...props} />
      {Platform.OS === "ios" ? (
        <View style={{ alignItems: "flex-end" }}>
          <Button kind="text" label="Done" onPress={() => { setEditingTimeIndex(null); setEditingStartDate(false); }} />
        </View>
      ) : null}
    </View>
  );

  return (
    <Sheet
      visible={visible}
      title={form.id ? "Edit medication" : "Add medication"}
      onCancel={onCancel}
      onSave={onSave}
      canSave={canSave}
      busy={saving}
      error={saveError || undefined}
    >
      <ListGroup>
        <FieldRow label="Name" first>
          <TextInput
            style={input}
            placeholder="e.g. Baclofen"
            placeholderTextColor={c.ink2}
            accessibilityLabel="Name"
            value={form.name}
            onChangeText={(v) => setForm({ ...form, name: v })}
            returnKeyType="done"
          />
        </FieldRow>
        <ListRow
          label="Form"
          value={typeName(form.type)}
          chevron
          accessibilityLabel={`Form, ${typeName(form.type)}`}
          onPress={() => setChoosingType((v) => !v)}
        />
        {choosingType ? (
          <View style={{ paddingHorizontal: space[5], paddingBottom: space[5] }}>
            <OptionList
              label="Form"
              options={TYPE_OPTIONS.map((t) => ({ value: t, label: typeName(t) }))}
              value={form.type}
              onChange={(t) => { setForm({ ...form, type: t }); setChoosingType(false); }}
            />
          </View>
        ) : null}
        <FieldRow label="Strength (optional)">
          <TextInput
            style={input}
            placeholder="e.g. 20mg"
            placeholderTextColor={c.ink2}
            accessibilityLabel="Strength (optional)"
            value={form.dosage}
            onChangeText={(v) => setForm({ ...form, dosage: v })}
            returnKeyType="done"
          />
        </FieldRow>
        <FieldRow label="Each dose">
          <TextInput
            style={input}
            value={form.unitsPerDose}
            onChangeText={(v) => setForm({ ...form, unitsPerDose: v })}
            keyboardType="decimal-pad"
            accessibilityLabel="Each dose"
          />
        </FieldRow>
        {form.type === "patch" ? (
          <FieldRow label="Remove after how many hours?" hint="We'll remind you this long after you log the patch on.">
            <TextInput
              style={input}
              keyboardType="number-pad"
              value={String(form.removalOffsetHours)}
              accessibilityLabel="Remove after how many hours?"
              onChangeText={(v) => {
                const n = parseInt(v, 10);
                if (!isNaN(n)) setForm({ ...form, removalOffsetHours: Math.min(168, Math.max(1, n)) });
              }}
              returnKeyType="done"
            />
          </FieldRow>
        ) : null}
      </ListGroup>

      <ListGroup label="How it's taken">
        <View style={{ padding: space[5] }}>
          <SegmentedControl
            label="How it's taken"
            options={[{ value: "scheduled", label: "On a schedule" }, { value: "as_needed", label: "As needed" }]}
            value={asNeeded ? "as_needed" : "scheduled"}
            onChange={(v) => {
              if (v === "as_needed" && !asNeeded) handlePatternChange("as_needed");
              if (v === "scheduled" && asNeeded) handlePatternChange("daily");
            }}
          />
        </View>
      </ListGroup>

      {asNeeded ? (
        <Card>
          <Text style={[textStyle("secondary"), { color: c.ink3 }]}>
            No schedule and no reminders. Log a dose whenever you take one, and afterwards you can note whether it helped.
          </Text>
        </Card>
      ) : (
        <>
          <ListGroup label="Schedule">
            <View style={{ padding: space[5], gap: space[5] }}>
              <OptionList
                label="Schedule"
                options={SCHEDULE_PATTERNS}
                value={form.pattern}
                onChange={handlePatternChange}
              />
              {form.pattern === "specific_days" ? (
                <View style={{ gap: space[2] }}>
                  <Text style={[textStyle("caption"), { color: c.ink2, fontWeight: "600" }]}>Which days?</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3] }}>
                    {DAY_CHIPS.map(({ d, label, name }) => (
                      <Chip
                        key={d}
                        variant="outline"
                        label={label}
                        accessibilityLabel={name}
                        selected={form.daysOfWeek.includes(d)}
                        onPress={() => toggleDay(d)}
                      />
                    ))}
                  </View>
                  {needsDays ? (
                    <Text style={[textStyle("footnote"), { color: c.ink2 }]}>Pick at least one day.</Text>
                  ) : null}
                </View>
              ) : null}
            </View>
            {form.pattern === "every_n_days" ? (
              <FieldRow label="Every how many days?">
                <TextInput
                  style={input}
                  keyboardType="number-pad"
                  value={String(form.intervalDays)}
                  accessibilityLabel="Every how many days?"
                  onChangeText={(v) => {
                    const n = parseInt(v, 10);
                    if (!isNaN(n)) setForm({ ...form, intervalDays: Math.min(90, Math.max(1, n)) });
                  }}
                  returnKeyType="done"
                />
              </FieldRow>
            ) : null}
            {showStartDate ? (
              <>
                <ListRow
                  label={form.pattern === "monthly" ? "Starts on (sets the day of the month)" : "Starting from"}
                  value={formatYmd(form.startDate)}
                  chevron
                  onPress={() => { setEditingTimeIndex(null); setEditingStartDate((p) => !p); }}
                />
                {editingStartDate
                  ? picker({ mode: "date", value: form.startDate ? ymdToDate(form.startDate) : new Date(), onChange: handleStartDateChange })
                  : null}
              </>
            ) : null}
          </ListGroup>

          <View style={{ gap: space[2] }}>
            <ListGroup label="Times">
              {form.scheduledTimes.map((t, i) => {
                const label = formatTime(t || "08:00");
                return (
                  <View key={i}>
                    <View style={{ flexDirection: "row", alignItems: "center", borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.line }}>
                      <View style={{ flex: 1 }}>
                        <ListRow
                          first
                          label={label}
                          accessibilityLabel={`Time, ${label}`}
                          onPress={() => { setEditingStartDate(false); setEditingTimeIndex(editingTimeIndex === i ? null : i); }}
                        />
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${label}`}
                        onPress={() => removeTime(i)}
                        style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: space[3] }}
                      >
                        <Ionicons name="close" size={18} color={c.control} />
                      </Pressable>
                    </View>
                    {editingTimeIndex === i
                      ? picker({ mode: "time", value: timeStrToDate(form.scheduledTimes[i] || "08:00"), onChange: handleTimeChange })
                      : null}
                  </View>
                );
              })}
              {form.scheduledTimes.length < MAX_TIMES ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add a time"
                  onPress={addTime}
                  style={{
                    minHeight: 50,
                    justifyContent: "center",
                    paddingHorizontal: space[7],
                    borderTopWidth: form.scheduledTimes.length ? 1 : 0,
                    borderTopColor: c.line,
                  }}
                >
                  <Text style={[textStyle("body"), { color: c.accent, fontWeight: "600" }]}>Add a time</Text>
                </Pressable>
              ) : null}
            </ListGroup>
            <Text style={[textStyle("footnote"), { color: c.ink2, paddingHorizontal: space[7] }]}>
              Optional — leave empty for anytime.
            </Text>
          </View>
        </>
      )}

      <View style={{ gap: space[2] }}>
        <ListGroup label="Supply">
          <View style={{ flexDirection: "row", alignItems: "center", minHeight: 50, paddingHorizontal: space[7], gap: space[5] }}>
            <Text style={[textStyle("body"), { color: c.ink, flex: 1 }]}>Track supply</Text>
            <Switch
              accessibilityLabel="Track supply"
              value={supplyOpen}
              onValueChange={setTracking}
              trackColor={{ true: c.accent, false: c.track }}
            />
          </View>
          {supplyOpen ? (
            <>
              <FieldRow label="How many on hand" hint="Pills, patches, pens — whatever you count by.">
                <TextInput
                  style={input}
                  placeholder="e.g. 60"
                  placeholderTextColor={c.ink2}
                  value={form.supplyCount}
                  onChangeText={(v) => setForm({ ...form, supplyCount: v, supplyDirty: true })}
                  keyboardType="number-pad"
                  accessibilityLabel="How many on hand"
                />
              </FieldRow>
              {!asNeeded ? (
                <>
                  <View style={{ flexDirection: "row", alignItems: "center", minHeight: 50, paddingHorizontal: space[7], gap: space[5], borderTopWidth: 1, borderTopColor: c.line }}>
                    <Text style={[textStyle("body"), { color: c.ink, flex: 1 }]}>Remind me before I run out</Text>
                    <Switch
                      accessibilityLabel="Remind me before I run out"
                      value={!!form.remindRefill}
                      onValueChange={(v) => setForm({ ...form, remindRefill: v })}
                      trackColor={{ true: c.accent, false: c.track }}
                    />
                  </View>
                  {form.remindRefill ? (
                    <FieldRow label="Days left before reminding">
                      <TextInput
                        style={input}
                        value={form.refillReminderDays}
                        // 1 to 60, as on the web; empty while typing falls back to 7 on save
                        onChangeText={(v) => {
                          const n = parseInt(v, 10);
                          setForm({ ...form, refillReminderDays: v === "" || isNaN(n) ? "" : String(Math.min(60, Math.max(1, n))) });
                        }}
                        maxLength={2}
                        keyboardType="number-pad"
                        accessibilityLabel="Days left before reminding"
                      />
                    </FieldRow>
                  ) : null}
                </>
              ) : null}
            </>
          ) : null}
        </ListGroup>
        {supplyOpen && supplyNote ? (
          <Text style={[textStyle("footnote"), { color: c.ink2, paddingHorizontal: space[7] }]}>{supplyNote}</Text>
        ) : null}
      </View>

      <ListGroup>
        <FieldRow label="Notes (optional)" first>
          <TextInput
            style={[input, { minHeight: 88, paddingTop: space[3], textAlignVertical: "top" }]}
            placeholder="Any notes…"
            placeholderTextColor={c.ink2}
            accessibilityLabel="Notes (optional)"
            value={form.notes}
            onChangeText={(v) => setForm({ ...form, notes: v })}
            multiline
            numberOfLines={3}
          />
        </FieldRow>
      </ListGroup>
    </Sheet>
  );
}
