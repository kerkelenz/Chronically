import { useId } from "react";
import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";
import { useModal } from "./useModal";

const headerButton = {
  whiteSpace: "nowrap",
  minHeight: size.touch,
  minWidth: size.touch,
  padding: `0 ${space[1]}px`,
  border: "none",
  background: "none",
  color: c("accent"),
  fontSize: 16,
  lineHeight: "21px",
  cursor: "pointer",
};

/**
 * An add/edit form. On the web it is a centred dialog 480 wide: Cancel left,
 * the title centred, Save right. It is labelled by its title, traps focus,
 * cancels on Escape or a click on the scrim, and gives focus back to its opener.
 * `error` shows above the body as an alert, in caution (never an error red).
 * Without `onSave` there is no Save (a sheet that only lists); `cancelLabel`
 * renames the left action ("Close"); `canSave={false}` disables Save;
 * `busyLabel` is what Save reads while busy ("Sending…").
 */
export default function Sheet({
  visible, title, onCancel, onSave, saveLabel = "Save", busy = false, error, children,
  cancelLabel = "Cancel", canSave = true, busyLabel = "Saving…",
}) {
  const titleId = useId();
  const ref = useModal(visible, onCancel);
  if (!visible) return null;
  return (
    <div
      className="ui"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 90,
        background: c("scrim"),
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: space[7],
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={{
          width: "100%",
          maxWidth: 480,
          maxHeight: "90dvh",
          display: "flex",
          flexDirection: "column",
          background: c("bg"),
          borderRadius: radius.sheet,
          overflow: "hidden",
          outline: "none",
        }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "minmax(max-content, 1fr) auto minmax(max-content, 1fr)", columnGap: space[3], alignItems: "center", padding: `${space[3]}px ${space[5]}px` }}>
          <button type="button" onClick={onCancel} disabled={busy} style={{ ...headerButton, justifySelf: "start" }}>
            {cancelLabel}
          </button>
          <h2 id={titleId} style={{ ...textStyle("cardTitle"), color: c("ink"), margin: 0, textAlign: "center" }}>{title}</h2>
          {onSave ? (
            <button
              type="button"
              onClick={onSave}
              disabled={busy || !canSave}
              aria-busy={busy || undefined}
              style={{ ...headerButton, fontWeight: 700, justifySelf: "end", opacity: busy || !canSave ? 0.55 : 1 }}
            >
              {busy ? busyLabel : saveLabel}
            </button>
          ) : <span />}
        </div>
        {error ? (
          <p role="alert" style={{ ...textStyle("secondary"), fontWeight: 600, color: c("caution"), margin: 0, padding: `0 ${space[7]}px ${space[5]}px` }}>
            {error}
          </p>
        ) : null}
        <div style={{ overflowY: "auto", padding: `0 ${space[7]}px ${space[7]}px`, display: "flex", flexDirection: "column", gap: space.gap }}>
          {children}
        </div>
      </div>
    </div>
  );
}
