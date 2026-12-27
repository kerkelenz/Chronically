import { useId } from "react";
import { c, textStyle } from "../theme/applyTheme";
import { space } from "../theme/tokens";
import Card from "./Card";

/** Rows in one card, divided by hairlines, with an optional label above. */
export default function ListGroup({ children, label }) {
  const id = useId();
  return (
    <section aria-labelledby={label ? id : undefined} style={{ display: "flex", flexDirection: "column", gap: space[2] }}>
      {label ? (
        <p id={id} style={{ ...textStyle("overline"), color: c("onBg2"), margin: 0, paddingInline: space[7] }}>
          {label}
        </p>
      ) : null}
      <Card padded={false}>{children}</Card>
    </section>
  );
}
