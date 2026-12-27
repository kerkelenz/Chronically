import Svg, { Defs, RadialGradient, Stop, Circle, Ellipse, Path, Rect } from "react-native-svg";
import { MILESTONE_META, glyphShapes, lockShapes } from "../lib/milestones";
import { useTheme } from "../theme/useTheme";

export default function Badge({ days, earned, size = 64 }) {
  const { b } = useTheme();
  const meta = MILESTONE_META[days];
  if (!meta) return null;
  const t = (shade) => b[`tier${meta.tier}${shade}`];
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
    if (sh.t === "path") return <Path key={i} d={sh.d} {...common} />;
    if (sh.t === "circle") return <Circle key={i} cx={sh.cx} cy={sh.cy} r={sh.r} {...common} />;
    return null;
  };

  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id={gid} cx="38%" cy="32%" r="75%">
          {(earned
            ? [["0%", t("Light")], ["55%", t("Glow")], ["100%", t("Ring")]]
            : [["0%", b.unearnedLight], ["100%", b.unearnedDark]]
          ).map(([offset, stopColor], i) => (
            <Stop key={i} offset={offset} stopColor={stopColor} stopOpacity="1" />
          ))}
        </RadialGradient>
      </Defs>
      {earned && <Circle cx={c} cy={c} r={R + size * 0.08} fill={t("Glow")} opacity={0.22} />}
      <Circle cx={c} cy={c} r={R} fill={`url(#${gid})`} stroke={earned ? t("Ring") : b.unearnedRing} strokeWidth={size * 0.045} opacity={earned ? 1 : 0.55} />
      {earned && <Ellipse cx={c - R * 0.32} cy={c - R * 0.38} rx={R * 0.42} ry={R * 0.26} fill={b.shine} opacity={0.28} />}
      {earned
        ? glyphShapes(meta.glyph, c, c + size * 0.02, R * 0.5).map(renderShape)
        : lockShapes(c, c, R * 0.5).map((sh, i) =>
            sh.t === "rect"
              ? <Rect key={i} x={sh.x} y={sh.y} width={sh.w} height={sh.h} rx={sh.rx} fill={b.lock} />
              : <Path key={i} d={sh.d} stroke={b.lock} strokeWidth={sh.sw} fill="none" strokeLinecap="round" />
          )}
    </Svg>
  );
}
