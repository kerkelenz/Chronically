import { c } from "../theme/applyTheme";
import { space } from "../theme/tokens";

/**
 * A redesigned page: the .ui font and colours, content centred at 980.
 * `wash` puts the wash (docs/DESIGN.md, The wash) behind the top of the
 * content area — not the sidebar — from the CSS variables applyTheme writes.
 * It is a background, so it scrolls away with the page and is never announced.
 * `maxWidth` narrows the column for a page of settings or reading (Profile, Support).
 */
export default function Screen({ children, scroll = true, wash = false, maxWidth = 980 }) {
  const washStyle = wash
    ? {
      backgroundImage: "var(--wash-veil), var(--wash-stops)",
      backgroundSize: "100% var(--wash-height)",
      backgroundRepeat: "no-repeat",
      backgroundPosition: "top left",
    }
    : null;
  return (
    <div
      className="ui"
      data-wash={wash ? "true" : undefined}
      style={{
        minHeight: "100dvh",
        backgroundColor: c("bg"),
        ...washStyle,
        ...(scroll ? null : { height: "100dvh", overflow: "hidden" }),
      }}
    >
      <main
        style={{
          maxWidth,
          margin: "0 auto",
          padding: space.screen,
          display: "flex",
          flexDirection: "column",
          gap: space.gap,
        }}
      >
        {children}
      </main>
    </div>
  );
}
