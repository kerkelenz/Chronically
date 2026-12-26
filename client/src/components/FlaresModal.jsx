import { useId, useState } from "react";
import axios from "axios";
import { Sheet, Card, ListGroup, ListRow, Button, ConfirmDialog } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";
import { formatFlareRange, flareSinceLabel, flareCardLabel, localToday } from "../utils/flareHelpers";

const API = import.meta.env.VITE_API_URL;
const NOTE_MAX = 280;
const NOTE_COUNTER_FROM = 240;

const text = (name, color = "ink", extra) => ({ ...textStyle(name), color: c(color), margin: 0, ...extra });

const fieldStyle = {
  width: "100%",
  boxSizing: "border-box",
  minHeight: size.touch,
  padding: `${space[3]}px ${space[5]}px`,
  borderRadius: radius.button,
  border: `1px solid ${c("line")}`,
  background: c("bg"),
  color: c("ink"),
  fontSize: 16,
  colorScheme: "light",
};

/**
 * Every flare form in one place, because they are the same three fields in
 * different combinations and the server's validation messages have to surface
 * identically whichever one you came from:
 *
 *  - "start": Started + Note. Nothing opens it now: flares start at the end
 *             of a check-in, or from the list below
 *  - "ease":  the ongoing card's It's eased  → Ended
 *  - "list":  Trends → Your flares           → the ongoing flare, the history,
 *             and from it the full editor (Started, Ended, Still going, Note)
 *             and Add a past flare
 *
 * Built on the redesign's Sheet: Close (or Cancel) left, Save only while a
 * form is open. Every failure — the server's one-ongoing-flare 409 included —
 * shows in the sheet's error slot, and the sheet stays open.
 *
 * The mobile twin is mobile/components/FlaresSheet.jsx.
 */
export default function FlaresModal({
  open, onClose, mode = "list", flare = null, flares = [], token, onChanged,
}) {
  const today = localToday();
  const hdrs = { Authorization: `Bearer ${token}` };
  const noteId = useId();

  // "list" | "start" | "ease" | "edit" | "add"
  const [view, setView] = useState(mode);
  const [form, setForm] = useState(() => seed(mode, flare, today));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(null);
  const [removeBusy, setRemoveBusy] = useState(false);

  // the sheet is mounted fresh each time it opens, so `mode` only has to seed
  const openForm = (nextView, target) => {
    setForm(seed(nextView, target, today));
    setError("");
    setView(nextView);
  };

  const closeAll = () => { setError(""); onClose?.(); };
  const backToList = () => { setError(""); setView("list"); };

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
        // "Still going" is the only way to say "no end" — an empty date field
        // on its own would be ambiguous with "I haven't filled this in yet"
        if (view !== "start") body.endDate = form.stillGoing ? null : form.endDate;
      }

      if (view === "start" || view === "add") {
        await axios.post(`${API}/api/flares`, body, { headers: hdrs });
      } else {
        await axios.put(`${API}/api/flares/${form.id}`, body, { headers: hdrs });
      }
      await onChanged?.();
      // the dashboard forms are one-shot; the list keeps you where you were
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
    setError("");
    try {
      await axios.delete(`${API}/api/flares/${removing.id}`, { headers: hdrs });
      await onChanged?.();
      setRemoving(null);
      backToList();
    } catch (err) {
      // the confirm steps aside; the sheet says what went wrong
      setRemoving(null);
      setError(err?.response?.data?.error || "Couldn't remove that. Please try again.");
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
  const subtitles = {
    start: "Mark the day it began. You can end it whenever it eases.",
  };

  const canSave = view === "ease"
    ? !!form.endDate
    : !!form.startDate && (view === "start" || form.stillGoing || !!form.endDate);

  const dateField = (id, label, value, onChange, { min, max } = {}) => (
    <label htmlFor={id} style={{ display: "flex", flexDirection: "column", gap: space[2], padding: space[7] }}>
      <span style={text("caption", "ink2")}>{label}</span>
      <input
        id={id}
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
        style={fieldStyle}
      />
    </label>
  );

  const noteField = (
    <ListGroup>
      <label htmlFor={noteId} style={{ display: "flex", flexDirection: "column", gap: space[2], padding: space[7] }}>
        <span style={text("caption", "ink2")}>Note</span>
        <textarea
          id={noteId}
          rows={2}
          maxLength={NOTE_MAX}
          value={form.note}
          onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
          placeholder="Anything you want to remember about it"
          style={{ ...fieldStyle, resize: "none", fontFamily: "inherit" }}
        />
        {form.note.length >= NOTE_COUNTER_FROM && (
          <span style={text("footnote", "ink2", { textAlign: "right" })} aria-live="polite">
            {form.note.length}/{NOTE_MAX}
          </span>
        )}
      </label>
    </ListGroup>
  );

  const ongoing = flares.find((f) => !f.endDate) || null;
  const past = flares.filter((f) => f !== ongoing);
  // Remove lives with the history: offered on an edit opened from the list, as before
  const editing = view === "edit" && mode === "list" ? flares.find((f) => f.id === form.id) || null : null;

  let body;
  if (view === "list") {
    body = (
      <>
        {ongoing ? (
          <section aria-label={flareCardLabel(ongoing.startDate, today)}>
            <Card>
              <p style={text("cardTitle")}>{flareSinceLabel(ongoing.startDate, today)}</p>
              <div style={{ display: "flex", gap: space[3], marginTop: space[5], flexWrap: "wrap" }}>
                <Button kind="soft" label="It's eased" accessibilityLabel="End this flare" onPress={() => openForm("ease", ongoing)} />
                <Button kind="text" label="Edit" accessibilityLabel="Edit this flare" onPress={() => openForm("edit", ongoing)} />
              </div>
            </Card>
          </section>
        ) : null}
        {flares.length === 0 ? (
          <p style={text("secondary", "ink3")}>
            When a flare starts, you can mark it here or at the end of a check-in. I'll shade it on your charts.
          </p>
        ) : past.length > 0 ? (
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
        <Button kind="soft" label="Add a past flare" onPress={() => openForm("add", null)} />
      </>
    );
  } else {
    body = (
      <>
        {subtitles[view] ? <p style={text("secondary", "ink2")}>{subtitles[view]}</p> : null}
        {view === "ease" ? (
          <ListGroup>
            {dateField("flare-end", "Ended", form.endDate,
              (v) => setForm((f) => ({ ...f, endDate: v })),
              { min: form.startDate, max: today })}
          </ListGroup>
        ) : (
          <>
            <ListGroup>
              {dateField("flare-start", "Started", form.startDate,
                (v) => setForm((f) => ({ ...f, startDate: v })), { max: today })}

              {view !== "start" && (
                <>
                  <label
                    htmlFor="flare-still-going"
                    style={{
                      display: "flex", alignItems: "center", gap: space[5], minHeight: size.row,
                      padding: `0 ${space[7]}px`, borderTop: `1px solid ${c("line")}`, cursor: "pointer",
                    }}
                  >
                    <span style={{ ...text("body"), flex: 1 }}>Still going</span>
                    <input
                      id="flare-still-going"
                      type="checkbox"
                      checked={form.stillGoing}
                      onChange={(e) => setForm((f) => ({ ...f, stillGoing: e.target.checked }))}
                      style={{ width: 20, height: 20, accentColor: c("accent"), cursor: "pointer" }}
                    />
                  </label>
                  {!form.stillGoing && (
                    <div style={{ borderTop: `1px solid ${c("line")}` }}>
                      {dateField("flare-end", "Ended", form.endDate,
                        (v) => setForm((f) => ({ ...f, endDate: v })),
                        { min: form.startDate, max: today })}
                    </div>
                  )}
                </>
              )}
            </ListGroup>

            {noteField}
          </>
        )}
        {editing ? (
          <div style={{ alignSelf: "flex-start" }}>
            <Button
              kind="destructive"
              label="Remove"
              accessibilityLabel={`Remove flare ${formatFlareRange(editing, today)}`}
              onPress={() => { setError(""); setRemoving(editing); }}
            />
          </div>
        ) : null}
      </>
    );
  }

  return (
    <>
      <Sheet
        visible={open}
        title={titles[view]}
        cancelLabel={view === "list" ? "Close" : "Cancel"}
        onCancel={view === "list" ? closeAll : mode === "list" ? backToList : closeAll}
        onSave={view === "list" ? undefined : save}
        saveLabel={view === "start" ? "Start" : "Save"}
        canSave={canSave}
        busy={saving}
        error={error}
      >
        {body}
      </Sheet>

      <ConfirmDialog
        visible={!!removing}
        onCancel={() => setRemoving(null)}
        onConfirm={remove}
        title="Remove this flare?"
        message="This only removes the dates you marked. Your check-ins aren't changed."
        confirmLabel="Remove"
        cancelLabel="Keep"
        destructive
      />
    </>
  );
}

// `stillGoing` carries what an empty date field cannot: the difference between
// "this flare has no end" and "I haven't typed the end yet".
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
  // start, add
  return { id: null, startDate: today, endDate: today, note: "", stillGoing: view === "start" };
}
