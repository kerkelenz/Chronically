import { useState } from "react";
import { Platform, Text } from "react-native";
import { Sheet, Card, ListGroup, SegmentedControl, InputRow } from "./ui";
import api from "../lib/api";
import { track } from "../lib/analytics";
import { useTheme, textStyle } from "../theme/useTheme";

const CATEGORIES = ["Bug", "Suggestion", "Other"].map((c) => ({ value: c, label: c }));

/**
 * A message to the developer. What was typed is kept if the sheet is closed
 * unsent. The web twin is client/src/components/FeedbackSheet.jsx.
 */
export default function FeedbackSheet({ visible, onClose }) {
  const { c, space } = useTheme();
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
      await api.post("/api/feedback", { message, category, platform: Platform.OS });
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
        <Card style={{ gap: space[1] }}>
          <Text accessibilityLiveRegion="polite" style={[textStyle("cardTitle"), { color: c.ink }]}>Thank you — we&apos;ve got it</Text>
          <Text style={[textStyle("secondary"), { color: c.ink2 }]}>We read every message. It helps us make Chronically better.</Text>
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
      <Text style={[textStyle("secondary"), { color: c.ink2, paddingHorizontal: space[2] }]}>
        Something not working, or have an idea? Tell us — it helps us make Chronically better.
      </Text>
      <SegmentedControl label="Category" options={CATEGORIES} value={category} onChange={setCategory} />
      <ListGroup>
        <InputRow
          first
          multiline
          label="Describe what happened"
          placeholder="Describe what happened…"
          value={message}
          onChangeText={setMessage}
        />
      </ListGroup>
    </Sheet>
  );
}
