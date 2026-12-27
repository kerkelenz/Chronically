import mark from "../assets/logo-mark.png";
import { c } from "../theme/applyTheme";

// the asset is 459 × 476, white on transparent
export const MARK_RATIO = 459 / 476;

/**
 * The logo mark in a theme colour. The PNG is white on transparent, so it is
 * used as a CSS mask over a block filled with the token — no tinted copy, no
 * hex. `label` gives it an accessible name; without one it is decorative.
 */
export default function LogoMark({ width = 42, height = 44, color = "accent", label, style }) {
  const maskStyle = {
    WebkitMaskImage: `url(${mark})`,
    maskImage: `url(${mark})`,
    WebkitMaskSize: "contain",
    maskSize: "contain",
    WebkitMaskRepeat: "no-repeat",
    maskRepeat: "no-repeat",
    WebkitMaskPosition: "center",
    maskPosition: "center",
  };
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : "true"}
      style={{ display: "inline-block", width, height, flexShrink: 0, background: c(color), ...maskStyle, ...style }}
    />
  );
}
