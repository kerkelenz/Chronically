import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../hooks/useAuth";
import { Screen, BackButton, Button, Card } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { space } from "../theme/tokens";

// "12 September 2026" — matches the mobile copy exactly
const formatDate = (iso) => {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const text = (name, color) => ({ ...textStyle(name), color: c(color), margin: 0, overflowWrap: "anywhere" });

/**
 * Every past update. Dismissing the card on Today clears it from Today; this is
 * where it is kept. The mobile twin is mobile/app/whats-new.jsx.
 *
 * Read-only by design — no unread state, no way to re-show a card.
 */
function WhatsNewPage() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const [updates, setUpdates] = useState(null); // null until a load has worked
  const [failed, setFailed] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await axios.get(
        `${import.meta.env.VITE_API_URL}/api/announcements/history`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setUpdates(res.data.announcements || []);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setRetrying(false);
    }
  }, [token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set after the response, not during the effect
    if (token) load();
  }, [token, load]);

  return (
    <Screen wash maxWidth={640}>
      {/* reached from Profile, so the way back is to Profile */}
      <BackButton accessibilityLabel="Back to profile" onPress={() => navigate("/profile")} />
      <h1 style={text("title", "ink")}>What&apos;s new</h1>

      {failed ? (
        <Card style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: space[5] }}>
          <p role="alert" style={text("secondary", "ink3")}>We couldn&apos;t load updates. Check your connection and try again.</p>
          <Button kind="soft" label="Try again" busy={retrying} busyLabel="Loading…" onPress={() => { setRetrying(true); load(); }} />
        </Card>
      ) : updates === null ? (
        <Card><p style={text("secondary", "ink2")}>Loading…</p></Card>
      ) : updates.length === 0 ? (
        <Card><p style={text("secondary", "ink3")}>No updates yet. When something in the app changes, it&apos;s noted here.</p></Card>
      ) : (
        updates.map((a) => (
          <Card key={a.id} style={{ display: "flex", flexDirection: "column", gap: space[1] }}>
            <p style={text("caption", "ink2")}>{formatDate(a.publishedAt)}</p>
            <h2 style={text("cardTitle", "ink")}>{a.title}</h2>
            {/* plain text from the author — pre-line keeps their line breaks
                without ever interpreting the body as markup */}
            <p style={{ ...text("secondary", "ink3"), whiteSpace: "pre-line" }}>{a.body}</p>
          </Card>
        ))
      )}
    </Screen>
  );
}

export default WhatsNewPage;
