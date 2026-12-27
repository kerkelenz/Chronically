import { c } from "../theme/applyTheme";
import { radius, space } from "../theme/tokens";

/** A solid card: no border, no shadow. */
export default function Card({ children, padded = true, style }) {
  return (
    <div
      style={{
        background: c("card"),
        borderRadius: radius.card,
        padding: padded ? space[7] : 0,
        overflow: "hidden",
        ...style,
      }}
    >
      {children}
    </div>
  );
}
