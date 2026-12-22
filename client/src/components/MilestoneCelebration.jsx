import { useEffect } from "react";
import { MILESTONE_COPY, MILESTONE_META } from "../utils/milestones";
import Badge from "./Badge";
import ChronicleMark from "./ChronicleMark";

const CONFETTI_COLORS = ["#7C6BAE", "#9B8EC4", "#C4A8C0", "#C4A882", "#A9D8B4", "#FFFFFF"];

export default function MilestoneCelebration({ milestone, onDismiss }) {
  useEffect(() => {
    import("canvas-confetti").then(({ default: confetti }) => {
      confetti({
        particleCount: 150,
        spread: 80,
        origin: { y: 0.55 },
        colors: CONFETTI_COLORS,
        // someone who asked for reduced motion gets the card, not the burst
        disableForReducedMotion: true,
      });
    });
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.45)" }}
      onClick={onDismiss}
    >
      <div
        className="mx-4 p-8 rounded-3xl flex flex-col items-center gap-4 text-center surface-panel"
        style={{
          backdropFilter: "blur(24px)",
          maxWidth: "360px",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <Badge days={milestone} earned size={128} />
        <p className="text-xl font-medium" style={{ color: "white", fontFamily: "Playfair Display, Georgia, serif" }}>
          {MILESTONE_META[milestone].name}
        </p>
        {/* Chronicle sits beside the copy so it reads as him saying it. The
            badge above stays the hero — he is small and off to the side. */}
        <div className="flex items-center gap-3 self-stretch">
          <ChronicleMark size={32} className="text-white shrink-0" />
          <p
            className="text-lg font-medium leading-snug text-left"
            style={{ color: "white", fontFamily: "Playfair Display, Georgia, serif" }}
          >
            {MILESTONE_COPY[milestone]}
          </p>
        </div>
        <button
          onClick={onDismiss}
          className="mt-2 px-8 py-3 rounded-full text-sm font-medium bg-white hover:scale-105 transition-all duration-200"
          style={{ color: "#7C6BAE" }}
        >
          Thank you
        </button>
      </div>
    </div>
  );
}
