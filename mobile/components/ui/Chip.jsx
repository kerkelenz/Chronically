import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, textStyle } from "../../theme/useTheme";

/**
 * A 32-tall tag. Three uses:
 *  - plain: just `label`;
 *  - removable: `onRemove` adds a remove control that reaches 44 with hit slop;
 *  - toggle: `onPress` makes the whole chip a button with `selected` exposed as
 *    its state (accent fill when selected), reaching 44 with hit slop.
 *
 * `variant="outline"` is the check-in's symptom chip: 36 tall, unselected on
 * `card` with a 1px `control` border, selected on `accentSoft` with an
 * `accent` border and a tick; 4px
 * of vertical hit slop takes it to 44. It may carry `onRemove` too, as a
 * separate button named by `removeLabel` (default "Remove <label>").
 *
 * `variant="metric"` is a chart's series toggle: selected on `accentSoft` with
 * `ink` text, an `accent` border and a short line swatch in `swatchColor`;
 * unselected with a 1px `control` border, `ink2` text and no swatch. Hit slop takes it to 44.
 */
export default function Chip({
  label, onRemove, onPress, selected = false, variant = "filled", removeLabel, swatchColor, accessibilityLabel,
}) {
  const { c, radius, size, space } = useTheme();

  if (onPress && variant === "metric") {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ selected }}
        onPress={onPress}
        hitSlop={{ top: (size.touch - 36) / 2, bottom: (size.touch - 36) / 2 }}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          alignSelf: "flex-start",
          gap: space[2],
          minHeight: 36,
          minWidth: size.touch,
          paddingHorizontal: space[5],
          borderRadius: 18,
          borderWidth: 1,
          borderColor: selected ? c.accent : c.control,
          backgroundColor: selected ? c.accentSoft : "transparent",
          opacity: pressed ? 0.8 : 1,
        })}
      >
        {selected ? <View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: swatchColor ?? c.accent }} /> : null}
        <Text style={[textStyle("caption"), { color: selected ? c.ink : c.ink2, fontWeight: selected ? "600" : "400" }]}>{label}</Text>
      </Pressable>
    );
  }

  if (onPress && variant === "outline") {
    const ink = selected ? c.accentSoftInk : c.ink;
    return (
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          alignSelf: "flex-start",
          minHeight: 36,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: selected ? c.accent : c.control,
          backgroundColor: selected ? c.accentSoft : c.card,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityState={{ selected }}
          onPress={onPress}
          hitSlop={{ top: 4, bottom: 4 }}
          style={({ pressed }) => ({
            minHeight: 36,
            minWidth: size.touch,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: space[1],
            paddingLeft: space[5],
            paddingRight: onRemove ? space[1] : space[5],
            opacity: pressed ? 0.8 : 1,
          })}
        >
          {selected ? <Ionicons name="checkmark" size={14} color={ink} /> : null}
          <Text style={[textStyle("secondary"), { color: ink, fontWeight: selected ? "600" : "400" }]}>{label}</Text>
        </Pressable>
        {onRemove ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={removeLabel ?? `Remove ${label}`}
            onPress={onRemove}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 12 }}
            style={{ width: 28, height: 36, alignItems: "center", justifyContent: "center", paddingRight: space[2] }}
          >
            <Ionicons name="close" size={13} color={selected ? c.accentSoftInk : c.ink2} />
          </Pressable>
        ) : null}
      </View>
    );
  }

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ selected }}
        onPress={onPress}
        hitSlop={{ top: (size.touch - size.chip) / 2, bottom: (size.touch - size.chip) / 2 }}
        style={({ pressed }) => ({
          minHeight: size.chip,
          minWidth: size.touch,
          alignItems: "center",
          justifyContent: "center",
          alignSelf: "flex-start",
          paddingHorizontal: space[5],
          borderRadius: radius.chip,
          backgroundColor: selected ? c.accent : c.accentSoft,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Text style={[textStyle("caption"), { color: selected ? c.onAccent : c.accentSoftInk, fontWeight: "600" }]}>
          {label}
        </Text>
      </Pressable>
    );
  }

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        minHeight: size.chip,
        paddingLeft: space[5],
        paddingRight: onRemove ? space[2] : space[5],
        gap: space[1],
        borderRadius: radius.chip,
        backgroundColor: c.accentSoft,
      }}
    >
      <Text style={[textStyle("caption"), { color: c.accentSoftInk, fontWeight: "600" }]}>{label}</Text>
      {onRemove ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${label}`}
          onPress={onRemove}
          hitSlop={10}
          style={{ width: 24, height: 24, alignItems: "center", justifyContent: "center" }}
        >
          <Ionicons name="close" size={14} color={c.accentSoftInk} />
        </Pressable>
      ) : null}
    </View>
  );
}
