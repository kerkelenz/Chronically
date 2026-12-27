import { useState } from "react";
import axios from "axios";
import { Sheet, Card, ListGroup, SegmentedControl, InputRow } from "../ui";
import { track } from "../lib/analytics";
import { c, textStyle } from "../theme/applyTheme";
import { space } from "../theme/tokens";

const CATEGORIES = ["Bug", "Suggestion", "Other"].map((name) => ({ value: name, label: name }));

/**
 * A message to the developer. What was typed is kept if the sheet is closed
 * unsent. The mobile twin is mobile/components/FeedbackSheet.jsx.
 */
export default function FeedbackSheet({ visible, token, onClose }) {
  const [category, setCategory] = useState("Bug");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  // every opening starts on the form, whatever the last one ended on
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) { setSent(false); setError(""); }
  }

  const close = () => { if (!sending) onClose(); };

  const send = async () => {
    if (sending) return;
    if (!message.trim()) { setError("Please describe the problem."); return; }
    setSending(true);
    setError("");
    try {
      await axios.post(
        `${import.meta.env.VITE_API_URL}/api/feedback`,
        { message, category, platform: "web" },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      track("feedback_sent", { category });
      setSent(true);
      setMessage("");
    } catch (e) {
      console.error("Feedback send failed:", e);
      setError("Couldn't send just now — please try again.");
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <Sheet visible={visible} title="Send feedback" cancelLabel="Close" onCancel={onClose}>
        <Card>
          <p role="status" style={{ ...textStyle("cardTitle"), color: c("ink"), margin: 0 }}>Thank you — we&apos;ve got it</p>
          <p style={{ ...textStyle("secondary"), color: c("ink2"), margin: 0, marginTop: space[1] }}>We read every message. It helps us make Chronically better.</p>
        </Card>
      </Sheet>
    );
  }

  return (
    <Sheet
      visible={visible}
      title="Send feedback"
      saveLabel="Send"
      busyLabel="Sending…"
      onCancel={close}
      onSave={send}
      busy={sending}
      error={error || undefined}
    >
      <p style={{ ...textStyle("secondary"), color: c("ink2"), margin: 0, paddingInline: space[2] }}>
        Something not working, or have an idea? Tell us — it helps us make Chronically better.
      </p>
      <SegmentedControl label="Category" options={CATEGORIES} value={category} onChange={setCategory} />
      <ListGroup>
        <InputRow
          first
          multiline
          label="Describe what happened"
          placeholder="Describe what happened…"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </ListGroup>
    </Sheet>
  );
}
