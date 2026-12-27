// Rules behind problems first seen on a phone, where no test could see them:
// what can be checked without a device is checked here.
import { StyleSheet, ScrollView, Text, useWindowDimensions } from "react-native";
import { render, screen, fireEvent, act, within } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  ActionRow, BackButton, Button, Chip, ConfirmDialog, ListRow, MetricTile, OptionList, PillButton, Screen,
  SectionHeading, SegmentedControl, Sheet, SwitchRow,
} from "../components/ui";
import MetricsLineChart from "../components/MetricsLineChart";
import AdherenceLineChart from "../components/AdherenceLineChart";
import ProfileScreen from "../app/(tabs)/profile";
import { registerAnchor } from "../lib/tipAnchors";
import { setTipsSignedIn, useScreenTips } from "../lib/tipsStore";
import { openSystemOverlay, overlayCount } from "../lib/overlayStack";
import { METRIC_LABELS } from "../theme/metrics";
import { THEME_OPTIONS } from "../theme/scheme";
import { TREND_RANGES, rangeWindow } from "../theme/trendHelpers";
import { space, size } from "../theme/tokens";

jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: jest.fn() }));
jest.mock("react-native-svg", () => require("./support/svgRecorder"));
jest.mock("../lib/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(async () => ({ data: { tipsSeen: {} } })),
    put: jest.fn(async () => ({ data: {} })),
    delete: jest.fn(async () => ({ data: {} })),
  },
}));
jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: { id: 1, username: "Sam", email: "s@x.test", celebratedMilestones: [] }, updateUser: jest.fn(), signOut: jest.fn() }),
}));
jest.mock("../lib/pushNotifications", () => ({
  registerForPushNotifications: jest.fn(async () => ({})),
  getPermissionState: jest.fn(async () => "granted"),
}));
jest.mock("../lib/analytics", () => ({ track: jest.fn() }));

const T = { timeout: 10000 };
const flat = (el) => StyleSheet.flatten(el.props.style) || {};
const HIDDEN = { includeHiddenElements: true };

beforeEach(() => useWindowDimensions.mockReturnValue({ width: 375, height: 812, scale: 3, fontScale: 1 }));

describe("OptionList for assistive tech", () => {
  test("every option is one radio with its full name and state, the two-line one included", async () => {
    render(<OptionList label="Theme" options={THEME_OPTIONS} value="system" onChange={() => {}} />);
    const first = await screen.findByRole("radio", { name: "Match device. Follows your phone's setting", checked: true }, T);
    const all = screen.getAllByRole("radio");
    expect(all).toHaveLength(3);
    expect(all[0]).toBe(first);
    for (const row of all) {
      expect(row.props.accessible).toBe(true);
      // nothing narrows the row, so its frame is the whole width of the list
      expect(flat(row)).not.toHaveProperty("width");
      expect(flat(row)).not.toHaveProperty("alignSelf");
      expect(within(row).queryAllByRole("radio").filter((r) => r !== row)).toHaveLength(0);
    }
    expect(screen.getByRole("radio", { name: "Light", checked: false })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Dark", checked: false })).toBeTruthy();
  });
});

describe("touch targets", () => {
  const slop = (el, a, b) => {
    const s = el.props.hitSlop;
    return typeof s === "number" ? 2 * s : (s?.[a] ?? 0) + (s?.[b] ?? 0);
  };
  const minimum = (style, axis) => Math.max(style[axis] ?? 0, style[axis === "width" ? "minWidth" : "minHeight"] ?? 0);

  test("every pressable in the kit is at least 44 by 44, hit slop included", async () => {
    const f = () => {};
    render(
      <>
        <Button label="A" onPress={f} />
        <Button kind="text" label="B" onPress={f} />
        <Button footer label="C" onPress={f} />
        <PillButton label="D" onPress={f} />
        <BackButton onPress={f} />
        <SectionHeading title="t" action="E" onAction={f} />
        <SegmentedControl label="s" options={[{ value: 1, label: "F" }, { value: 2, label: "G" }]} value={1} onChange={f} />
        <OptionList label="o" options={THEME_OPTIONS} value="light" onChange={f} />
        <ListRow label="H" onPress={f} />
        <ActionRow label="I" onPress={f} />
        <Chip label="J" onPress={f} />
        <Chip label="K" variant="metric" onPress={f} />
        <Chip label="L" variant="outline" onPress={f} onRemove={f} />
        <Chip label="M" onRemove={f} />
        <Sheet visible title="sheet" onCancel={f} onSave={f} />
        <ConfirmDialog visible title="dialog" confirmLabel="N" onConfirm={f} onCancel={f} />
      </>,
    );
    await screen.findByRole("button", { name: "A" }, T);
    const targets = [...screen.getAllByRole("button", HIDDEN), ...screen.getAllByRole("radio", HIDDEN)];
    expect(targets.length).toBe(22);
    for (const el of targets) {
      const name = el.props.accessibilityLabel ?? "a text button";
      const style = flat(el);
      let height = minimum(style, "height");
      if (!height) { // a segment fills its trough
        let trough = el.parent;
        while (typeof trough.type !== "string") trough = trough.parent;
        height = minimum(flat(trough), "height") - 2 * (flat(trough).padding ?? 0);
      }
      expect([name, height + slop(el, "top", "bottom") >= size.touch]).toEqual([name, true]);
      // a row or a segment takes its width from its container; the rest have their own
      const wide = style.flex === 1 || style.alignSelf === "stretch" || ["radio"].includes(el.props.accessibilityRole) || style.borderTopColor;
      const padded = Math.max(minimum(style, "width"), 2 * (style.paddingHorizontal ?? 0) + 8);
      if (!wide) expect([name, padded + slop(el, "left", "right") >= size.touch]).toEqual([name, true]);
    }
  });

  test("the tappable words of a switch row are 44 tall", async () => {
    render(<SwitchRow label="Notifications" value={false} onChange={() => {}} onPress={() => {}} />);
    const words = (await screen.findByText("Notifications", {}, T)).parent;
    let box = words;
    while (flat(box).minHeight === undefined) box = box.parent;
    expect(flat(box)).toEqual(expect.objectContaining({ minHeight: size.touch, flex: 1 }));
  });
});

describe("MetricTile: the word and the bars share one row", () => {
  // each label's width at metricValue (20/700, tracking -0.2) in San Francisco,
  // measured with AppKit; jest has no text layout of its own
  const WIDTH = {
    "Very Severe": 110.2, Severe: 63.6, Moderate: 88.9, Light: 47, "Very Light": 93.7, "Very Low": 84.5, Low: 37.8,
    Okay: 47.4, Good: 49.6, Great: 51.3, Exhausted: 97.5, Drained: 72.3, Full: 32.7, High: 43.4, Mild: 39.3, Calm: 47.6,
    None: 48.8, Poor: 43, Fair: 34.1, "Barely slept": 108.7, Poorly: 59, Well: 39.3, Wonderfully: 112.6,
  };
  const EVERY = Object.entries(METRIC_LABELS).flatMap(([m, l]) => Object.keys(l).map((v) => [l[v], m, Number(v)]));

  test.each(EVERY)("%s (%s) fits a 163-wide tile on one line, never cut", (label, metric, value) => {
    render(<MetricTile metric={metric} value={value} week={[1, 2, 3, 4, 5, 3, value]} />);
    const row = flat(screen.getByTestId("metric-value"));
    const word = screen.getByText(label);
    expect(row.flexDirection).toBe("row");
    expect(row.flexWrap).toBeUndefined();
    expect(word.props.numberOfLines).toBe(1);
    expect(word.props.adjustsFontSizeToFit).toBe(true);
    const room = 163 - 2 * space[6] - 53 - row.gap;
    expect(WIDTH[label] * word.props.minimumFontScale).toBeLessThanOrEqual(room);
  });

  test("larger text that is not an accessibility size: still one row, and it can shrink as far", async () => {
    useWindowDimensions.mockReturnValue({ width: 375, height: 812, scale: 3, fontScale: 1.353 });
    render(<MetricTile metric="sleep" value={5} />);
    const word = await screen.findByText("Wonderfully", {}, T);
    expect(flat(screen.getByTestId("metric-value")).flexDirection).toBe("row");
    expect(WIDTH.Wonderfully * 1.353 * word.props.minimumFontScale).toBeLessThanOrEqual(74);
  });

  test("at an accessibility size the bars go below the word", async () => {
    useWindowDimensions.mockReturnValue({ width: 375, height: 812, scale: 3, fontScale: 1.786 });
    render(<MetricTile metric="sleep" value={5} />);
    await screen.findByText("Wonderfully", {}, T);
    expect(flat(screen.getByTestId("metric-value")).flexDirection).toBeUndefined();
  });

  test("the tile fills its row's height and keeps the value at the bottom", async () => {
    render(<MetricTile metric="sleep" value={5} />);
    expect(flat(await screen.findByLabelText("Sleep today: Wonderfully", {}, T)).flexGrow).toBe(1);
    expect(flat(screen.getByTestId("metric-value")).marginTop).toBe("auto");
  });
});

describe("Screen and Sheet", () => {
  // the hook's values, so a screen inside a full-screen modal gets them too
  test.each([["with a footer", <Text key="f">Save</Text>, 34], ["without one", undefined, 0]])(
    "a screen %s keeps clear of the safe areas", async (_, footer, bottom) => {
      const insets = { top: 62, left: 3, right: 5, bottom: 34 };
      render(
        <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 440, height: 956 }, insets }}>
          <Screen footer={footer}><Text>Content</Text></Screen>
        </SafeAreaProvider>,
      );
      await screen.findByText("Content", {}, T);
      expect(flat(screen.getByTestId("screen-safe-area"))).toEqual(expect.objectContaining({
        paddingTop: 62, paddingLeft: 3, paddingRight: 5, paddingBottom: bottom,
      }));
    },
  );

  test("the wash is behind the scrolling content, not in it", async () => {
    render(<Screen wash><Text>Content</Text></Screen>);
    await screen.findByText("Content", {}, T);
    const wash = screen.getByTestId("screen-wash", HIDDEN);
    for (let p = wash.parent; p; p = p.parent) expect(p.type).not.toBe(ScrollView);
    expect(within(screen.UNSAFE_getByType(ScrollView)).queryByTestId("screen-wash", HIDDEN)).toBeNull();
  });

  test("a sheet's body ends 20 clear of the bottom, and its card gives way to the keyboard", async () => {
    render(<Sheet visible title="Sample" onCancel={() => {}}><Text>Last</Text></Sheet>);
    await screen.findByText("Last", {}, T);
    const body = screen.UNSAFE_getByType(ScrollView);
    expect(StyleSheet.flatten(body.props.contentContainerStyle).paddingBottom).toBe(space[8]); // the mock's inset is 0
    const card = screen.UNSAFE_root.findAll((n) => n.props?.accessibilityViewIsModal && typeof n.type === "string")[0];
    expect(flat(card).flexShrink).toBe(1);
  });
});

describe("chart dates are never clipped", () => {
  const texts = () => screen.UNSAFE_root.findAll((n) => n.type === "svg-text" && /^[A-Z][a-z]{2} \d/.test(String(n.props.children)));
  const inside = (width) => texts().forEach((t) => {
    const w = String(t.props.children).length * 6; // the average character at 11 is about 6
    const right = t.props.textAnchor === "end" ? t.props.x : t.props.x + w / 2;
    expect([t.props.children, right <= width]).toEqual([t.props.children, true]);
  });

  test.each(TREND_RANGES.map((r) => [r.label, r.days]))("Trends, %s", (_, days) => {
    const win = rangeWindow("2026-12-26", days);
    render(<MetricsLineChart data={[{ x: win.days - 1, date: "2026-12-26", mood: 4 }]} width={311} win={win} shown={["mood"]} />);
    expect(texts().length).toBeGreaterThan(1);
    expect(texts().at(-1).props.children).toBe("Dec 26");
    inside(311);
  });

  test("daily adherence", () => {
    const data = Array.from({ length: 10 }, (_, i) => ({ date: `2026-12-${17 + i}`, percentage: 80 }));
    render(<AdherenceLineChart data={data} width={311} />);
    expect(texts().at(-1).props.children).toBe("Dec 26");
    inside(311);
  });
});

describe("Profile", () => {
  test("goes to its top when it gains focus", async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype ?? {}, "scrollTo").mockImplementation(() => {});
    render(<ProfileScreen />);
    await screen.findByRole("header", { name: "Profile" }, T);
    expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
    scrollTo.mockRestore();
  });
});

describe("tips wait for nobody", () => {
  let unregister;
  function Visit() {
    const tips = useScreenTips("trends");
    return <Screen><Text>{tips.show ? "tip" : "no tip"}</Text></Screen>;
  }
  const pause = (ms) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

  beforeEach(async () => {
    unregister = registerAnchor("trends.range", { current: { measureInWindow: (cb) => cb(20, 120, 200, 40) } });
    await act(async () => { setTipsSignedIn(true); });
  });
  afterEach(() => { unregister(); setTipsSignedIn(false); });

  test("untouched, the tip shows", async () => {
    render(<Visit />);
    expect(await screen.findByText("tip", {}, T)).toBeTruthy();
  });

  test("after a touch it doesn't, for the rest of that visit; the next visit has it", async () => {
    const visit = render(<Visit />);
    await screen.findByText("no tip", {}, T);
    fireEvent(screen.getByTestId("screen"), "touchStart");
    await pause(900);
    expect(screen.getByText("no tip")).toBeTruthy();
    visit.unmount();
    render(<Visit />);
    expect(await screen.findByText("tip", {}, T)).toBeTruthy();
  });

  test("never while the share sheet is up, even if it doesn't say when it closes", async () => {
    let close;
    act(() => { close = openSystemOverlay(); });
    render(<Visit />);
    await pause(900);
    expect(screen.getByText("no tip")).toBeTruthy();
    expect(overlayCount()).toBe(1);
    // a touch can only reach the screen once the sheet has gone
    act(() => { fireEvent(screen.getByTestId("screen"), "touchStart"); });
    expect(overlayCount()).toBe(0);
    act(() => { close(); });
    expect(overlayCount()).toBe(0);
  });
});
