import { useState } from "react";
import { Platform, Pressable, Switch, Text, TextInput, View } from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useTheme, textStyle } from "../../theme/useTheme";
import Button from "./Button";
import ListRow from "./ListRow";

// The rows a form's ListGroup is made of. The web twin is
// client/src/ui/FormRows.jsx.

/** A labelled text field. The label is visible, and is the field's name. */
export function InputRow({ label, first, multiline = false, ...input }) {
  const { c, radius, size, space, scheme } = useTheme();
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderTopColor: c.line, paddingHorizontal: space[7], paddingVertical: space[3], gap: space[1] }}>
      <Text style={[textStyle("caption"), { color: c.ink2, fontWeight: "600" }]}>{label}</Text>
      <TextInput
        keyboardAppearance={scheme}
        accessibilityLabel={label}
        placeholderTextColor={c.ink2}
        multiline={multiline}
        {...input}
        style={[
          {
            minHeight: multiline ? 96 : size.touch,
            paddingHorizontal: space[5],
            borderRadius: radius.button,
            borderWidth: 1,
            borderColor: c.control,
            backgroundColor: c.bg,
            color: c.ink,
            fontSize: 16,
          },
          multiline ? { paddingTop: space[3], paddingBottom: space[3], textAlignVertical: "top" } : null,
        ]}
      />
    </View>
  );
}

/**
 * A labelled switch, with an optional second line that is read as its hint.
 * `onPress` makes the words tappable too, for a switch that can't be turned on
 * from here (its row opens the system settings). The switch itself does the
 * same, so the words stay a single stop for a screen reader.
 */
export function SwitchRow({ label, sublabel, value, onChange, disabled = false, first, onPress }) {
  const { c, size, space } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row", alignItems: "center", gap: space[5], minHeight: sublabel ? size.rowTwoLine : size.row,
        paddingHorizontal: space[7], paddingVertical: space[2], borderTopWidth: first ? 0 : 1, borderTopColor: c.line,
      }}
    >
      <Pressable
        style={{ flex: 1, minHeight: size.touch, justifyContent: "center" }}
        onPress={onPress}
        disabled={!onPress}
        accessible={false}
      >
        <Text style={[textStyle("body"), { color: disabled ? c.ink2 : c.ink }]}>{label}</Text>
        {sublabel ? <Text style={[textStyle("caption"), { color: c.ink2 }]}>{sublabel}</Text> : null}
      </Pressable>
      <Switch
        accessibilityLabel={label}
        accessibilityHint={sublabel}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: c.accent, false: c.control }}
        ios_backgroundColor={c.control}
        thumbColor={c.card}
      />
    </View>
  );
}

/** A row that does something rather than going somewhere: "Add a doctor". */
export function ActionRow({ label, onPress, first }) {
  const { c, size, space } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: size.row, justifyContent: "center", paddingHorizontal: space[7], paddingVertical: space[3],
        borderTopWidth: first ? 0 : 1, borderTopColor: c.line, backgroundColor: pressed ? c.bg : "transparent",
      })}
    >
      <Text style={[textStyle("body"), { color: c.accent, fontWeight: "600" }]}>{label}</Text>
    </Pressable>
  );
}

/**
 * A date or a time. Android opens its own dialog; iOS opens a wheel under the
 * row, which `open` and `onToggle` let a form keep to one at a time. Every
 * turn of the wheel is the value at once, and Done accepts what it shows, so a
 * wheel left on its first position still counts as an answer.
 */
export function PickerRow({ label, first, mode, value, display, placeholder, open, onToggle, onChange, min, max }) {
  const { scheme, space } = useTheme();
  const [start] = useState(() => new Date());
  const shown = value ?? start;

  const press = () => {
    if (Platform.OS !== "android") { onToggle(); return; }
    DateTimePickerAndroid.open({
      value: shown,
      mode,
      minimumDate: min,
      maximumDate: max,
      onChange: (e, d) => { if (e.type === "set" && d) onChange(d); },
    });
  };

  return (
    <>
      <ListRow
        first={first}
        label={label}
        value={display || placeholder}
        chevron
        accessibilityLabel={`${label}, ${display || "not set"}`}
        onPress={press}
      />
      {open && Platform.OS === "ios" ? (
        <View style={{ paddingHorizontal: space[5], paddingBottom: space[3] }}>
          <DateTimePicker
            value={shown}
            mode={mode}
            display="spinner"
            themeVariant={scheme}
            minimumDate={min}
            maximumDate={max}
            onChange={(e, d) => { if (d) onChange(d); }}
          />
          <View style={{ alignItems: "flex-end" }}>
            <Button kind="text" label="Done" onPress={() => { if (!value) onChange(shown); onToggle(); }} />
          </View>
        </View>
      ) : null}
    </>
  );
}
