import { render, renderHook, screen, fireEvent, waitFor, act } from "@testing-library/react-native";
import { AppState, Linking, StyleSheet } from "react-native";
import { router } from "expo-router";
import ProfileScreen from "../app/(tabs)/profile";
import NotificationPrimer from "../components/NotificationPrimer";
import api from "../lib/api";
import { useMountedAnchors } from "../lib/tipAnchors";

const mockAuth = { user: null, updateUser: jest.fn(), signOut: jest.fn(async () => {}) };
const mockPush = { state: "granted", register: jest.fn(async () => "granted") };

jest.mock("../lib/api", () => ({
  __esModule: true,
  default: { get: jest.fn(async () => ({ data: {} })), put: jest.fn(), post: jest.fn(), delete: jest.fn() },
}));
jest.mock("../context/AuthContext", () => ({ useAuth: () => mockAuth }));
jest.mock("../lib/pushNotifications", () => ({
  registerForPushNotifications: (...a) => mockPush.register(...a),
  getPermissionState: jest.fn(async () => mockPush.state),
}));
jest.mock("../lib/analytics", () => ({ track: jest.fn() }));

const { track } = require("../lib/analytics");
const T = { timeout: 10000 };
const PREFS = [
  "Medication reminders", "Check-in nudge", "Refill reminders", "As-needed follow-up", "Appointment reminders", "After-visit check-in",
];
const fail = (error) => Promise.reject(Object.assign(new Error("no"), error ? { response: { data: { error } } } : null));

beforeEach(() => {
  mockAuth.user = { id: 1, username: "Megan", email: "m@x.test", celebratedMilestones: [3, 7], trackingMode: "both" };
  mockAuth.updateUser.mockClear();
  mockAuth.signOut.mockClear();
  mockPush.state = "granted";
  mockPush.register.mockClear();
  track.mockClear();
  for (const m of ["put", "post", "delete"]) api[m].mockReset().mockResolvedValue({ data: {} });
  jest.spyOn(Linking, "openSettings").mockResolvedValue();
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

async function open() {
  render(<ProfileScreen />);
  await act(async () => {}); // the permission lookup lands
}
const button = (name) => screen.getByRole("button", { name });
const sw = (name) => screen.getByRole("switch", { name });
const press = (name) => fireEvent.press(button(name));

describe("Profile: who, and the account", () => {
  test("Save changes waits for a change, and a failed save shows the server's message", async () => {
    await open();
    expect(button("Save changes").props.accessibilityState.disabled).toBe(true);
    fireEvent.changeText(screen.getByLabelText("Email"), "taken@x.test");
    expect(button("Save changes").props.accessibilityState.disabled).toBe(false);
    api.put.mockImplementationOnce(() => fail("That email is already in use"));
    press("Save changes");
    expect(await screen.findByText("That email is already in use", {}, T)).toBeTruthy();
    api.put.mockImplementationOnce(() => fail());
    press("Save changes");
    expect(await screen.findByText("Something went wrong. Please try again.", {}, T)).toBeTruthy();
    expect(mockAuth.updateUser).not.toHaveBeenCalled();
  });

  test("a saved change says what the server said", async () => {
    await open();
    fireEvent.changeText(screen.getByLabelText("Username"), "Meg");
    api.put.mockResolvedValueOnce({ data: { user: { email: "m@x.test" }, message: "Profile updated" } });
    press("Save changes");
    expect(await screen.findByText("Profile updated", {}, T)).toBeTruthy();
    expect(api.put).toHaveBeenCalledWith("/api/users/profile", { username: "Meg", email: "m@x.test" });
  });

  test("Remove is there only with a photo, and its failure is said on the card", async () => {
    await open();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    screen.unmount();
    mockAuth.user = { ...mockAuth.user, avatar: "data:image/jpeg;base64,x" };
    await open();
    api.delete.mockImplementationOnce(() => fail());
    press("Remove");
    expect(await screen.findByText("Failed to remove photo. Please try again.", {}, T)).toBeTruthy();
  });

  test("achievements show in order, and not at all before the first", async () => {
    await open();
    expect(screen.getByText("2 of 9 earned")).toBeTruthy();
    expect(screen.getAllByText(/^\d+ days$/).map((n) => [].concat(n.props.children).join(""))).toEqual(
      ["3 days", "7 days", "14 days", "30 days", "60 days", "90 days"],
    );
    screen.unmount();
    mockAuth.user = { ...mockAuth.user, celebratedMilestones: [] };
    await open();
    expect(screen.queryByText("Achievements")).toBeNull();
  });

  test("the delete dialog keeps its words; a failure shows in it and nobody is signed out", async () => {
    await open();
    press("Delete account");
    expect(await screen.findByText("Delete your account?", {}, T)).toBeTruthy();
    expect(screen.getByText("This will permanently delete your account and all your check-in data. This cannot be undone.")).toBeTruthy();
    expect(api.delete).not.toHaveBeenCalled();
    api.delete.mockImplementationOnce(() => fail());
    fireEvent.press(screen.getAllByRole("button", { name: "Delete account" }).at(-1));
    expect(await screen.findByText("Something went wrong. Please try again.", {}, T)).toBeTruthy();
    expect(screen.getByText("Delete your account?")).toBeTruthy();
    expect(mockAuth.signOut).not.toHaveBeenCalled();
  });

  test("Sign Out signs out", async () => {
    await open();
    press("Sign Out");
    expect(mockAuth.signOut).toHaveBeenCalledTimes(1);
  });
});

describe("Profile: notifications", () => {
  test.each([
    ["granted", "Reminders for medications and check-ins.", true],
    ["blocked", "Turned off in system settings — tap to open them.", false],
    ["unavailable", "Not available on this device.", false],
  ])("%s: its own line, and the choices only when live", async (state, line, live) => {
    mockPush.state = state;
    await open();
    expect(screen.getByText(line)).toBeTruthy();
    expect(sw("Notifications").props.value).toBe(live);
    expect(screen.queryAllByRole("switch").slice(1).map((n) => n.props.accessibilityLabel)).toEqual(live ? PREFS : []);
    expect(!!screen.queryByRole("button", { name: "Open system settings" })).toBe(state === "blocked");
  });

  test("blocked: the words, the switch and the row all open the system settings", async () => {
    mockPush.state = "blocked";
    await open();
    fireEvent.press(screen.getByText("Turned off in system settings — tap to open them."));
    fireEvent(sw("Notifications"), "valueChange", true);
    press("Open system settings");
    expect(Linking.openSettings).toHaveBeenCalledTimes(3);
    expect(api.put).not.toHaveBeenCalled();
  });

  test("back from the system settings with notifications allowed, the row says so", async () => {
    mockPush.state = "blocked";
    const listen = jest.spyOn(AppState, "addEventListener").mockReturnValue({ remove: jest.fn() });
    await open();
    expect(screen.getByText("Turned off in system settings — tap to open them.")).toBeTruthy();
    mockPush.state = "granted";
    const onChange = listen.mock.calls.filter(([event]) => event === "change").map(([, fn]) => fn);
    await act(async () => onChange.forEach((fn) => fn("active")));
    expect(screen.getByText("Reminders for medications and check-ins.")).toBeTruthy();
    expect(sw("Notifications").props.value).toBe(true);
  });

  test("a choice saves as it is flipped", async () => {
    await open();
    api.put.mockResolvedValueOnce({ data: { notificationPrefs: { enabled: true, checkinNudge: false } } });
    fireEvent(sw("Check-in nudge"), "valueChange", false);
    expect(sw("Check-in nudge").props.disabled).toBe(true); // while it saves
    await waitFor(() => expect(sw("Check-in nudge").props.disabled).toBe(false), T);
    expect(sw("Check-in nudge").props.value).toBe(false);
    expect(api.put).toHaveBeenCalledWith("/api/users/notification-prefs", { checkinNudge: false });
  });

  test("a choice that can't be saved goes back, and says so", async () => {
    await open();
    api.put.mockImplementationOnce(() => fail());
    fireEvent(sw("Refill reminders"), "valueChange", false);
    expect(sw("Refill reminders").props.value).toBe(false);
    expect(await screen.findByText("Couldn't save that. Please try again.", {}, T)).toBeTruthy();
    expect(sw("Refill reminders").props.value).toBe(true);
  });
});

describe("Profile: sheets", () => {
  test("tracking focus saves on a tap; a failure stays in the sheet", async () => {
    await open();
    press("Tracking focus, Both");
    const mind = await screen.findByRole("radio", { name: /^My mind\. Mood and mind symptoms lead/ }, T);
    expect(screen.getByRole("radio", { name: /^Both\./ }).props.accessibilityState.checked).toBe(true);
    api.put.mockImplementationOnce(() => fail());
    fireEvent.press(mind);
    expect(await screen.findByText("Couldn't save that. Please try again.", {}, T)).toBeTruthy();
    api.put.mockResolvedValueOnce({ data: { trackingMode: "mental" } });
    fireEvent.press(screen.getByRole("radio", { name: /^My mind\./ }));
    expect(await screen.findByRole("button", { name: "Tracking focus, My mind" }, T)).toBeTruthy();
    expect(api.put).toHaveBeenLastCalledWith("/api/users/tracking-mode", { trackingMode: "mental" });
  });

  test("weather: search, choose a place, and remove it again", async () => {
    await open();
    press("Weather location, not set");
    fireEvent.changeText(await screen.findByLabelText("City or postal code", {}, T), "Nowhere");
    api.post.mockResolvedValueOnce({ data: { results: [] } });
    press("Search");
    expect(await screen.findByText("No places matched that. Try a nearby larger town.", {}, T)).toBeTruthy();
    api.post.mockImplementationOnce(() => fail());
    press("Search");
    expect(await screen.findByText("Couldn't search right now. Please try again.", {}, T)).toBeTruthy();
    api.post.mockResolvedValueOnce({ data: { results: [{ name: "Torrance", admin1: "California", country: "United States", latitude: 1, longitude: 2 }] } });
    press("Search");
    api.post.mockResolvedValueOnce({ data: { weatherLocation: "Torrance, California, United States" } });
    fireEvent.press(await screen.findByRole("button", { name: "Use Torrance, California, United States" }, T));
    fireEvent.press(await screen.findByRole("button", { name: "Weather location, Torrance, California, United States" }, T));
    fireEvent.press(await screen.findByRole("button", { name: "Remove weather location" }, T));
    expect(await screen.findByRole("button", { name: "Weather location, not set" }, T)).toBeTruthy();
    expect(api.delete).toHaveBeenCalledWith("/api/users/weather-location");
  });

  test("feedback: needs words, keeps them on a failure, then thanks", async () => {
    await open();
    press("Send feedback");
    fireEvent.press(await screen.findByRole("button", { name: "Send" }, T));
    expect(await screen.findByText("Please describe the problem.", {}, T)).toBeTruthy();
    press("Suggestion");
    fireEvent.changeText(screen.getByLabelText("Describe what happened"), "A dark mode");
    api.post.mockImplementationOnce(() => fail());
    press("Send");
    expect(await screen.findByText("Couldn't send just now — please try again.", {}, T)).toBeTruthy();
    expect(screen.getByDisplayValue("A dark mode")).toBeTruthy();
    press("Send");
    expect(await screen.findByText("Thank you — we've got it", {}, T)).toBeTruthy();
    expect(api.post).toHaveBeenLastCalledWith("/api/feedback", { message: "A dark mode", category: "Suggestion", platform: "ios" });
    expect(track).toHaveBeenCalledWith("feedback_sent", { category: "Suggestion" });
    press("Close");
    expect(screen.queryByText("Thank you — we've got it")).toBeNull();
  });
});

test("What's new opens its page", async () => {
  await open();
  press("What's new");
  expect(router.push).toHaveBeenCalledWith("/whats-new");
});

test("the four profile tips have something to point at", async () => {
  await open();
  const { result } = renderHook(() => useMountedAnchors());
  expect(result.current).toBe("profile.chronicle,profile.notifications,profile.tips,profile.tracking");
});

describe("the notification question", () => {
  test("Enable asks the phone; Not now doesn't; both are remembered as answered", async () => {
    const onDone = jest.fn();
    render(<NotificationPrimer onDone={onDone} />);
    expect(screen.getByText("Patch removal")).toBeTruthy();
    press("Enable reminders");
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1), T);
    expect(mockPush.register).toHaveBeenCalledWith({ promptIfNeeded: true });
    expect(track).toHaveBeenLastCalledWith("notifications_prompt_answered", { result: "granted" });
    press("Not now");
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(2), T);
    expect(mockPush.register).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenLastCalledWith("notifications_prompt_answered", { result: "not_now" });
  });

  test("a stray tap beside the card answers nothing", () => {
    const onDone = jest.fn();
    render(<NotificationPrimer onDone={onDone} />);
    const scrim = screen.UNSAFE_getAllByProps({ importantForAccessibility: "no" })
      .find((n) => StyleSheet.flatten(n.props.style)?.position === "absolute");
    fireEvent.press(scrim);
    expect(track).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });
});
