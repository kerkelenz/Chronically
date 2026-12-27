import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, textStyle } from "../../theme/useTheme";

/** Five bars, `level` of them filled: how much the answer is, at a glance. */
export function LevelGlyph({ level }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, height: 18 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <View
          key={n}
          style={{ width: 4, height: 6 + n * 2.4, borderRadius: 2, backgroundColor: n <= (level ?? 0) ? c.accent : c.track }}
        />
      ))}
    </View>
  );
}

/**
 * The check-in answer list. Each row is a radio in a radiogroup with its
 * checked state, so a screen reader says "Okay, radio button, checked". An
 * option's `sublabel` is a second line, read after its label.
 */
export default function OptionList({ options, value, onChange, label }) {
  const { c, radius, size, space } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ backgroundColor: c.card, borderRadius: radius.card, overflow: "hidden" }}
    >
      {options.map((o, i) => {
        const checked = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            accessible
            accessibilityRole="radio"
            accessibilityLabel={o.sublabel ? `${o.label}. ${o.sublabel}` : o.label}
            accessibilityState={{ checked }}
            onPress={() => onChange?.(o.value)}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: space[5],
              minHeight: size.row + 6,
              paddingVertical: space[3],
              paddingHorizontal: space[7],
              borderTopWidth: i === 0 ? 0 : 1,
              borderTopColor: c.line,
              backgroundColor: pressed ? c.bg : "transparent",
            })}
          >
            {/* the glyph is for levels; a plain choice list (a medication form) has none */}
            {o.level != null ? <LevelGlyph level={o.level} /> : null}
            <View style={{ flex: 1 }}>
              <Text style={[textStyle("body"), { color: c.ink, fontWeight: checked ? "700" : "500" }]}>{o.label}</Text>
              {o.sublabel ? <Text style={[textStyle("caption"), { color: c.ink2 }]}>{o.sublabel}</Text> : null}
            </View>
            <View
              style={{
                width: size.radio,
                height: size.radio,
                borderRadius: size.radio / 2,
                borderWidth: checked ? 0 : 2,
                borderColor: c.control,
                backgroundColor: checked ? c.accent : "transparent",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {checked ? <Ionicons name="checkmark" size={16} color={c.onAccent} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
