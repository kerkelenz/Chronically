import mark from "../assets/logo-mark.png";
import LogoMark, { MARK_RATIO } from "../ui/LogoMark";

/**
 * "Chronically" with the brand logo (C + lavender sprig) as the C.
 * Em-sized so it inherits the surrounding font-size. Constants measured
 * from the asset: C = 76.9% of image height, baseline at 88.4%.
 *
 * The asset is white, which suits the gradient. On a light surface pass
 * `markColor` (a colour token, e.g. "accent"): the mark is then drawn as a
 * mask filled with that token instead of as the white image, and the word brings
 * its own typeface, since in-app text around it is the system font.
 */
export default function BrandWordmark({ className = "", style = {}, markColor }) {
  const markStyle = {
    height: "1.12em",
    display: "inline-block",
    verticalAlign: "-0.13em",
    marginRight: "-0.02em",
  };
  return (
    <span
      className={className}
      style={{ whiteSpace: "nowrap", fontFamily: markColor ? "Playfair Display, Georgia, serif" : undefined, ...style }}
      // the tinted (in-app) wordmark is named as an image; the white one on
      // the auth screens keeps exactly the markup it always had
      role={markColor ? "img" : undefined}
      aria-label="Chronically"
    >
      {markColor ? (
        <LogoMark color={markColor} width={`${1.12 * MARK_RATIO}em`} height="1.12em" style={markStyle} />
      ) : (
        <img src={mark} alt="" aria-hidden="true" style={{ ...markStyle, width: "auto" }} />
      )}
      <span aria-hidden="true">hronically</span>
    </span>
  );
}
