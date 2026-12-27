import { Text, TextInput, Switch, StyleSheet, StatusBar, Appearance } from "react-native";
import { render, renderHook, screen, fireEvent, waitFor, act } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import useColorScheme from "react-native/Libraries/Utilities/useColorScheme";
import { ThemeProvider, SystemChrome, useScheme } from "../theme/scheme";
import { useTheme } from "../theme/useTheme";
import { colors } from "../theme/tokens";
import {
  Screen as UiScreen, LargeTitle, BackButton, Card, ListGroup, ListRow, InputRow, SwitchRow, ActionRow, PickerRow,
  SectionHeading, Button, PillButton, SegmentedControl, OptionList, MetricTile, ProgressBar, Chip, Sheet, ConfirmDialog,
} from "../components/ui";
import ErrorBoundary from "../components/ErrorBoundary";
import ProfileScreen from "../app/(tabs)/profile";
import LandingScreen from "../app/(auth)/landing";
import LoginScreen from "../app/(auth)/login";
import RegisterScreen from "../app/(auth)/register";
import ForgotPasswordScreen from "../app/(auth)/forgot-password";

const mockAuth = {
  user: { id: 1, username: "Megan", email: "m@x.test", celebratedMilestones: [], trackingMode: "both" },
  updateUser: jest.fn(), signOut: jest.fn(), signIn: jest.fn(),
};
jest.mock("react-native/Libraries/Utilities/useColorScheme", () => ({ __esModule: true, default: jest.fn() }));
jest.mock("../lib/api", () => ({
  __esModule: true,
  default: { get: jest.fn(async () => ({ data: {} })), put: jest.fn(), post: jest.fn(), delete: jest.fn() },
  resendVerification: jest.fn(),
}));
jest.mock("../context/AuthContext", () => ({ useAuth: () => mockAuth }));
jest.mock("../lib/pushNotifications", () => ({
  registerForPushNotifications: jest.fn(), getPermissionState: jest.fn(async () => "granted"),
}));
jest.mock("../lib/analytics", () => ({ track: jest.fn() }));
jest.mock("../components/FloatingPetals", () => () => null); // placed at random

const T = { timeout: 10000 };
const KEY = "theme_setting";

beforeEach(async () => {
  useColorScheme.mockReturnValue("light");
  await AsyncStorage.clear();
});
afterEach(() => jest.restoreAllMocks());

// what the screen reads: the scheme, and the background that goes with it
function Probe() {
  const { c, scheme } = useTheme();
  return <Text>{`${scheme} ${c.bg}`}</Text>;
}
const shows = (scheme) => screen.findByText(`${scheme} ${colors[scheme].bg}`, {}, T);

describe("useScheme", () => {
  test.each([["dark", "light", "dark"], ["light", "dark", "light"], ["system", "dark", "dark"], [null, "light", "light"]])(
    "stored %s on a %s phone is %s", async (stored, device, want) => {
      useColorScheme.mockReturnValue(device);
      if (stored) await AsyncStorage.setItem(KEY, stored);
      render(<ThemeProvider><Probe /></ThemeProvider>);
      expect(await shows(want)).toBeTruthy();
    },
  );

  test("a phone that doesn't say is light, and so is anything but dark", () => {
    for (const device of [null, undefined, "unspecified"]) {
      useColorScheme.mockReturnValue(device);
      expect(renderHook(() => useScheme()).result.current).toBe("light");
    }
  });

  test("nothing is drawn, and the app isn't ready, until the stored choice is known", async () => {
    await AsyncStorage.setItem(KEY, "dark");
    const onReady = jest.fn();
    render(<ThemeProvider onReady={onReady}><Probe /></ThemeProvider>);
    expect(screen.toJSON()).toBeNull();
    expect(onReady).not.toHaveBeenCalled();
    expect(await shows("dark")).toBeTruthy();
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  test("storage that throws means match the device, without an error", async () => {
    AsyncStorage.getItem.mockRejectedValueOnce(new Error("no storage"));
    useColorScheme.mockReturnValue("dark");
    render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(await shows("dark")).toBeTruthy();
  });
});

describe("Profile: Theme", () => {
  async function open() {
    render(<ThemeProvider><Probe /><ProfileScreen /></ThemeProvider>);
    await screen.findByRole("button", { name: /^Theme, / }, T);
    await act(async () => {}); // the permission lookup lands
  }

  test("shows the current choice", async () => {
    await AsyncStorage.setItem(KEY, "light");
    await open();
    expect(screen.getByRole("button", { name: "Theme, Light" })).toBeTruthy();
    expect(screen.getByText("Appearance")).toBeTruthy();
  });

  test("Match device until something is chosen; Dark applies at once and is kept", async () => {
    await open();
    fireEvent.press(screen.getByRole("button", { name: "Theme, Match device" }));
    const system = screen.getByRole("radio", { name: "Match device. Follows your phone's setting" });
    expect(system.props.accessibilityState.checked).toBe(true);
    fireEvent.press(screen.getByRole("radio", { name: "Dark" }));
    expect(await shows("dark")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Theme, Dark" })).toBeTruthy();
    await waitFor(async () => expect(await AsyncStorage.getItem(KEY)).toBe("dark"), T);
  });

  test("a choice that can't be kept still applies", async () => {
    await open();
    AsyncStorage.setItem.mockRejectedValueOnce(new Error("full"));
    fireEvent.press(screen.getByRole("button", { name: "Theme, Match device" }));
    fireEvent.press(screen.getByRole("radio", { name: "Dark" }));
    expect(await shows("dark")).toBeTruthy();
  });
});

describe("what the system draws", () => {
  async function chrome(props, stored) {
    if (stored) await AsyncStorage.setItem(KEY, stored);
    const set = jest.spyOn(Appearance, "setColorScheme").mockImplementation(() => {});
    render(<ThemeProvider><Probe /><SystemChrome {...props} /></ThemeProvider>);
    await screen.findByText(/#/, {}, T);
    return { bar: screen.UNSAFE_getByType(StatusBar).props.barStyle, set: set.mock.lastCall[0] };
  }
  test("in the app the status bar and the keyboard follow the choice", async () => {
    expect(await chrome({ onAuth: false }, "dark")).toEqual({ bar: "light-content", set: "dark" });
  });
  test("matching the device leaves the system to itself", async () => {
    useColorScheme.mockReturnValue("dark");
    expect(await chrome({ onAuth: false })).toEqual({ bar: "light-content", set: null });
  });
  test("the auth screens stay light, whatever was chosen", async () => {
    useColorScheme.mockReturnValue("dark");
    expect(await chrome({ onAuth: true }, "dark")).toEqual({ bar: "dark-content", set: "light" });
  });
});

test.each([
  ["landing", LandingScreen, "Get Started"],
  ["login", LoginScreen, "Welcome back"],
  ["register", RegisterScreen, "Welcome to Chronically"],
  ["forgot password", ForgotPasswordScreen, "Forgot password?"],
])("the %s screen is the same in light and dark", async (_, AuthScreen, words) => {
  const seen = {};
  for (const scheme of ["light", "dark"]) {
    useColorScheme.mockReturnValue(scheme);
    await AsyncStorage.setItem(KEY, scheme);
    const view = render(<ThemeProvider><AuthScreen /></ThemeProvider>);
    await screen.findByText(words, {}, T);
    seen[scheme] = JSON.stringify(view.toJSON());
    view.unmount();
  }
  expect(seen.dark).toBe(seen.light);
  // in the front door's own white and its shadow, not a token that dark mode would change
  expect(seen.dark).toContain('"color":"#FFFFFF"');
  expect(seen.dark).toContain("rgba(40,28,72,0.35)");
});

describe("the kit in dark", () => {
  // every colour a view, text or prop was given, from the whole tree
  const drawn = () => JSON.stringify(screen.toJSON()).match(/#[0-9A-Fa-f]{6}\b/g) ?? [];
  const noop = () => {};

  test("every component mounts, and draws nothing in a colour only light has", async () => {
    await AsyncStorage.setItem(KEY, "dark");
    render(
      <ThemeProvider>
        <Probe />
        <UiScreen wash>
          <LargeTitle overline="Over" title="Title" />
          <BackButton onPress={noop} />
          <SectionHeading title="Heading" action="More" onAction={noop} />
          <Card><Text>card</Text></Card>
          <ListGroup label="Group">
            <ListRow first label="Row" value="Value" chevron onPress={noop} />
            <InputRow label="Field" value="" onChangeText={noop} />
            <SwitchRow label="Off" value={false} onChange={noop} />
            <SwitchRow label="On" value onChange={noop} disabled />
            <ActionRow label="Act" onPress={noop} />
            <PickerRow label="Day" mode="date" placeholder="Not set" onToggle={noop} onChange={noop} />
          </ListGroup>
          <Button label="Primary" onPress={noop} />
          <Button kind="soft" label="Soft" pressed onPress={noop} />
          <Button kind="text" label="Text" tone="onBackground" onPress={noop} />
          <Button kind="destructive" label="Remove" busy busyLabel="Removing…" />
          <PillButton label="Pill" onPress={noop} />
          <SegmentedControl label="Range" options={[{ value: 1, label: "One" }, { value: 2, label: "Two" }]} value={1} onChange={noop} />
          <OptionList label="Q" options={[{ value: 1, label: "A", level: 1 }, { value: 2, label: "B", level: 2 }]} value={1} onChange={noop} />
          <MetricTile metric="sleep" value={3} week={[1, 2, null, 3, 4, 5, 3]} />
          <ProgressBar value={1} max={3} label="1 of 3" />
          <Chip label="Tag" onRemove={noop} />
          <Chip label="Toggle" selected onPress={noop} />
          <Chip label="Symptom" variant="outline" onPress={noop} />
          <Chip label="Mood" variant="metric" selected onPress={noop} />
        </UiScreen>
        <Sheet visible title="Sheet" onCancel={noop} onSave={noop} error="Something to fix"><Text>body</Text></Sheet>
        <ConfirmDialog visible title="Sure?" message="Really" confirmLabel="Yes" destructive onConfirm={noop} onCancel={noop} />
      </ThemeProvider>,
    );
    expect(await shows("dark")).toBeTruthy();
    const dark = new Set(Object.values(colors.dark));
    const lightOnly = new Set(Object.values(colors.light).filter((v) => v.startsWith("#") && !dark.has(v)));
    const used = drawn();
    expect(used.length).toBeGreaterThan(20);
    expect(used.filter((v) => lightOnly.has(v))).toEqual([]);
  });

  test("the native controls are told the scheme", async () => {
    await AsyncStorage.setItem(KEY, "dark");
    render(
      <ThemeProvider>
        <Probe />
        <InputRow label="Field" value="" onChangeText={noop} />
        <SwitchRow label="Off" value={false} onChange={noop} />
      </ThemeProvider>,
    );
    await shows("dark");
    const input = screen.UNSAFE_getByType(TextInput).props;
    expect(input.keyboardAppearance).toBe("dark");
    expect(StyleSheet.flatten(input.style).borderColor).toBe(colors.dark.control);
    const sw = screen.UNSAFE_getByType(Switch).props;
    expect(sw.trackColor).toEqual({ true: colors.dark.accent, false: colors.dark.control });
    expect(sw.thumbColor).toBe(colors.dark.card);
  });

  test("the error screen follows the choice too", async () => {
    await AsyncStorage.setItem(KEY, "dark");
    jest.spyOn(console, "error").mockImplementation(() => {});
    const Broken = () => { throw new Error("no"); };
    render(<ThemeProvider><ErrorBoundary><Broken /></ErrorBoundary></ThemeProvider>);
    const title = await screen.findByText("Something went wrong", {}, T);
    expect(StyleSheet.flatten(title.props.style).color).toBe(colors.dark.ink);
  });
});
