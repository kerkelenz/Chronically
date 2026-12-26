import { c, textStyle } from "../theme/applyTheme";
import { size, space } from "../theme/tokens";

/** A heading on the background, with an optional text action at the right. */
export default function SectionHeading({ title, action, onAction }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: space[5], marginTop: space[2] }}>
      <h2 style={{ ...textStyle("heading"), color: c("ink"), margin: 0 }}>{title}</h2>
      {action ? (
        <button
          type="button"
          onClick={onAction}
          style={{
            ...textStyle("secondary"),
            fontWeight: 600,
            color: c("onBgLink"),
            background: "none",
            border: "none",
            minHeight: size.touch,
            padding: `0 ${space[1]}px`,
            cursor: "pointer",
          }}
        >
          {action}
        </button>
      ) : null}
    </div>
  );
}
