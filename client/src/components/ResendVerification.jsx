import { useEffect, useState } from "react";
import axios from "axios";
import { WarningGlyph } from "./AuthError";

const COOLDOWN_SECONDS = 60;
const FAILED = "We couldn't send the email just now. Please try again in a minute.";

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// "Send the email again" for an account that hasn't verified yet. Used on the
// log in screen (after the server says to verify) and on the "check your
// email" screen after sign-up. Renders nothing without an email.
function ResendVerification({ email }) {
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

  const send = async () => {
    if (sending || wait > 0) return;
    setSending(true);
    setFailed(false);
    try {
      const res = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/auth/resend-verification`,
        { email: address },
      );
      setMessage(res.data?.message || "If that email needs verification, a new link has been sent.");
      setWait(COOLDOWN_SECONDS - 1);
    } catch (err) {
      setMessage(err.response?.data?.error || FAILED);
      setFailed(true);
    } finally {
      setSending(false);
    }
  };

  const sent = !!message && !failed;
  return (
    <div className="flex flex-col gap-1">
      <p role="status" className="front-text flex">
        {failed && <WarningGlyph />}
        {message || "Didn't get the email? Check spam, or we can send it again."}
      </p>
      <button
        type="button"
        onClick={send}
        disabled={sending || wait > 0}
        // while it waits it is plain text to read, not a link
        className={`front-text self-start py-3 -my-1${sending || wait > 0 ? "" : " underline"}`}
        style={{ minHeight: 44 }}
      >
        {sending ? "Sending…" : sent && wait > 0 ? `Send again in ${clock(wait)}` : "Send the email again"}
      </button>
    </div>
  );
}

export default ResendVerification;
