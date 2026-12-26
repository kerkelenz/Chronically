import { c } from "../theme/applyTheme";
import { space } from "../theme/tokens";

/** A redesigned page: the .ui font and colours, content centred at 980. */
export default function Screen({ children, scroll = true }) {
  return (
    <div
      className="ui"
      style={{ minHeight: "100dvh", background: c("bg"), ...(scroll ? null : { height: "100dvh", overflow: "hidden" }) }}
    >
      <main
        style={{
          maxWidth: 980,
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
