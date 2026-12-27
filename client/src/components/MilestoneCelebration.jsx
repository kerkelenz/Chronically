import { useEffect } from "react";
import { MILESTONE_COPY, MILESTONE_META } from "../utils/milestones";
import { Button } from "../ui";
import { useModal } from "../ui/useModal";
import { c, textStyle } from "../theme/applyTheme";
import { colors, metricColors, radius, space } from "../theme/tokens";
import Badge from "./Badge";

// the confetti is drawn on a canvas, which can't read CSS variables
function confettiColors() {
  const scheme = document.documentElement.dataset.scheme === "dark" ? "dark" : "light";
  const m = metricColors[scheme];
  return [colors[scheme].accent, colors[scheme].accentSoft, m.pain, m.energy, m.anxiety, m.appetite];
}

/** A milestone reached: its badge, its name, a line, and confetti unless motion is reduced. */
export default function MilestoneCelebration({ milestone, onDismiss }) {
  const ref = useModal(true, onDismiss);

  useEffect(() => {
    import("canvas-confetti").then(({ default: confetti }) => {
      confetti({
        particleCount: 150,
        spread: 80,
        origin: { y: 0.55 },
        colors: confettiColors(),
        // someone who asked for reduced motion gets the card, not the burst
        disableForReducedMotion: true,
      });
    });
  }, []);

  return (
    <div
      className="ui"
      style={{
        position: "fixed", inset: 0, zIndex: 90, background: c("scrim"), padding: space[7],
        display: "flex", alignItems: "center", justifyContent: "center",
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="milestone-name"
        tabIndex={-1}
        style={{
          width: "100%", maxWidth: 360, maxHeight: "90dvh", overflowY: "auto", boxSizing: "border-box", outline: "none",
          background: c("card"), borderRadius: radius.card, padding: space[9],
          display: "flex", flexDirection: "column", alignItems: "center", gap: space[6], textAlign: "center",
        }}
      >
        <Badge days={milestone} earned size={128} />
        <h2 id="milestone-name" style={{ ...textStyle("title"), color: c("ink"), margin: 0 }}>{MILESTONE_META[milestone].name}</h2>
        <p style={{ ...textStyle("body"), color: c("ink3"), margin: 0 }}>{MILESTONE_COPY[milestone]}</p>
        <Button fill label="Thank you" onPress={onDismiss} />
      </div>
    </div>
  );
}
