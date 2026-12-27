import { useState } from "react";
import { Card } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { size, space } from "../theme/tokens";

const EXIT_MS = 260;

/**
 * A product update on Today, above the check-in prompt. One at a time,
 * dismissible, never returns once dismissed. The mobile twin is
 * mobile/components/AnnouncementCard.jsx.
 *
 * Also used by the admin page as a live preview, which is why dismissal is
 * optional: with no `onDismiss` the × is hidden and the card is inert.
 */
export default function AnnouncementCard({ announcement, onDismiss, preview = false }) {
  const [leaving, setLeaving] = useState(false);

  if (!announcement) return null;

  const dismiss = () => {
    if (leaving) return;
    setLeaving(true);
    // let the fade + collapse play before the parent drops us from the tree
    setTimeout(() => onDismiss?.(announcement.id), EXIT_MS);
  };

  const line = (name, color) => ({ ...textStyle(name), color: c(color), margin: 0, overflowWrap: "anywhere" });

  return (
    // the row track collapses from the card's own height, so a long update is
    // never cut short; the margin takes back the page's gap below the card
    <div
      style={{
        display: "grid",
        gridTemplateRows: leaving ? "0fr" : "1fr",
        gridTemplateColumns: "minmax(0, 1fr)",
        marginBottom: leaving ? -space.gap : 0,
        opacity: leaving ? 0 : 1,
        transition: `opacity ${EXIT_MS}ms ease, grid-template-rows ${EXIT_MS}ms ease, margin ${EXIT_MS}ms ease`,
      }}
    >
      <div style={{ overflow: "hidden", minHeight: 0 }}>
        <Card style={{ display: "flex", alignItems: "flex-start", gap: space[3] }}>
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: space[1] }}>
            <p style={line("overline", "accent")}>What&apos;s new</p>
            <p style={line("cardTitle", "ink")}>{announcement.title}</p>
            {/* plain text from the author — pre-line keeps their line breaks
                without ever interpreting the body as markup */}
            <p style={{ ...line("secondary", "ink3"), whiteSpace: "pre-line" }}>{announcement.body}</p>
          </div>

          {!preview && onDismiss && (
            <button
              type="button"
              onClick={dismiss}
              aria-label="Dismiss"
              style={{
                width: size.touch, height: size.touch, margin: `-${space[5]}px -${space[5]}px 0 0`, flexShrink: 0,
                display: "inline-flex", alignItems: "center", justifyContent: "center",
                border: "none", background: "none", color: c("ink2"), cursor: "pointer",
              }}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <path d="M1 1l12 12M13 1L1 13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </Card>
      </div>
    </div>
  );
}
