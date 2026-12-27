import { c } from "../theme/applyTheme";
import { radius, size } from "../theme/tokens";

/** The way back at the top of a pushed page, above its title. */
export default function BackButton({ onPress, accessibilityLabel = "Go back" }) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={accessibilityLabel}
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
  );
}
