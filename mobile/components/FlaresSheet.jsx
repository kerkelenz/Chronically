import { useState } from "react";
import { View, Text, TextInput, Pressable, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Sheet, ConfirmDialog, Card, Button, ListGroup, ListRow } from "./ui";
import { useTheme, textStyle } from "../theme/useTheme";
import { formatFlareRange, flareSinceLabel, localToday } from "../theme/flareHelpers";
import api from "../lib/api";

const NOTE_MAX = 280;
const NOTE_COUNTER_FROM = 240;

/**
 * Every flare form in one place, because they are the same three fields in
 * different combinations and the server's validation messages have to surface
 * identically whichever one you came from:
 *
 *  - "start": Started + Note. Nothing opens it now: flares start at the end
 *             of a check-in, or from the list below
 *  - "ease":  the ongoing card's It's eased → Ended
 *  - "edit":  the full editor (Started, Ended, Still going, Note) for one flare
 *  - "list":  Trends → Your flares: the ongoing one, the history, and from it
 *             the full editor and Add a past flare
 *
 * On the shared Sheet: Close while listing, Cancel and Save while a form is
 * open. Every failure, the server's own messages included (the one-ongoing
 * 409), shows in the sheet's error slot and the sheet stays open.
 *
 * The web twin is client/src/components/FlaresModal.jsx.
 */
export default function FlaresSheet({
  visible, onClose, mode = "list", flare = null, flares = [], onChanged,
}) {
  const today = localToday();
  const { c, scheme, space, radius } = useTheme();

  const [view, setView] = useState(mode);
  const [form, setForm] = useState(() => seed(mode, flare, today));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [picker, setPicker] = useState(null); // "start" | "end" on iOS

  const openForm = (nextView, target) => {
    setForm(seed(nextView, target, today));
    setError("");
    setPicker(null);
    setView(nextView);
  };

  const closeAll = () => { setError(""); setPicker(null); onClose?.(); };
  const backToList = () => { setError(""); setPicker(null); setView("list"); };

  // Android opens a modal picker; iOS shows an inline spinner, matching how the
  // appointment sheet already does dates.
  const pickDate = (field) => {
    const current = form[field] ? new Date(`${form[field]}T12:00:00`) : new Date();
    const min = field === "endDate" && form.startDate ? new Date(`${form.startDate}T12:00:00`) : undefined;
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: current,
        mode: "date",
        maximumDate: new Date(`${today}T12:00:00`),
        minimumDate: min,
        onChange: (e, d) => {
          if (e.type !== "set" || !d) return;
          setForm((f) => ({ ...f, [field]: toYmd(d) }));
        },
      });
    } else {
      setPicker((p) => (p === field ? null : field));
    }
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const body = {};
      if (view === "ease") {
        body.endDate = form.endDate;
      } else {
        body.startDate = form.startDate;
        body.note = form.note;
        // "Still going" carries what an empty field cannot: "no end" rather
        // than "not filled in yet"
        if (view !== "start") body.endDate = form.stillGoing ? null : form.endDate;
      }

      if (view === "start" || view === "add") await api.post("/api/flares", body);
      else await api.put(`/api/flares/${form.id}`, body);

      await onChanged?.();
      if (view === "start" || view === "ease") closeAll();
      else backToList();
    } catch (err) {
      setError(err?.response?.data?.error || "Couldn't save that. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!removing || removeBusy) return;
    setRemoveBusy(true);
    try {
      await api.delete(`/api/flares/${removing.id}`);
      await onChanged?.();
      setRemoving(null);
      if (mode === "list") backToList();
      else closeAll();
    } catch {
      setError("Couldn't remove that. Please try again.");
      setRemoving(null);
    } finally {
      setRemoveBusy(false);
    }
  };

  const titles = {
    list: "Your flares",
    start: "Start a flare",
    ease: "Glad it's easing",
    edit: "Edit flare",
    add: "Add a past flare",
  };

  const canSave = view === "ease"
    ? !!form.endDate
    : !!form.startDate && (view === "start" || form.stillGoing || !!form.endDate);

  const dateRow = (field, label, first) => (
    <View key={field}>
      <ListRow
        first={first}
        label={label}
        value={form[field] || "Choose a date"}
        trailing={<Ionicons name="calendar-outline" size={18} color={c.control} />}
        accessibilityLabel={`${label}, ${form[field] || "not set"}`}
        onPress={() => pickDate(field)}
      />
      {picker === field && Platform.OS === "ios" ? (
        <View style={{ alignItems: "center", paddingBottom: space[3] }}>
          <DateTimePicker
            value={form[field] ? new Date(`${form[field]}T12:00:00`) : new Date()}
            mode="date"
            display="spinner"
            themeVariant={scheme}
            maximumDate={new Date(`${today}T12:00:00`)}
            minimumDate={field === "endDate" && form.startDate
              ? new Date(`${form.startDate}T12:00:00`) : undefined}
            onChange={(e, d) => { if (d) setForm((f) => ({ ...f, [field]: toYmd(d) })); }}
          />
          <Button kind="text" label="Done" onPress={() => setPicker(null)} />
        </View>
      ) : null}
    </View>
  );

  const ongoing = flares.find((f) => !f.endDate) || null;
  const past = flares.filter((f) => f.endDate);
  // Remove lives with the history: offered on an edit opened from the list, as before
  const editing = view === "edit" && mode === "list" ? flares.find((f) => f.id === form.id) || null : null;

  let body;
  if (view === "list") {
    body = (
      <>
        {ongoing ? (
          <Card>
            <Text style={[textStyle("cardTitle"), { color: c.ink }]}>{flareSinceLabel(ongoing.startDate, today)}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[3], marginTop: space[5] }}>
              <Button kind="soft" label="It's eased" accessibilityLabel="End this flare" onPress={() => openForm("ease", ongoing)} />
              <Button kind="text" label="Edit" accessibilityLabel="Edit this flare" onPress={() => openForm("edit", ongoing)} />
            </View>
          </Card>
        ) : null}
        {flares.length === 0 ? (
          <Text style={[textStyle("secondary"), { color: c.ink2 }]}>
            When a flare starts, you can mark it here or at the end of a check-in. It&apos;s shaded on your charts.
          </Text>
        ) : null}
        {past.length > 0 ? (
          <ListGroup label="Past flares">
            {past.map((f, i) => (
              <ListRow
                key={f.id}
                first={i === 0}
                label={formatFlareRange(f, today)}
                sublabel={f.note || undefined}
                chevron
                accessibilityLabel={`Edit flare ${formatFlareRange(f, today)}`}
                onPress={() => openForm("edit", f)}
              />
            ))}
          </ListGroup>
        ) : null}
        <Button kind="soft" fill label="Add a past flare" onPress={() => openForm("add", null)} />
      </>
    );
  } else if (view === "ease") {
    body = <ListGroup>{dateRow("endDate", "Ended", true)}</ListGroup>;
  } else {
    body = (
      <>
        {view === "start" ? (
          <Text style={[textStyle("secondary"), { color: c.ink2 }]}>
            Mark the day it began. You can end it whenever it eases.
          </Text>
        ) : null}
        <ListGroup label="Dates">
          {dateRow("startDate", "Started", true)}
          {view !== "start" ? (
            <>
              <Pressable
                onPress={() => setForm((f) => ({ ...f, stillGoing: !f.stillGoing }))}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: !!form.stillGoing }}
                accessibilityLabel="Still going"
                style={{
                  flexDirection: "row", alignItems: "center", gap: space[5], minHeight: 50,
                  paddingHorizontal: space[7], borderTopWidth: 1, borderTopColor: c.line,
                }}
              >
                <Text style={[textStyle("body"), { color: c.ink, flex: 1 }]}>Still going</Text>
                <View
                  style={{
                    width: 24, height: 24, borderRadius: 6, alignItems: "center", justifyContent: "center",
                    borderWidth: form.stillGoing ? 0 : 2, borderColor: c.control,
                    backgroundColor: form.stillGoing ? c.accent : "transparent",
                  }}
                >
                  {form.stillGoing ? <Ionicons name="checkmark" size={16} color={c.onAccent} /> : null}
                </View>
              </Pressable>
              {!form.stillGoing ? dateRow("endDate", "Ended", false) : null}
            </>
          ) : null}
        </ListGroup>

        <ListGroup label="Note">
          <View style={{ padding: space[7] }}>
            <TextInput
              keyboardAppearance={scheme}
              style={[textStyle("body"), {
                color: c.ink, minHeight: 64, textAlignVertical: "top", paddingHorizontal: space[5], paddingVertical: space[3],
                borderRadius: radius.button, borderWidth: 1, borderColor: c.control, backgroundColor: c.bg,
              }]}
              value={form.note}
              onChangeText={(v) => setForm((f) => ({ ...f, note: v }))}
              multiline
              maxLength={NOTE_MAX}
              blurOnSubmit
              returnKeyType="done"
              placeholder="Anything you want to remember about it"
              placeholderTextColor={c.ink2}
              accessibilityLabel="Note"
            />
            {form.note.length >= NOTE_COUNTER_FROM ? (
              <Text style={[textStyle("footnote"), { color: c.ink2, textAlign: "right" }]} accessibilityLiveRegion="polite">
                {form.note.length}/{NOTE_MAX}
              </Text>
            ) : null}
          </View>
        </ListGroup>

        {view === "edit" && editing ? (
          <Button
            kind="destructive"
            label="Remove"
            accessibilityLabel={`Remove flare ${formatFlareRange(editing, today)}`}
            onPress={() => { setError(""); setRemoving(editing); }}
          />
        ) : null}
      </>
    );
  }

  return (
    <Sheet
      visible={visible}
      title={titles[view]}
      cancelLabel={view === "list" ? "Close" : "Cancel"}
      onCancel={view === "list" ? closeAll : mode === "list" ? backToList : closeAll}
      onSave={view === "list" ? undefined : save}
      saveLabel={view === "start" ? "Start" : "Save"}
      canSave={canSave}
      busy={saving}
      error={error || undefined}
    >
      {body}
      {/* inside the sheet, so iOS can stack the two modals */}
      <ConfirmDialog
        visible={!!removing}
        title="Remove this flare?"
        message="This only removes the dates you marked. Your check-ins aren't changed."
        confirmLabel="Remove"
        cancelLabel="Keep"
        destructive
        onCancel={() => setRemoving(null)}
        onConfirm={remove}
      />
    </Sheet>
  );
}

const toYmd = (d) => d.toLocaleDateString("en-CA");

function seed(view, flare, today) {
  if (view === "ease") {
    return {
      id: flare?.id,
      startDate: flare?.startDate || today,
      endDate: today,
      note: flare?.note || "",
      stillGoing: false,
    };
  }
  if (view === "edit" && flare) {
    return {
      id: flare.id,
      startDate: flare.startDate,
      endDate: flare.endDate || today,
      note: flare.note || "",
      stillGoing: !flare.endDate,
    };
  }
  return { id: null, startDate: today, endDate: today, note: "", stillGoing: view === "start" };
}
