import { MILESTONES, MILESTONE_META } from "../utils/milestones";
import Badge from "./Badge";
import { c, textStyle } from "../theme/applyTheme";
import { radius, space } from "../theme/tokens";

/**
 * The milestones so far, as pills. One not reached yet keeps its lock and sits
 * on the plain background, so the colour is never the only difference. The name
 * sits over the days, which keeps a pill narrow enough for two to share a row
 * on a phone. The mobile twin is mobile/components/MilestoneBadges.jsx.
 */
export default function MilestoneBadges({ milestones }) {
  const earned = new Set(milestones || []);
  const firstSix = MILESTONES.slice(0, 6);
  const visible = firstSix.every((m) => earned.has(m)) ? MILESTONES : firstSix;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: space[5] }}>
      <p style={{ ...textStyle("caption"), color: c("ink2"), margin: 0 }}>
        {earned.size} of {MILESTONES.length} earned
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: space[3] }}>
        {visible.map((m) => {
          const got = earned.has(m);
          const color = got ? c("accentSoftInk") : c("ink2");
          return (
            <div
              key={m}
              style={{
                display: "flex", alignItems: "center", gap: space[2], minHeight: 44, boxSizing: "border-box",
                padding: `${space[1]}px ${space[5]}px ${space[1]}px ${space[1]}px`,
                borderRadius: radius.pill, background: got ? c("accentSoft") : c("bg"),
              }}
            >
              <Badge days={m} earned={got} size={28} />
              <span style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ ...textStyle("caption"), color, fontWeight: 700 }}>{MILESTONE_META[m].name}</span>
                <span style={{ ...textStyle("caption"), color }}>{m} days</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
