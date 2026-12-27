import { useEffect, useRef } from "react";
import { useRegisterOverlay } from "../lib/overlayStack";

// open modals, oldest first: only the topmost handles keys, so a ConfirmDialog
// opened over a Sheet keeps Tab and Escape to itself
const stack = [];

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The modal rules Sheet and ConfirmDialog share: focus moves into the dialog
 * when it opens, Tab and Shift+Tab stay inside it, Escape or a press on its own
 * scrim cancels, and focus goes back to whatever opened it when it closes.
 * While open it counts as an overlay, so first-visit tips wait.
 *
 * The scrim is the dialog's parent element. Only a press that lands on it
 * cancels — not one inside a dialog stacked on top.
 *
 * Options, for a full-screen flow rather than a dialog over a page:
 *  - overlay: false — don't count as an overlay, so the flow's own first-visit
 *    tips can still show (they wait while any overlay is open);
 *  - paused: true — leave keys and presses alone for now (while those tips,
 *    which manage their own focus, are on screen).
 */
export function useModal(visible, onCancel, { overlay = true, paused = false } = {}) {
  const ref = useRef(null);
  const cancel = useRef(onCancel);
  const pausedRef = useRef(paused);
  useEffect(() => { cancel.current = onCancel; pausedRef.current = paused; });
  useRegisterOverlay(!!visible && overlay);

  useEffect(() => {
    if (!visible) return undefined;
    const opener = document.activeElement;
    const node = ref.current;
    const token = {};
    stack.push(token);
    const isTop = () => stack[stack.length - 1] === token;
    const focusables = () => [...(node?.querySelectorAll(FOCUSABLE) ?? [])];
    (focusables()[0] ?? node)?.focus();

    const onKey = (e) => {
      if (!isTop() || pausedRef.current || e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.preventDefault();
        cancel.current?.();
      } else if (e.key === "Tab") {
        const items = focusables();
        if (!items.length) { e.preventDefault(); return; }
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || !node.contains(document.activeElement))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !node.contains(document.activeElement))) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const onScrim = (e) => {
      if (isTop() && !pausedRef.current && node && e.target === node.parentElement) cancel.current?.();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onScrim);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onScrim);
      stack.splice(stack.indexOf(token), 1);
      if (opener && typeof opener.focus === "function" && document.contains(opener)) opener.focus();
    };
  }, [visible]);

  return ref;
}
