import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, textStyle } from "../../theme/useTheme";

/**
 * One row of a ListGroup. With onPress the whole row is a single button; its
 * minimum height (50, or 60 with a sublabel) is above the 44 target, and it
 * grows with the system text size. `href` is web only and ignored here.
 * `accessibilityLabel` replaces the row's spoken name when the visible text
 * alone would be ambiguous ("Edit the 9:40 AM check-in"); a row with one and
 * no onPress is a single accessible element. `leading` sits before the label
 * (a metric dot on the check-in review). `disabled` turns the row off: not
 * pressable, exposed as disabled, label and value in ink2. `sublabelTone`
 * "caution" draws the sublabel in caution at 600 (low supply); "default" is ink2.
 * `expanded` marks a row that opens something in place beneath it, and says
 * whether it is open.
 */
export default function ListRow({
  label, value, sublabel, onPress, chevron, trailing, destructive, first, accessibilityLabel, leading,
  disabled = false, sublabelTone = "default", expanded,
}) {
  const { c, size, space } = useTheme();
  const labelColor = disabled ? c.ink2 : destructive ? c.destructive : c.ink;
  const body = (
    <>
      {leading ?? null}
      <View style={{ flex: 1 }}>
        <Text style={[textStyle("body"), { color: labelColor }]}>{label}</Text>
        {sublabel ? (
          <Text
            style={[
              textStyle("caption"),
              sublabelTone === "caution" ? { color: c.caution, fontWeight: "600" } : { color: c.ink2 },
            ]}
          >
            {sublabel}
          </Text>
        ) : null}
      </View>
      {value != null && value !== "" ? (
        <Text style={[textStyle("secondary"), { color: c.ink2, textAlign: "right", maxWidth: "60%" }]}>{value}</Text>
      ) : null}
      {trailing ?? null}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={c.control} /> : null}
    </>
  );
  const style = {
    flexDirection: "row",
    alignItems: "center",
    gap: space[5],
    minHeight: sublabel ? size.rowTwoLine : size.row,
    paddingVertical: space[3],
    paddingHorizontal: space[7],
    borderTopWidth: first ? 0 : 1,
    borderTopColor: c.line,
  };
  // a row that only shows something can still have one spoken name
  if (!onPress) {
    return accessibilityLabel
      ? (
        <View accessible accessibilityLabel={accessibilityLabel} accessibilityState={disabled ? { disabled: true } : undefined} style={style}>
          {body}
        </View>
      )
      : <View style={style}>{body}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={expanded === undefined ? { disabled } : { disabled, expanded }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [style, pressed && !disabled && { backgroundColor: c.bg }]}
    >
      {body}
    </Pressable>
  );
}
