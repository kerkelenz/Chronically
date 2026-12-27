import { useState } from "react";
import { TextInput, StyleSheet } from "react-native";
import { INK, PLACEHOLDER } from "../theme/surfaces";

/**
 * A field on the auth screens: solid white, directly on the gradient. Focus
 * turns its edge from white to the brand lavender, with a white ring outside
 * it, so it shows against both the field and the gradient. The placeholder is
 * also the field's accessible name.
 */
export default function AuthField({ placeholder, style, ...props }) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      {...props}
      placeholder={placeholder}
      accessibilityLabel={placeholder}
      placeholderTextColor={PLACEHOLDER}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[styles.field, focused && styles.focused, style]}
    />
  );
}

const styles = StyleSheet.create({
  field: {
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    borderRadius: 12,
    // 1 less than before each way: the border is 1 thicker
    paddingHorizontal: 15,
    paddingVertical: 13,
    fontSize: 16,
    fontFamily: "Lato_400Regular",
    color: INK,
  },
  focused: { borderColor: "#7C6BAE", boxShadow: "0 0 0 2px #FFFFFF" },
});
