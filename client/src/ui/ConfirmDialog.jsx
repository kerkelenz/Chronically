import { useId } from "react";
import { c, textStyle } from "../theme/applyTheme";
import { radius, space } from "../theme/tokens";
import { useModal } from "./useModal";
import Button from "./Button";

/**
 * A question that needs an answer before going on. Same modal rules as Sheet.
 * Cancel is soft; the confirm is plum when `destructive`, never red.
 */
export default function ConfirmDialog({
  visible, title, message, confirmLabel, destructive = false, onConfirm, onCancel, cancelLabel = "Cancel",
}) {
  const titleId = useId();
  const messageId = useId();
  const ref = useModal(visible, onCancel);
  if (!visible) return null;
  return (
    <div
      className="ui"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 95,
        background: c("scrim"),
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: space[7],
      }}
    >
      <div
        ref={ref}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={message ? messageId : undefined}
        tabIndex={-1}
        style={{
          width: "100%",
          maxWidth: 340,
          background: c("card"),
          borderRadius: radius.card,
          padding: space[8],
          display: "flex",
          flexDirection: "column",
          gap: space[3],
          outline: "none",
        }}
      >
        <h2 id={titleId} style={{ ...textStyle("cardTitle"), color: c("ink"), margin: 0 }}>{title}</h2>
        {message ? <p id={messageId} style={{ ...textStyle("secondary"), color: c("ink2"), margin: 0 }}>{message}</p> : null}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: space[3], marginTop: space[3] }}>
          <Button kind="soft" label={cancelLabel} onPress={onCancel} />
          <Button kind={destructive ? "destructive" : "primary"} label={confirmLabel} onPress={onConfirm} />
        </div>
      </div>
    </div>
  );
}
