import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { colors } from "./tokens";
import { initScheme, setThemeSetting, useScheme } from "./scheme";
import ProfilePage from "../pages/ProfilePage";
import LandingPage from "../pages/LandingPage";
import LoginPage from "../pages/LoginPage";
import RegisterPage from "../pages/RegisterPage";
import ForgotPasswordPage from "../pages/ForgotPasswordPage";
import ResetPasswordPage from "../pages/ResetPasswordPage";
import VerifyEmailPage from "../pages/VerifyEmailPage";
import PrivacyPolicyPage from "../pages/PrivacyPolicyPage";
import TermsPage from "../pages/TermsPage";
import DeleteAccountPage from "../pages/DeleteAccountPage";
import AppShell from "../ui/AppShell";
import {
  Screen, LargeTitle, BackButton, Card, ListGroup, ListRow, InputRow, SwitchRow, ActionRow, SectionHeading, Button,
  PillButton, SegmentedControl, OptionList, MetricTile, ProgressBar, Chip, Sheet, ConfirmDialog,
} from "../ui";

vi.mock("axios", () => ({
  default: { get: vi.fn(async () => ({ data: {} })), put: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));
vi.mock("../hooks/useAuth", () => {
  // one object, as the real context gives: the landing page redirects when it changes
  const auth = { user: { id: 1, username: "Megan", email: "m@x.test", celebratedMilestones: [], trackingMode: "both" }, token: "t" };
  return { useAuth: () => auth };
});
vi.mock("../lib/analytics", () => ({ track: vi.fn() }));
// main.jsx renders the whole app; here it only has to say what it found
vi.mock("../App.jsx", () => ({
  default: function App() {
    const { scheme } = document.documentElement.dataset;
    return <p>{`first render: ${scheme} ${document.documentElement.style.getPropertyValue("--c-bg")}`}</p>;
  },
}));
vi.mock("../context/AuthContext.jsx", () => ({ AuthProvider: ({ children }) => children }));

const KEY = "chronically_theme";
const root = document.documentElement;
const bg = () => root.style.getPropertyValue("--c-bg");

// a device whose setting the test can change while the page is open
let device;
const realMatchMedia = window.matchMedia;
beforeEach(() => {
  localStorage.clear();
  const listeners = new Set();
  device = {
    matches: false,
    set(dark) { device.matches = dark; act(() => listeners.forEach((tell) => tell({ matches: dark }))); },
  };
  window.matchMedia = (query) => (query.includes("prefers-color-scheme")
    ? { get matches() { return device.matches; }, addEventListener: (_, f) => listeners.add(f), removeEventListener: (_, f) => listeners.delete(f) }
    : realMatchMedia(query));
  initScheme();
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  device.matches = false;
  act(() => initScheme());
  window.matchMedia = realMatchMedia;
});

describe("the scheme", () => {
  it("is on the page before the first render", async () => {
    localStorage.setItem(KEY, "dark");
    const div = document.createElement("div");
    div.id = "root";
    document.body.appendChild(div);
    await act(async () => { await import("../main.jsx"); });
    expect(await screen.findByText(`first render: dark ${colors.dark.bg}`)).toBeTruthy();
    div.remove();
  });

  it("follows the device while it is open, when nothing was chosen", () => {
    expect([root.dataset.scheme, bg()]).toEqual(["light", colors.light.bg]);
    device.set(true);
    expect([root.dataset.scheme, bg()]).toEqual(["dark", colors.dark.bg]);
    device.set(false);
    expect([root.dataset.scheme, bg()]).toEqual(["light", colors.light.bg]);
  });

  it.each(["light", "dark"])("a choice of %s ignores the device", (chosen) => {
    act(() => setThemeSetting(chosen));
    for (const dark of [true, false]) {
      device.set(dark);
      expect(root.dataset.scheme).toBe(chosen);
    }
  });

  it("redraws what reads it in JavaScript, such as the charts", () => {
    function Probe() { return <p>{useScheme()}</p>; }
    render(<Probe />);
    device.set(true);
    expect(screen.getByText("dark")).toBeTruthy();
  });

  it("storage that throws means match the device, without an error", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    device.matches = true;
    initScheme();
    expect(root.dataset.scheme).toBe("dark");
    act(() => setThemeSetting("light")); // not kept, but it applies
    expect(root.dataset.scheme).toBe("light");
  });
});

describe("Profile: Theme", () => {
  const open = async () => {
    render(<MemoryRouter><ProfilePage /></MemoryRouter>);
    await act(async () => {});
  };

  it("shows the current choice; Dark applies at once and is kept", async () => {
    await open();
    expect(screen.getByRole("heading", { name: "Appearance" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Theme, Match device" }));
    expect(screen.getByRole("radio", { name: "Match device. Follows your device's setting" }).checked).toBe(true);
    await userEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(root.dataset.scheme).toBe("dark");
    expect(localStorage.getItem(KEY)).toBe("dark");
    expect(screen.queryByRole("dialog", { name: "Theme" })).toBeNull();
    expect(screen.getByRole("button", { name: "Theme, Dark" })).toBeTruthy();
  });

  it("the arrow keys only look; Close leaves things as they were", async () => {
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Theme, Match device" }));
    screen.getByRole("radio", { name: /Match device/ }).focus();
    vi.stubGlobal("CSS", { escape: (v) => v }); // jsdom has none; the arrow keys need it
    await userEvent.keyboard("{ArrowDown}");
    vi.unstubAllGlobals();
    expect(localStorage.getItem(KEY)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByRole("button", { name: "Theme, Match device" })).toBeTruthy();
  });
});

it("the browser's own bar takes bg inside the app only", () => {
  const meta = () => document.querySelector('meta[name="theme-color"]')?.content;
  const { unmount } = render(<MemoryRouter><AppShell>page</AppShell></MemoryRouter>);
  expect(meta()).toBe(colors.light.bg);
  act(() => setThemeSetting("dark"));
  expect(meta()).toBe(colors.dark.bg);
  unmount();
  expect(meta()).toBeUndefined();
});

it.each([
  ["landing", LandingPage], ["login", LoginPage], ["register", RegisterPage], ["forgot password", ForgotPasswordPage],
  ["reset password", ResetPasswordPage], ["verify email", VerifyEmailPage], ["privacy", PrivacyPolicyPage],
  ["terms", TermsPage], ["delete account", DeleteAccountPage],
])("the %s page is the same in light and dark, and uses none of the variables that change", (_, Page) => {
  const seen = ["light", "dark"].map((scheme) => {
    act(() => setThemeSetting(scheme));
    const { container, unmount } = render(<MemoryRouter><Page /></MemoryRouter>);
    const html = container.innerHTML;
    unmount();
    return html;
  });
  expect(seen[1]).toBe(seen[0]);
  expect(seen[1]).not.toMatch(/var\(--[cmb]-|class="ui"/);
});

it("every kit component mounts in dark, coloured only by variables", () => {
  act(() => setThemeSetting("dark"));
  const noop = () => {};
  render(
    <Screen wash>
      <LargeTitle overline="Over" title="Title" />
      <BackButton onPress={noop} />
      <SectionHeading title="Heading" action="More" onAction={noop} />
      <Card>card</Card>
      <ListGroup label="Group">
        <ListRow first label="Row" value="Value" chevron onPress={noop} />
        <InputRow type="date" label="Field" />
        <SwitchRow label="Off" value={false} onChange={noop} />
        <SwitchRow label="On" value onChange={noop} disabled />
        <ActionRow label="Act" onPress={noop} />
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
      <Chip label="Mood" variant="metric" swatchColor="var(--m-mood)" selected onPress={noop} />
      <Sheet visible title="Sheet" onCancel={noop} onSave={noop} error="Something to fix">body</Sheet>
      <ConfirmDialog visible title="Sure?" message="Really" confirmLabel="Yes" destructive onConfirm={noop} onCancel={noop} />
    </Screen>,
  );
  expect(document.body.innerHTML).not.toMatch(/#[0-9a-f]{6}\b|rgba?\(/i);
  expect(screen.getByLabelText("Field").style.border).toContain("var(--c-control)");
});
