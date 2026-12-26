import { c, textStyle } from "../theme/applyTheme";
import { space } from "../theme/tokens";

/** A tab screen's title, with an optional overline above and controls either side. */
export default function LargeTitle({ title, overline, leading, trailing }) {
  return (
    <header
      style={{
        display: "flex",
        alignItems: "center",
        gap: space[5],
        // Screen already pads 16; the title sits 28 below the top
        paddingTop: space.titleTop - space.screen,
      }}
    >
      {leading ?? null}
      <div style={{ flex: 1, minWidth: 0 }}>
        {overline ? <p style={{ ...textStyle("overline"), color: c("onBg2"), margin: 0 }}>{overline}</p> : null}
        <h1 style={{ ...textStyle("largeTitle"), color: c("ink"), margin: 0 }}>{title}</h1>
      </div>
      {trailing ?? null}
    </header>
  );
}
