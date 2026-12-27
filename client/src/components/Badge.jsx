import { b } from "../theme/applyTheme";
import { MILESTONE_META, glyphShapes, lockShapes } from "../utils/milestones";

export default function Badge({ days, earned, size = 64 }) {
  const meta = MILESTONE_META[days];
  if (!meta) return null;
  const t = (shade) => b(`tier${meta.tier}${shade}`);
  const c = size / 2;
  const R = size * 0.42;
  const gid = `badge-${days}-${earned ? "e" : "l"}-${size}`;
  const color = (tok) => (tok === "glyph" ? t("Glyph") : tok === "light" ? t("Light") : "none");

  const renderShape = (sh, i) => {
    const common = {
      fill: sh.fill ? color(sh.fill) : "none",
      stroke: sh.stroke ? color(sh.stroke) : "none",
      strokeWidth: sh.sw || 0,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    };
    if (sh.t === "path") return <path key={i} d={sh.d} {...common} />;
    if (sh.t === "circle") return <circle key={i} cx={sh.cx} cy={sh.cy} r={sh.r} {...common} />;
    return null;
  };

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <defs>
        <radialGradient id={gid} cx="38%" cy="32%" r="75%">
          {earned ? (
            <>
              <stop offset="0%" stopColor={t("Light")} />
              <stop offset="55%" stopColor={t("Glow")} />
              <stop offset="100%" stopColor={t("Ring")} />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor={b("unearnedLight")} />
              <stop offset="100%" stopColor={b("unearnedDark")} />
            </>
          )}
        </radialGradient>
      </defs>
      {earned && <circle cx={c} cy={c} r={R + size * 0.08} fill={t("Glow")} opacity={0.22} />}
      <circle cx={c} cy={c} r={R} fill={`url(#${gid})`} stroke={earned ? t("Ring") : b("unearnedRing")} strokeWidth={size * 0.045} opacity={earned ? 1 : 0.55} />
      {earned && <ellipse cx={c - R * 0.32} cy={c - R * 0.38} rx={R * 0.42} ry={R * 0.26} fill={b("shine")} opacity={0.28} />}
      {earned
        ? glyphShapes(meta.glyph, c, c + size * 0.02, R * 0.5).map(renderShape)
        : lockShapes(c, c, R * 0.5).map((sh, i) =>
            sh.t === "rect"
              ? <rect key={i} x={sh.x} y={sh.y} width={sh.w} height={sh.h} rx={sh.rx} fill={b("lock")} />
              : <path key={i} d={sh.d} stroke={b("lock")} strokeWidth={sh.sw} fill="none" strokeLinecap="round" />
          )}
    </svg>
  );
}
