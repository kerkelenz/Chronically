import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { useAuth } from "../hooks/useAuth";
import { Screen, LargeTitle, Card, ListGroup, Button, InputRow, SwitchRow, Sheet, ConfirmDialog } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { space } from "../theme/tokens";
import AnnouncementCard from "../components/AnnouncementCard";

const EMPTY_FORM = { id: null, title: "", body: "", publishNow: false, expiresAt: "" };

// Draft → never published. Live → published and not past its expiry.
// Expired → was live, expiry has passed.
const statusOf = (a) => {
  if (!a.publishedAt) return "Draft";
  if (new Date(a.publishedAt) > new Date()) return "Scheduled";
  if (a.expiresAt && new Date(a.expiresAt) <= new Date()) return "Expired";
  return "Live";
};

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";

const text = (name, color, extra) => ({ ...textStyle(name), color: c(color), margin: 0, overflowWrap: "anywhere", ...extra });
const stack = (gap) => ({ display: "flex", flexDirection: "column", gap });

// <input type="datetime-local"> wants local wall time, not an ISO instant
const toLocalInput = (d) => {
  if (!d) return "";
  const dt = new Date(d);
  const pad = (n) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
};

function AdminAnnouncementsPage() {
  const { token } = useAuth();
  const base = import.meta.env.VITE_API_URL;
  const headers = { Authorization: `Bearer ${token}` };

  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${base}/api/admin/announcements`, { headers });
      setAnnouncements(res.data.announcements || []);
      setLoadError("");
    } catch (err) {
      setLoadError(
        err.response?.status === 403
          ? "This account doesn't have admin access."
          : "Could not load announcements.",
      );
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, token]);

  useEffect(() => {
    if (token) load();
  }, [token, load]);

  const openNew = () => {
    setForm(EMPTY_FORM);
    setSaveError("");
    setShowModal(true);
  };

  const openEdit = (a) => {
    setForm({
      id: a.id,
      title: a.title,
      body: a.body,
      // editing never changes publish state on its own — Publish is its own action
      publishNow: false,
      expiresAt: toLocalInput(a.expiresAt),
    });
    setSaveError("");
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.title.trim() || !form.body.trim()) return;
    setSaving(true);
    setSaveError("");
    try {
      const payload = {
        title: form.title.trim(),
        body: form.body.trim(),
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
      };
      // only send publishedAt when creating-and-publishing; omitting the key
      // leaves an existing announcement's publish state exactly as it was
      if (!form.id && form.publishNow) payload.publishedAt = new Date().toISOString();

      if (form.id) {
        await axios.put(`${base}/api/admin/announcements/${form.id}`, payload, { headers });
      } else {
        await axios.post(`${base}/api/admin/announcements`, payload, { headers });
      }
      setShowModal(false);
      await load();
    } catch (err) {
      setSaveError(err.response?.data?.error || "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  // Publishing and unpublishing are explicit, one-click, and never bundled into
  // a save — so nobody makes a wording tweak and accidentally goes live.
  const setPublished = async (a, publish) => {
    setBusyId(a.id);
    try {
      await axios.put(
        `${base}/api/admin/announcements/${a.id}`,
        {
          title: a.title,
          body: a.body,
          publishedAt: publish ? new Date().toISOString() : null,
        },
        { headers },
      );
      await load();
    } catch {
      setLoadError("Could not change publish state.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await axios.delete(`${base}/api/admin/announcements/${confirmDelete.id}`, { headers });
      setConfirmDelete(null);
      await load();
    } catch {
      setDeleteError("Could not delete.");
    } finally {
      setDeleting(false);
    }
  };

  const canSave = form.title.trim().length > 0 && form.body.trim().length > 0;

  const closeForm = () => { if (!saving) setShowModal(false); };

  return (
    <Screen wash>
      <LargeTitle title="Announcements" trailing={<Button label="New" onPress={openNew} />} />
      <p style={text("secondary", "onBg2")}>Updates shown on Today, one at a time.</p>

      {loadError ? <Card><p role="alert" style={text("secondary", "caution", { fontWeight: 600 })}>{loadError}</p></Card> : null}

      {loading ? (
        <Card><p style={text("secondary", "ink2")}>Loading…</p></Card>
      ) : announcements.length === 0 ? (
        <Card><p style={text("secondary", "ink3")}>Nothing yet. Write the first update.</p></Card>
      ) : (
        <ListGroup>
          {announcements.map((a, i) => {
            const status = statusOf(a);
            const publish = status === "Draft" || status === "Expired";
            const action = publish ? "Publish" : "Unpublish";
            return (
              <div
                key={a.id}
                role="group"
                aria-label={a.title}
                style={{
                  display: "flex", flexWrap: "wrap", alignItems: "center", gap: space[3],
                  padding: `${space[5]}px ${space[7]}px`, borderTop: i === 0 ? "none" : `1px solid ${c("line")}`,
                }}
              >
                <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                  <p style={text("bodyStrong", "ink")}>{a.title}</p>
                  <p style={text("caption", "ink2")}>
                    <span style={{ fontWeight: 700 }}>{status}</span>
                    {`${a.publishedAt ? ` · Published ${fmtDate(a.publishedAt)}` : ""} · Read ${a.readCount}`}
                  </p>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center" }}>
                  <Button
                    kind="soft"
                    label={action}
                    accessibilityLabel={`${action} ${a.title}`}
                    disabled={busyId === a.id}
                    onPress={() => setPublished(a, publish)}
                  />
                  <Button kind="text" label="Edit" accessibilityLabel={`Edit ${a.title}`} onPress={() => openEdit(a)} />
                  <Button
                    kind="destructive"
                    label="Delete"
                    accessibilityLabel={`Delete ${a.title}`}
                    onPress={() => { setDeleteError(""); setConfirmDelete(a); }}
                  />
                </div>
              </div>
            );
          })}
        </ListGroup>
      )}

      <Sheet
        visible={showModal}
        title={form.id ? "Edit announcement" : "New announcement"}
        onCancel={closeForm}
        onSave={handleSave}
        saveLabel={form.id ? "Save" : form.publishNow ? "Create & publish" : "Save draft"}
        canSave={canSave}
        busy={saving}
        error={saveError || undefined}
      >
        <p style={text("secondary", "ink2", { paddingInline: space[2] })}>Shown on Today.</p>
        <div style={stack(space[2])}>
          <ListGroup>
            <InputRow
              first
              label="Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              maxLength={120}
              placeholder="Insights have arrived"
            />
            <InputRow
              label="Body"
              multiline
              rows={7}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              maxLength={2000}
              placeholder="Trends can now spot patterns in your own data…"
            />
          </ListGroup>
          <p style={text("footnote", "onBg2", { paddingInline: space[7] })}>
            Write as the app does: plain, warm, brief. No first person, no urgency, no pressure.
          </p>
        </div>
        <div style={stack(space[2])}>
          <ListGroup>
            <InputRow
              first
              label="Expires (optional)"
              type="datetime-local"
              value={form.expiresAt}
              onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
            />
          </ListGroup>
          <p style={text("footnote", "onBg2", { paddingInline: space[7] })}>Leave empty to show until dismissed.</p>
        </div>
        {!form.id ? (
          <ListGroup>
            <SwitchRow first label="Publish immediately" value={form.publishNow} onChange={(v) => setForm({ ...form, publishNow: v })} />
          </ListGroup>
        ) : null}

        {/* Live preview — the same component Today renders, so what's here is
            exactly what users will see */}
        <div style={stack(space[2])}>
          <p style={text("overline", "onBg2", { paddingInline: space[7] })}>Preview</p>
          <AnnouncementCard
            preview
            announcement={{
              id: "preview",
              title: form.title.trim() || "Your title",
              body: form.body.trim() || "The update will appear here.",
            }}
          />
        </div>
      </Sheet>

      <ConfirmDialog
        visible={!!confirmDelete}
        title="Delete this announcement?"
        message={
          confirmDelete
            ? `"${confirmDelete.title}" and its ${confirmDelete.readCount} dismissal${confirmDelete.readCount === 1 ? "" : "s"} will be removed. This can't be undone.`
            : ""
        }
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirmDelete(null)}
        onConfirm={handleDelete}
        busy={deleting}
        busyLabel="Deleting…"
        error={deleteError || undefined}
      />
    </Screen>
  );
}

export default AdminAnnouncementsPage;
