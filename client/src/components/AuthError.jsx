// Marks a message as an error without colour, since errors on the auth pages
// are white like everything else there. Hidden from assistive tech.
export function WarningGlyph() {
  return (
    <svg
      data-testid="warning-glyph" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24"
      fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
      style={{ flexShrink: 0, margin: "2px 6px 0 0" }}
    >
      <path d="M12 3 L22 20.5 H2 Z M12 10 V14 M12 17.2 V17.3" />
    </svg>
  );
}

/** What went wrong, on the gradient: a warning glyph and the message, read out when it appears. */
export default function AuthError({ message }) {
  if (!message) return null;
  return <p role="alert" className="front-text flex"><WarningGlyph />{message}</p>;
}
