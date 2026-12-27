import { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { resendVerification } from "../lib/api";
import { WarningGlyph } from "./AuthError";
import { frontText } from "../theme/surfaces";

const COOLDOWN_SECONDS = 60;
const FAILED = "We couldn't send the email just now. Please try again in a minute.";

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// "Send the email again" for an account that hasn't verified yet. Used on the
// log in screen (after the server says to verify) and on the "check your
// email" screen after sign-up. Renders nothing without an email.
export default function ResendVerification({ email }) {
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const address = (email || "").trim().toLowerCase();
  if (!address) return null;

  async function send() {
    if (sending || wait > 0) return;
    setSending(true);
    setFailed(false);
    try {
      const res = await resendVerification(address);
      setMessage(res.data?.message || "If that email needs verification, a new link has been sent.");
      setWait(COOLDOWN_SECONDS - 1);
    } catch (err) {
      setMessage(err.response?.data?.error || FAILED);
      setFailed(true);
    } finally {
      setSending(false);
    }
  }

  const sent = !!message && !failed;
  const disabled = sending || wait > 0;
  return (
    <View style={styles.wrap}>
      <View style={styles.message}>
        {failed && <WarningGlyph />}
        <Text style={styles.text} accessibilityLiveRegion="polite">
          {message || "Didn't get the email? Check spam, or we can send it again."}
        </Text>
      </View>
      <TouchableOpacity
        onPress={send}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        style={styles.button}
        activeOpacity={0.7}
      >
        <Text style={[styles.link, disabled && styles.waiting]}>
          {sending ? "Sending…" : sent && wait > 0 ? `Send again in ${clock(wait)}` : "Send the email again"}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", marginTop: 12 },
  message: { flexDirection: "row", justifyContent: "center" },
  text: { ...frontText.body, textAlign: "center", flexShrink: 1 },
  button: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  // while it waits it is plain text to read, not a link
  waiting: { textDecorationLine: "none" },
  link: frontText.link,
});
