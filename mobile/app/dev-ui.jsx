import { useState } from "react";
import { View, Text, TextInput, Pressable } from "react-native";
import { Redirect, useRouter } from "expo-router";
import {
  Screen, LargeTitle, Card, ListGroup, ListRow, SectionHeading, Button, PillButton,
  SegmentedControl, OptionList, MetricTile, ProgressBar, Chip, Sheet, ConfirmDialog,
  BackButton, InputRow, SwitchRow, ActionRow, PickerRow,
} from "../components/ui";
import { useTheme, textStyle } from "../theme/useTheme";
import { useThemeSetting } from "../theme/scheme";

// Development only: outside __DEV__ this route sends you home, and the only
// link to it (at the bottom of Profile) renders only in __DEV__. Sample text
// is fake on purpose.
const SAMPLE_TILES = [
  { metric: "pain", value: 1, week: [2, 3, 3, null, 4, 2, 1] },
  { metric: "mood", value: 4, week: [3, 3, 4, 4, null, 3, 4] },
  { metric: "energy", value: 2, week: [2, 2, 3, 2, 1, 2, 2] },
  { metric: "anxiety", value: 5, week: [4, 4, 5, 3, 4, 5, 5] },
  { metric: "appetite", value: null, week: [3, 4, 3, 3, null, 4, null] },
  { metric: "sleep", value: 3, week: [3, null, 2, 3, 4, 3, 3] },
];
const RANGES = [{ value: "week", label: "Week" }, { value: "month", label: "Month" }, { value: "year", label: "Year" }];
const OPTIONS = [
  { value: 1, label: "Sample answer one", level: 1 },
  { value: 2, label: "Sample answer two", level: 2 },
  { value: 3, label: "Sample answer three", level: 3 },
  { value: 4, label: "Sample answer four", level: 4 },
  { value: 5, label: "Sample answer five", level: 5 },
];

function Initials() {
  const { c, radius, size } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Sample profile"
      style={{
        width: size.iconButton, height: size.iconButton, borderRadius: radius.round,
        backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center",
      }}
    >
      <Text style={{ color: c.accentSoftInk, fontWeight: "700", fontSize: 15 }}>AB</Text>
    </Pressable>
  );
}

function Gallery() {
  const { c, m, radius, size, space, scheme } = useTheme();
  const { setSetting } = useThemeSetting();
  const router = useRouter();
  const [on, setOn] = useState(false);
  const [date, setDate] = useState(null);
  const [dateOpen, setDateOpen] = useState(false);
  const [range, setRange] = useState("week");
  const [answer, setAnswer] = useState(3);
  const [chips, setChips] = useState(["Sample tag", "Another tag", "Third tag"]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  // the gallery starts plain; this shows the wash the main screens use
  const [background, setBackground] = useState("plain");

  const save = () => {
    setBusy(true);
    setTimeout(() => { setBusy(false); setSheetOpen(false); }, 900);
  };

  return (
    <Screen wash={background === "wash"}>
      <BackButton onPress={() => router.back()} />
      <LargeTitle overline="Sample overline" title="Gallery" trailing={<Initials />} />

      <SegmentedControl
        label="Background"
        options={[{ value: "plain", label: "Plain" }, { value: "wash", label: "Wash" }]}
        value={background}
        onChange={setBackground}
      />
      <SegmentedControl
        label="Scheme"
        options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]}
        value={scheme}
        onChange={setSetting}
      />

      <Card>
        <Text style={[textStyle("cardTitle"), { color: c.ink, marginBottom: space[5] }]}>Sample card</Text>
        <Text style={[textStyle("secondary"), { color: c.ink3, marginBottom: space[7] }]}>
          Placeholder body text for the card. Nothing here is real.
        </Text>
        <View style={{ flexDirection: "row", gap: space[5], flexWrap: "wrap" }}>
          <Button kind="primary" label="Primary action" onPress={() => {}} />
          <Button kind="soft" label="Soft action" onPress={() => {}} />
        </View>
      </Card>

      <SectionHeading title="Metric tiles" action="Sample link" onAction={() => {}} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[5] }}>
        {SAMPLE_TILES.map((t) => (
          <View key={t.metric} style={{ width: "47%", flexGrow: 1 }}>
            <MetricTile {...t} />
          </View>
        ))}
      </View>

      <ListGroup label="Sample group">
        <ListRow first label="Plain row" onPress={() => {}} chevron />
        <ListRow label="Row with value" value="Sample value" onPress={() => {}} chevron />
        <ListRow label="Row with sublabel" sublabel="A second, smaller line" trailing={<PillButton label="Open" kind="soft" onPress={() => {}} />} />
        <ListRow label="Destructive row" destructive onPress={() => setConfirmOpen(true)} />
      </ListGroup>

      <SegmentedControl label="Sample range" options={RANGES} value={range} onChange={setRange} />

      <OptionList label="Sample question" options={OPTIONS} value={answer} onChange={setAnswer} />

      <Card>
        <Text style={[textStyle("caption"), { color: c.ink2, marginBottom: space[3] }]}>3 of 5 sample steps</Text>
        <ProgressBar value={3} max={5} label="3 of 5 sample steps" />
      </Card>

      <View style={{ flexDirection: "row", gap: space[3], flexWrap: "wrap" }}>
        {chips.map((label) => (
          <Chip key={label} label={label} onRemove={() => setChips((cs) => cs.filter((x) => x !== label))} />
        ))}
      </View>

      <ListGroup label="Sample form">
        <InputRow first label="Sample field" value={note} onChangeText={setNote} placeholder="Type anything" />
        <PickerRow
          label="Sample date" mode="date" value={date} display={date?.toLocaleDateString()} placeholder="Not set"
          open={dateOpen} onToggle={() => setDateOpen(!dateOpen)} onChange={setDate}
        />
        <SwitchRow label="Switch on or off" value={on} onChange={setOn} />
        <SwitchRow label="Switch on, disabled" sublabel="A second, smaller line" value onChange={() => {}} disabled />
        <ActionRow label="Sample action" onPress={() => {}} />
      </ListGroup>

      <View style={{ flexDirection: "row", gap: space[3], flexWrap: "wrap" }}>
        <Chip label="Toggle" selected={on} onPress={() => setOn(!on)} />
        <Chip label="Toggle off" onPress={() => {}} />
        <Chip label="Symptom" variant="outline" selected onPress={() => {}} />
        <Chip label="Symptom off" variant="outline" onPress={() => {}} />
        <Chip label="Mood" variant="metric" swatchColor={m.mood} selected onPress={() => {}} />
        <Chip label="Sleep" variant="metric" swatchColor={m.sleep} selected onPress={() => {}} />
        <Chip label="Pain" variant="metric" onPress={() => {}} />
      </View>

      <View style={{ flexDirection: "row", gap: space[5], flexWrap: "wrap" }}>
        <Button label="Save" busy busyLabel="Saving…" />
        <Button kind="soft" label="Disabled" disabled />
        <Button kind="soft" label="Pressed" pressed onPress={() => {}} />
        <Button kind="text" label="Text on background" tone="onBackground" onPress={() => {}} />
      </View>

      <View style={{ flexDirection: "row", gap: space[5], flexWrap: "wrap" }}>
        <Button kind="primary" label="Open sheet" onPress={() => setSheetOpen(true)} />
        <Button kind="destructive" label="Open confirm" onPress={() => setConfirmOpen(true)} />
      </View>
      <Button kind="primary" footer label="Back to Profile" onPress={() => router.back()} />

      <Sheet visible={sheetOpen} title="Sample sheet" onCancel={() => setSheetOpen(false)} onSave={save} busy={busy}>
        <ListGroup label="Sample fields">
          <View style={{ padding: space[7], gap: space[2] }}>
            <Text style={[textStyle("caption"), { color: c.ink2 }]}>Sample note</Text>
            <TextInput
              keyboardAppearance={scheme}
              value={note}
              onChangeText={setNote}
              placeholder="Type anything"
              placeholderTextColor={c.ink2}
              accessibilityLabel="Sample note"
              style={{
                minHeight: size.touch, paddingHorizontal: space[5], borderRadius: radius.button,
                borderWidth: 1, borderColor: c.control, backgroundColor: c.bg, color: c.ink, fontSize: 16,
              }}
            />
          </View>
        </ListGroup>
      </Sheet>

      <ConfirmDialog
        visible={confirmOpen}
        title="Remove the sample?"
        message="This is placeholder text for a confirmation."
        confirmLabel="Remove"
        destructive
        onConfirm={() => setConfirmOpen(false)}
        onCancel={() => setConfirmOpen(false)}
      />
    </Screen>
  );
}

export default function DevUiScreen() {
  if (!__DEV__) return <Redirect href="/(tabs)" />;
  return <Gallery />;
}
