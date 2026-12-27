import { useEffect, useRef, useState } from "react";
import { refreshTips } from "../lib/tipsStore";
import { useAuth } from "../hooks/useAuth";
import axios from "axios";
import { track } from "../lib/analytics";
import { FiCheckCircle, FiTrendingUp, FiPackage, FiCalendar } from "react-icons/fi";
import { GiSpoon } from "react-icons/gi";
import { Button, ListGroup, ListRow, OptionList } from "../ui";
import { c, textStyle } from "../theme/applyTheme";
import { radius, size, space } from "../theme/tokens";
import { TRACKING_OPTIONS } from "../utils/trackingFocus";
import { WELCOME_STEPS, WELCOME_FEATURES, WELCOME_PRIVACY, welcomeStepLabel } from "../utils/tips";

const ICONS = { checkin: FiCheckCircle, spoons: GiSpoon, medications: FiPackage, appointments: FiCalendar, trends: FiTrendingUp };

const KEYFRAMES = `
@keyframes welcome-step-in { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
.welcome-step { animation: welcome-step-in 220ms ease-out; }
@media (prefers-reduced-motion: reduce) { .welcome-step { animation: none; } }
`;

/**
 * The welcome: three short steps, skippable at any point. The first
 * close enrols a new account in tips (PUT /welcome); `replay` (from Profile)
 * just shows the steps again and changes nothing else. Mobile twin:
 * mobile/components/WelcomeModal.jsx — the copy is shared via utils/tips.js.
 */
export default function WelcomeModal({ onClose, onTrackingChange, replay = false }) {
  const { user, token, updateUser } = useAuth();
  const [step, setStep] = useState(0);
  // Preselected, and left alone if they skip — nobody is made to answer this
  // to get into the app.
  const [mode, setMode] = useState(() => (replay && user?.trackingMode) || "both");
  const titleRef = useRef(null);
  const cardRef = useRef(null);
  const closing = useRef(false);
  const returnFocus = useRef(typeof document !== "undefined" ? document.activeElement : null);

  const current = WELCOME_STEPS[step];
  const last = step === WELCOME_STEPS.length - 1;

  const chooseMode = async (value) => {
    setMode(value);
    try {
      await axios.put(
        `${import.meta.env.VITE_API_URL}/api/users/tracking-mode`,
        { trackingMode: value },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      updateUser({ ...user, trackingMode: value });
      onTrackingChange?.(value);
    } catch {
      // non-fatal — "both" is the default and the Profile row is the other route
    }
  };

  const dismiss = async (skipped) => {
    if (closing.current) return;
    closing.current = true;
    if (!replay) {
      try {
        await axios.put(
          `${import.meta.env.VITE_API_URL}/api/users/welcome`,
          {},
          { headers: { Authorization: `Bearer ${token}` } },
        );
      } catch {
        // non-fatal — still dismiss locally
      }
      // closing the welcome is what enrols a new account in tips
      refreshTips();
      track("welcome_completed", { step: current.id, skipped });
      updateUser({ ...user, hasSeenWelcome: true });
    }
    onClose();
  };

  // each step's title takes focus, so a screen reader starts at the top
  useEffect(() => {
    titleRef.current?.focus();
  }, [step]);

  useEffect(() => {
    const focusBack = returnFocus.current;
    return () => { if (focusBack && typeof focusBack.focus === "function") focusBack.focus(); };
  }, []);

  // Escape skips; Tab stays inside the card
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); dismiss(true); return; }
      if (e.key !== "Tab" || !cardRef.current) return;
      const focusable = [...cardRef.current.querySelectorAll("button:not([disabled]), input, [tabindex='-1']")];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const lastEl = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const icon = (key) => {
    const Icon = ICONS[key];
    return <Icon size={22} aria-hidden="true" style={{ color: c("accent"), flexShrink: 0 }} />;
  };
  const centred = (name, color) => ({ ...textStyle(name), color: c(color), margin: 0, textAlign: "center" });

  return (
    <div
      className="ui"
      style={{
        position: "fixed", inset: 0, zIndex: 90, background: c("scrim"), padding: space[7],
        display: "flex", alignItems: "center", justifyContent: "center",
      }}
    >
      <style>{KEYFRAMES}</style>
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-title"
        style={{
          width: "100%", maxWidth: 480, maxHeight: "90dvh", display: "flex", flexDirection: "column", overflow: "hidden",
          background: c("bg"), borderRadius: radius.sheet, padding: `${space[3]}px 0 ${space[7]}px`, boxSizing: "border-box",
        }}
      >
        {/* where you are and a way out, on every step but the last */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: size.touch, paddingLeft: space[7] }}>
          <p style={{ ...textStyle("caption"), color: c("ink2"), margin: 0 }}>{welcomeStepLabel(step)}</p>
          {!last ? <Button kind="text" label={replay ? "Close" : "Skip"} onPress={() => dismiss(true)} /> : null}
        </div>

        <div
          key={current.id}
          className="welcome-step"
          style={{ overflowY: "auto", padding: `${space[3]}px ${space[7]}px`, display: "flex", flexDirection: "column", gap: space.gap }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: space[3] }}>
            <h2 id="welcome-title" ref={titleRef} tabIndex={-1} style={{ ...centred("title", "ink"), outline: "none" }}>
              {current.title}
            </h2>
            <p style={centred("body", "ink3")}>{current.body}</p>
          </div>

          {current.id === "hello" ? (
            <ListGroup>
              {WELCOME_FEATURES.map((f, i) => (
                <ListRow key={f.key} first={i === 0} leading={icon(f.key)} label={f.name} sublabel={f.desc} />
              ))}
            </ListGroup>
          ) : null}

          {current.id === "focus" ? (
            <OptionList
              label={current.title}
              options={TRACKING_OPTIONS.map((o) => ({ value: o.value, label: o.label, sublabel: o.hint }))}
              value={mode}
              onChange={chooseMode}
            />
          ) : null}

          {current.id === "pace" ? (
            <>
              <p style={centred("secondary", "ink2")}>{current.note}</p>
              <p style={centred("footnote", "ink2")}>{WELCOME_PRIVACY}</p>
            </>
          ) : null}
        </div>

        <div style={{ display: "flex", alignItems: "center", padding: `${space[5]}px ${space[7]}px 0` }}>
          {step > 0 ? <Button kind="text" label="Back" onPress={() => setStep((s) => s - 1)} /> : null}
          <div style={{ flex: 1 }}>
            <Button
              fill
              label={last ? (replay ? "Done" : "Get started") : "Next"}
              onPress={() => (last ? dismiss(false) : setStep((s) => s + 1))}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
