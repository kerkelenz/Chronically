import { useState } from "react";
import { Modal, StyleSheet, TextInput } from "react-native";
import { render, screen, fireEvent, act } from "@testing-library/react-native";
import { Button, SegmentedControl, OptionList, MetricTile, Sheet, ConfirmDialog, ListRow, Screen, SectionHeading, LargeTitle } from "../components/ui";
import { colors, metricColors } from "../theme/tokens";

// a host element sits inside something pressable when an ancestor has onPress
const insidePressable = (node) => {
  for (let p = node.parent; p; p = p.parent) if (typeof p.props?.onPress === "function") return true;
  return false;
};

describe("Button", () => {
  test("busy disables it and changes its label", async () => {
    const onPress = jest.fn();
    render(<Button label="Save" busyLabel="Saving…" onPress={onPress} />);
    expect(await screen.findByRole("button", { name: "Save", disabled: false }, { timeout: 10000 })).toBeTruthy();

    screen.rerender(<Button label="Save" busyLabel="Saving…" busy onPress={onPress} />);
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    const busy = await screen.findByRole("button", { name: "Saving…" }, { timeout: 10000 });
    expect(busy.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true, busy: true }));
    fireEvent.press(busy);
    expect(onPress).not.toHaveBeenCalled();
  });
});

const RANGES = [{ value: "week", label: "Week" }, { value: "month", label: "Month" }, { value: "year", label: "Year" }];
function Segments() {
  const [value, setValue] = useState("week");
  return <SegmentedControl label="Range" options={RANGES} value={value} onChange={setValue} />;
}

describe("SegmentedControl", () => {
  test("reports the selected segment and changes on press", async () => {
    render(<Segments />);
    expect(await screen.findByRole("button", { name: "Week", selected: true }, { timeout: 10000 })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Month", selected: false })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Month" }));
    expect(await screen.findByRole("button", { name: "Month", selected: true }, { timeout: 10000 })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Week", selected: false })).toBeTruthy();
  });
});

const ANSWERS = [
  { value: 1, label: "Very Severe", level: 1 },
  { value: 2, label: "Severe", level: 2 },
  { value: 3, label: "Moderate", level: 3 },
];
function Answers() {
  const [value, setValue] = useState(null);
  return <OptionList label="How is your pain?" options={ANSWERS} value={value} onChange={setValue} />;
}

describe("OptionList", () => {
  test("rows are radios in a radiogroup, and one is checked at a time", async () => {
    render(<Answers />);
    // the group itself isn't `accessible` (that would merge its rows into one
    // element for VoiceOver), so role queries skip it: find it by its label
    const group = await screen.findByLabelText("How is your pain?", {}, { timeout: 10000 });
    expect(group.props.accessibilityRole).toBe("radiogroup");
    expect(screen.getAllByRole("radio", { checked: false })).toHaveLength(3);

    fireEvent.press(screen.getByRole("radio", { name: "Severe" }));
    expect(await screen.findByRole("radio", { name: "Severe", checked: true }, { timeout: 10000 })).toBeTruthy();

    fireEvent.press(screen.getByRole("radio", { name: "Moderate" }));
    expect(await screen.findByRole("radio", { name: "Moderate", checked: true }, { timeout: 10000 })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Severe", checked: false })).toBeTruthy();
    expect(screen.getAllByRole("radio", { checked: true })).toHaveLength(1);
  });
});

describe("MetricTile", () => {
  test("renders — for an absent value, never 0", async () => {
    render(<MetricTile metric="appetite" value={null} week={[3, null, 0, 2, 4, null, null]} />);
    expect(await screen.findByText("—", {}, { timeout: 10000 })).toBeTruthy();
    expect(screen.queryByText("0")).toBeNull();
    expect(screen.getByLabelText("Appetite today: not logged")).toBeTruthy();
  });

  test("names today's value in words, on the 5 = best scale", async () => {
    render(<MetricTile metric="pain" value={1} week={[1, 2, 3, 4, 5, 2, 1]} />);
    expect(await screen.findByLabelText("Pain today: Very Severe", {}, { timeout: 10000 })).toBeTruthy();
  });

  const barStyles = () => screen.getByTestId("metric-bars").children.map((b) => StyleSheet.flatten(b.props.style));

  test("draws seven bars of fixed width, only today's in the metric colour", async () => {
    render(<MetricTile metric="mood" value={4} week={[1, null, 3, 5, 2, 4, 4]} />);
    await screen.findByTestId("metric-bars", {}, { timeout: 10000 });
    const bars = barStyles();
    expect(bars.map((b) => b.width)).toEqual(Array(7).fill(5));
    expect(bars.map((b) => b.height)).toEqual([8, 3, 16, 24, 12, 20, 20]);
    expect(bars.map((b) => b.backgroundColor)).toEqual([...Array(6).fill(colors.light.track), metricColors.light.mood]);
    expect(bars.every((b) => b.flex === undefined)).toBe(true); // never stretched
  });

  test("no value: — and no bar in the metric colour", async () => {
    render(<MetricTile metric="mood" value={null} week={[1, 2, 3, 4, 5, 2, null]} />);
    expect(await screen.findByText("—", {}, { timeout: 10000 })).toBeTruthy();
    const bars = barStyles();
    expect(bars).toHaveLength(7);
    expect(bars.every((b) => b.backgroundColor === colors.light.track)).toBe(true);
    expect(bars[6].height).toBe(3);
  });
});

describe("Sheet", () => {
  const open = (props = {}) =>
    render(
      <Sheet visible title="Sample sheet" onCancel={props.onCancel ?? jest.fn()} onSave={props.onSave ?? jest.fn()} {...props}>
        <TextInput accessibilityLabel="Note" />
      </Sheet>,
    );

  test("a modal card with its title as a header, Cancel and Save", async () => {
    const onCancel = jest.fn();
    const onSave = jest.fn();
    open({ onCancel, onSave });
    expect(await screen.findByRole("header", { name: "Sample sheet" }, { timeout: 10000 })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test("Android back cancels it", async () => {
    const onCancel = jest.fn();
    open({ onCancel });
    await screen.findByRole("header", { name: "Sample sheet" }, { timeout: 10000 });
    act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose());
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  test("the card is modal for screen readers and the scrim is a sibling, not its parent", async () => {
    open();
    await screen.findByRole("header", { name: "Sample sheet" }, { timeout: 10000 });
    const cards = screen.UNSAFE_root.findAll((n) => n.props?.accessibilityViewIsModal === true && typeof n.type === "string");
    expect(cards).toHaveLength(1);
    expect(insidePressable(cards[0])).toBe(false);
    const scrims = screen.UNSAFE_root.findAll((n) => n.props?.accessible === false && typeof n.props?.onPress === "function");
    expect(scrims.length).toBeGreaterThan(0);
  });

  test("busy relabels Save and disables it", async () => {
    open({ busy: true });
    const save = await screen.findByRole("button", { name: "Saving…" }, { timeout: 10000 });
    expect(save.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
  });

  test("an error is an alert above the body", async () => {
    open({ error: "That didn't save." });
    expect(await screen.findByRole("alert", { name: "That didn't save." }, { timeout: 10000 })).toBeTruthy();
  });
});

describe("ConfirmDialog", () => {
  test("confirm and cancel are two separate buttons that call the right handler", async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    render(
      <ConfirmDialog visible title="Remove this?" message="Sample message." confirmLabel="Remove" destructive
        onConfirm={onConfirm} onCancel={onCancel} />,
    );
    const remove = await screen.findByRole("button", { name: "Remove" }, { timeout: 10000 });
    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(remove).not.toBe(cancel);
    fireEvent.press(remove);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.press(cancel);
    expect(onCancel).toHaveBeenCalledTimes(1);

    const cards = screen.UNSAFE_root.findAll((n) => n.props?.accessibilityViewIsModal === true && typeof n.type === "string");
    expect(cards).toHaveLength(1);
    expect(insidePressable(cards[0])).toBe(false);
  });

  test("Android back cancels it", async () => {
    const onCancel = jest.fn();
    render(<ConfirmDialog visible title="Remove this?" confirmLabel="Remove" onConfirm={jest.fn()} onCancel={onCancel} />);
    await screen.findByRole("header", { name: "Remove this?" }, { timeout: 10000 });
    act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose());
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe("ListRow", () => {
  const colorOf = (el) => [].concat(el.props.style).flat().reduce((acc, s) => ({ ...acc, ...(s || {}) }), {}).color;

  test("disabled: not pressable, exposed as disabled, label in ink2", async () => {
    const onPress = jest.fn();
    render(<ListRow label="Doctor report" value="Preparing…" onPress={onPress} disabled first />);
    const row = await screen.findByRole("button", { name: /Doctor report/ }, { timeout: 10000 });
    expect(row.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    fireEvent.press(row);
    expect(onPress).not.toHaveBeenCalled();
    expect(colorOf(screen.getByText("Doctor report"))).toBe(colors.light.ink2);
  });

  test("an enabled row presses and keeps its label in ink", async () => {
    const onPress = jest.fn();
    render(<ListRow label="History" onPress={onPress} first />);
    fireEvent.press(await screen.findByRole("button", { name: "History" }, { timeout: 10000 }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(colorOf(screen.getByText("History"))).toBe(colors.light.ink);
  });

  test("a labelled row with nothing to press is one element with that name", async () => {
    render(<ListRow label="Energy" value="3.7 vs 2.8" accessibilityLabel="Energy averaged 3.7" first />);
    const el = await screen.findByLabelText("Energy averaged 3.7", {}, { timeout: 10000 });
    expect(el.props.accessible).toBe(true);
  });
});

describe("the wash and text on the background", () => {
  const flat = (el) => [].concat(el.props.style).flat(Infinity).reduce((acc, st) => ({ ...acc, ...(st || {}) }), {});

  test("Screen wash renders the wash layer, hidden from assistive tech and touches", async () => {
    render(<Screen wash><LargeTitle title="Today" /></Screen>);
    // hidden from assistive tech, so only a query that includes hidden elements finds it
    const layer = await screen.findByTestId("screen-wash", { includeHiddenElements: true }, { timeout: 10000 });
    expect(screen.queryByTestId("screen-wash")).toBeNull();
    expect(layer.props.accessibilityElementsHidden).toBe(true);
    expect(layer.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(layer.props.pointerEvents).toBe("none");
    expect(screen.getByRole("header", { name: "Today" })).toBeTruthy();
  });

  test("Screen without wash renders none", async () => {
    render(<Screen><LargeTitle title="Today" /></Screen>);
    await screen.findByRole("header", { name: "Today" }, { timeout: 10000 });
    expect(screen.queryByTestId("screen-wash", { includeHiddenElements: true })).toBeNull();
  });

  test("a SectionHeading action uses onBgLink; a LargeTitle overline uses onBg2", async () => {
    render(
      <Screen>
        <LargeTitle title="Today" overline="Saturday, Dec 26" />
        <SectionHeading title="This morning" action="Trends" onAction={() => {}} />
      </Screen>,
    );
    expect(flat(await screen.findByText("Trends", {}, { timeout: 10000 })).color).toBe(colors.light.onBgLink);
    expect(flat(screen.getByText("Saturday, Dec 26")).color).toBe(colors.light.onBg2);
  });

  test("a text Button on the background takes onBgLink with tone=\"onBackground\"; otherwise accent", async () => {
    render(
      <>
        <Button kind="text" tone="onBackground" label="Close" onPress={() => {}} />
        <Button kind="text" label="Edit" onPress={() => {}} />
      </>,
    );
    expect(flat(await screen.findByText("Close", {}, { timeout: 10000 })).color).toBe(colors.light.onBgLink);
    expect(flat(screen.getByText("Edit")).color).toBe(colors.light.accent);
  });
});

describe("Button pressed", () => {
  const colorOf = (el) => [].concat(el.props.style).flat(Infinity).reduce((acc, st) => ({ ...acc, ...(st || {}) }), {});
  test("a pressed soft button exposes selected and fills with the accent; unpressed does not", async () => {
    const { rerender } = render(<Button kind="soft" label="About right" pressed={false} onPress={() => {}} />);
    let btn = await screen.findByRole("button", { name: "About right" }, { timeout: 10000 });
    expect(btn.props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
    expect(colorOf(btn).backgroundColor).toBe(colors.light.accentSoft);
    rerender(<Button kind="soft" label="About right" pressed onPress={() => {}} />);
    btn = screen.getByRole("button", { name: "About right", selected: true });
    expect(colorOf(btn).backgroundColor).toBe(colors.light.accent);
    expect(colorOf(screen.getByText("About right")).color).toBe(colors.light.onAccent);
  });
  test("without the prop there is no selected state at all", async () => {
    render(<Button kind="soft" label="Plain" onPress={() => {}} />);
    const btn = await screen.findByRole("button", { name: "Plain" }, { timeout: 10000 });
    expect(btn.props.accessibilityState.selected).toBeUndefined();
  });
});
