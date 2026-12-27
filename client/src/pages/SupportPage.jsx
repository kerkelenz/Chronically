import { useNavigate } from "react-router-dom";
import { Screen, Card, ListGroup, ListRow } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";
import {
  SUPPORT_TITLE,
  SUPPORT_INTRO,
  SUPPORT_CLOSING,
  SUPPORT_RESOURCES,
} from "../utils/supportResources";

/**
 * The support pathway. A door, not an intervention: always here, never
 * triggered by anything the app thinks it has detected.
 *
 * Public by design — reachable at /support without logging in. Someone who
 * needs this should never meet an auth wall, and it therefore reads nothing
 * from auth state.
 *
 * Deliberately NOT instrumented. No analytics import, no track() call on open
 * or on any resource. Nothing about someone's worst day belongs in an events
 * table, not even as a count.
 */
function SupportPage() {
  const navigate = useNavigate();

  const hrefFor = (r) => {
    if (r.kind === "tel") return `tel:${r.value}`;
    if (r.kind === "sms") return `sms:${r.value}${r.body ? `?body=${encodeURIComponent(r.body)}` : ""}`;
    return r.value;
  };

  return (
    <Screen wash maxWidth={640}>
      <button
        type="button"
        onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))}
        aria-label="Go back"
        style={{
          width: size.iconButton, height: size.iconButton, borderRadius: radius.round, border: "none",
          background: c("card"), color: c("ink"), cursor: "pointer",
          display: "inline-flex", alignItems: "center", justifyContent: "center",
        }}
      >
        <svg width="10" height="18" viewBox="0 0 10 18" aria-hidden="true">
          <path d="M8 2L2 9l6 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <h1 style={{ ...textStyle("title"), color: c("ink"), margin: 0 }}>{SUPPORT_TITLE}</h1>
      <Card>
        <p style={{ ...textStyle("secondary"), color: c("ink3"), margin: 0 }}>{SUPPORT_INTRO}</p>
      </Card>

      <ListGroup>
        {SUPPORT_RESOURCES.map((r, i) => (
          <ListRow
            key={r.id}
            first={i === 0}
            label={r.name}
            sublabel={r.sub}
            value={r.kind === "url" ? undefined : r.value}
            chevron
            accessibilityLabel={r.a11y}
            href={hrefFor(r)}
            newTab={r.kind === "url"}
          />
        ))}
      </ListGroup>

      <p style={{ ...textStyle("footnote"), color: c("onBg2"), margin: 0, paddingInline: space[2] }}>{SUPPORT_CLOSING}</p>
    </Screen>
  );
}

export default SupportPage;
