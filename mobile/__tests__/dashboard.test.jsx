import { render, screen, fireEvent, waitFor, within } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { router } from "expo-router";
import DashboardScreen from "../app/(tabs)/index";

// ── a fake API: the reads Today makes on load, and the writes it can make ───
const mockApi = {
  checkIns: [], flares: [], failFlares: false, failCheckIns: false, loaded: false,
  medications: [], logs: [], spoonDay: null, posts: [], announcement: null,
};
// welcome seen and every milestone celebrated, so nothing covers the screen
const mockAuth = { user: null };
const baseUser = () => ({ id: 1, username: "Megan", hasSeenWelcome: true, celebratedMilestones: [7, 30, 90, 180, 365] });

jest.mock("../lib/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(async (url) => {
      if (url === "/api/checkins") {
        if (mockApi.failCheckIns) throw new Error("network down");
        return { data: { checkIns: mockApi.checkIns, weather: [] } };
      }
      if (url === "/api/flares") {
        mockApi.loaded = true;
        if (mockApi.failFlares) throw new Error("network down");
        return { data: { flares: mockApi.flares } };
      }
      if (url === "/api/appointments") return { data: { appointments: [] } };
      if (url === "/api/announcements") return { data: { announcement: mockApi.announcement } };
      if (url === "/api/medications") return { data: { medications: mockApi.medications } };
      if (url.startsWith("/api/medications/logs")) return { data: { logs: mockApi.logs } };
      if (url.startsWith("/api/spoons/week")) return { data: { days: mockApi.spoonDay ? [mockApi.spoonDay] : [] } };
      return { data: {} };
    }),
    // as the server does: the saved check-in comes back
    put: jest.fn(async (url, body) => {
      const id = Number(url.split("/").pop());
      const saved = mockApi.checkIns.find((c) => c.id === id) || {};
      return { data: { checkIn: { ...saved, ...body } } };
    }),
    post: jest.fn(async (url, body) => {
      mockApi.posts.push([url, body]);
      if (url === "/api/medications/logs") return { data: { log: { id: 99, ...body } } };
      return { data: {} };
    }),
    delete: jest.fn(async () => ({ data: {} })),
  },
}));
jest.mock("../context/AuthContext", () => ({
  useAuth: () => ({ user: mockAuth.user, updateUser: jest.fn() }),
}));
// permission is "granted" unless a test says otherwise, so the notification
// primer stays away by default
const mockPush = { state: "granted" };
jest.mock("../lib/pushNotifications", () => ({ getPermissionState: jest.fn(async () => mockPush.state) }));
jest.mock("../lib/analytics", () => ({ track: jest.fn() }));

const NOW = new Date("2026-10-09T12:00:00"); // local time, in the pinned zone
const HOUR = 60 * 60 * 1000;
const T = { timeout: 10000 };

const checkInAgo = (ms) => ({
  id: 1,
  painLevel: 3, moodLevel: 3, energyLevel: 3, anxietyLevel: 3, appetiteLevel: 3,
  sleepLevel: null, symptoms: [], note: null,
  date: "2026-10-08",
  createdAt: new Date(NOW.getTime() - ms).toISOString(),
});
const ONGOING_FLARE = { id: 5, startDate: "2026-10-07", endDate: null, note: null };
const timeOf = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

async function open() {
  render(<DashboardScreen />);
  // every load lands in one Promise.all; wait for the screen to settle on it
  await waitFor(() => expect(mockApi.loaded).toBe(true), T);
  await screen.findByRole("header", { name: "Today" }, T);
}
const flareLinks = () => screen.queryAllByRole("button", { name: "Having a flare?" });
const promptShown = () => screen.queryByText("How are you feeling right now?") !== null;

beforeEach(() => {
  // fake only the clock; everything that schedules work stays real
  jest.useFakeTimers({
    doNotFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "setImmediate",
      "clearImmediate", "nextTick", "queueMicrotask", "requestAnimationFrame",
      "cancelAnimationFrame", "hrtime", "performance"],
  });
  jest.setSystemTime(NOW);
  Object.assign(mockApi, {
    checkIns: [], flares: [], failFlares: false, failCheckIns: false, loaded: false,
    medications: [], logs: [], spoonDay: null, posts: [], announcement: null,
  });
  mockAuth.user = baseUser();
  mockPush.state = "granted";
  router.push.mockClear();
});
afterEach(() => jest.useRealTimers());

describe("flares on Today", () => {
  test("a first-time user: the check-in prompt, and no flare link", async () => {
    await open();
    expect(promptShown()).toBe(true);
    expect(flareLinks()).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Same as last time" })).toBeNull();
  });

  test("with a recent check-in: Same as last time stays, beside Check in", async () => {
    mockApi.checkIns = [checkInAgo(30 * HOUR)];
    await open();
    expect(screen.getByRole("button", { name: "Same as last time" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Check in" })).toBeTruthy();
    expect(flareLinks()).toHaveLength(0);
    expect(screen.queryByText("·", { includeHiddenElements: true })).toBeNull(); // no separator dot
  });

  test("Same as last time still opens the check-in with the last answers", async () => {
    mockApi.checkIns = [checkInAgo(30 * HOUR)];
    await open();
    fireEvent.press(screen.getByRole("button", { name: "Same as last time" }));
    expect(router.push).toHaveBeenCalledWith(expect.objectContaining({
      pathname: "/checkin",
      params: expect.objectContaining({ prefill: expect.any(String) }),
    }));
  });

  test("after today's check-in: no prompt and still no flare link", async () => {
    mockApi.checkIns = [checkInAgo(1 * HOUR)];
    await open();
    expect(promptShown()).toBe(false);
    expect(flareLinks()).toHaveLength(0);
  });

  test("an ongoing flare: the card, with It's eased working", async () => {
    mockApi.checkIns = [checkInAgo(30 * HOUR)];
    mockApi.flares = [ONGOING_FLARE];
    await open();
    expect(screen.getByText(/^Flare since/)).toBeTruthy();
    expect(flareLinks()).toHaveLength(0);
    fireEvent.press(screen.getByRole("button", { name: "End this flare" }));
    expect(await screen.findByText("Glad it's easing", {}, T)).toBeTruthy();
  });

  test("if flares fail to load, nothing flare-related renders", async () => {
    mockApi.checkIns = [checkInAgo(30 * HOUR)];
    mockApi.failFlares = true;
    await open();
    expect(flareLinks()).toHaveLength(0);
    expect(screen.queryByText(/^Flare since/)).toBeNull();
    expect(screen.getByRole("button", { name: "Same as last time" })).toBeTruthy();
  });
});

describe("the check-in card, tiles and edit (phone)", () => {
  const recent = (over = {}) => ({ ...checkInAgo(1 * HOUR), date: "2026-10-09", ...over });
  const openEdit = async (c) => {
    mockApi.checkIns = [c];
    await open();
    fireEvent.press(await screen.findByLabelText(`Edit the ${timeOf(c.createdAt)} check-in`, {}, T));
    await screen.findByRole("header", { name: "Edit check-in" }, T);
  };

  test("after a check-in the card says when it was, not when to do the next", async () => {
    const c = recent({ createdAt: new Date(NOW.getTime() - 2 * HOUR).toISOString() });
    mockApi.checkIns = [c];
    await open();
    expect(await screen.findByText(`Last check-in at ${timeOf(c.createdAt)}.`, {}, T)).toBeTruthy();
    expect(screen.getByText("Feeling different than earlier?")).toBeTruthy();
    expect(screen.queryByText(/Next check-in/)).toBeNull();
  });

  test("with no check-in today: the section is Latest and the card says so", async () => {
    mockApi.checkIns = [checkInAgo(30 * HOUR)]; // yesterday morning
    await open();
    expect(screen.getByRole("header", { name: "Latest" })).toBeTruthy();
    expect(screen.getByText("No check-in yet today.")).toBeTruthy();
    expect(screen.getByText("From yesterday morning.")).toBeTruthy();
  });

  test("a check-in today names its part of the day", async () => {
    mockApi.checkIns = [recent()]; // 11:00
    await open();
    expect(screen.getByRole("header", { name: "This morning" })).toBeTruthy();
  });

  test("a metric the latest check-in skipped shows a dash — never 0", async () => {
    mockApi.checkIns = [recent({ energyLevel: null, anxietyLevel: null, appetiteLevel: null })];
    await open();
    for (const name of ["Energy", "Anxiety", "Appetite"]) {
      expect(await screen.findByLabelText(`${name} today: not logged`, {}, T)).toBeTruthy();
    }
    expect(screen.getByLabelText("Mood today: Okay")).toBeTruthy();
    expect(screen.queryByText("0")).toBeNull();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(3);
  });

  test("a latest check-in without pain reads No pain on its tile, not a dash", async () => {
    mockApi.checkIns = [recent({ painLevel: null })];
    await open();
    expect(screen.getByLabelText("Pain today: No pain")).toBeTruthy();
    expect(screen.getByText("No pain")).toBeTruthy();
  });

  test("a mind-only focus with no pain answer has no Pain tile", async () => {
    mockAuth.user = { ...baseUser(), trackingMode: "mental" };
    mockApi.checkIns = [recent({ painLevel: null })];
    await open();
    expect(screen.getByLabelText("Mood today: Okay")).toBeTruthy();
    expect(screen.queryByLabelText(/^Pain today/)).toBeNull();
  });

  test("a mind-only focus still shows pain when the latest check-in answered it", async () => {
    mockAuth.user = { ...baseUser(), trackingMode: "mental" };
    mockApi.checkIns = [recent({ painLevel: 3 })];
    await open();
    expect(screen.getByLabelText("Pain today: Moderate")).toBeTruthy();
  });

  test("a check-in with a note says so in Last 24 hours, without the note", async () => {
    mockApi.checkIns = [recent({ note: "Foggy after lunch" })];
    await open();
    expect(screen.getByText(/, with a note$/)).toBeTruthy();
    expect(screen.queryByText("Foggy after lunch")).toBeNull();
  });

  test("a new account: no tiles, no medications or spoons", async () => {
    await open();
    expect(screen.queryAllByLabelText(/ today: /)).toHaveLength(0);
    expect(screen.queryByText("Medications")).toBeNull();
    expect(screen.queryByText("Spoons")).toBeNull();
    expect(screen.getByText("No check-ins in the last 24 hours.")).toBeTruthy();
  });

  test("the avatar button opens Profile", async () => {
    await open();
    fireEvent.press(screen.getByRole("button", { name: "Profile and settings" }));
    expect(router.push).toHaveBeenCalledWith("/(tabs)/profile");
  });

  test("Not answered saves null for energy; mood can't be cleared", async () => {
    await openEdit(recent());
    const api = require("../lib/api").default;
    const energy = within(screen.getByLabelText("Energy"));
    fireEvent.press(energy.getByRole("radio", { name: "Not answered" }));
    const mood = within(screen.getByLabelText("Mood"));
    expect(mood.queryByRole("radio", { name: "Not answered" })).toBeNull();
    fireEvent.press(mood.getByRole("radio", { name: "Okay" })); // the selected one: stays
    fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.put).toHaveBeenCalled(), T);
    expect(api.put.mock.calls.at(-1)[1]).toMatchObject({ energyLevel: null, moodLevel: 3, painLevel: 3 });
  });

  test("a failed save stays open and says why", async () => {
    const api = require("../lib/api").default;
    api.put.mockRejectedValueOnce({ response: { data: { error: "Notes can be up to 280 characters." } } });
    await openEdit(recent());
    fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert", { name: "Notes can be up to 280 characters." }, T)).toBeTruthy();
    expect(screen.getByRole("header", { name: "Edit check-in" })).toBeTruthy();
  });

  test("tracking mind: the check-in's own symptoms lead, then Mood & Mind ones, no physical quick-picks", async () => {
    mockAuth.user = { ...baseUser(), trackingMode: "mental" };
    await openEdit(recent({ date: "2026-09-01", symptoms: ["Fatigue", "My own thing"] }));
    expect(screen.getByRole("button", { name: "My own thing", selected: true })).toBeTruthy();
    expect(screen.getByText("Emotional numbness")).toBeTruthy();
    expect(screen.queryByText("Nausea")).toBeNull();
    // the check-in's own come before the quick-picks
    const names = screen.getAllByText(/^(Fatigue|My own thing|Emotional numbness)$/).map((n) => n.props.children);
    expect(names).toEqual(["Fatigue", "My own thing", "Emotional numbness"]);
  });

  test("tracking body: physical quick-picks, no Mood & Mind ones", async () => {
    mockAuth.user = { ...baseUser(), trackingMode: "physical" };
    await openEdit(recent());
    expect(screen.getByText("Nausea")).toBeTruthy();
    expect(screen.queryByText("Emotional numbness")).toBeNull();
  });
});

describe("medications and spoons on Today", () => {
  const daily = (id, name, times) => ({
    id, name, dosage: "10 mg", type: "pill", active: true, frequency: "daily",
    scheduledTimes: times, startDate: "2026-01-01",
  });
  const logged = (id, medicationId, slot) => ({ id, medicationId, date: "2026-10-09", scheduledTime: slot, status: "taken" });

  test("Take logs the dose through the Medications endpoint, once, and the count moves", async () => {
    mockApi.medications = [daily(1, "Alpha", ["08:00", "20:00"]), daily(2, "Beta", ["09:00", "21:00"])];
    mockApi.logs = [logged(11, 1, "08:00"), logged(12, 2, "09:00")];
    await open();
    expect(screen.getByText("2 of 4 today")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Take Alpha 10 mg, due at 8:00 PM" }));
    expect(await screen.findByText("3 of 4 today", {}, T)).toBeTruthy();
    const posts = mockApi.posts.filter(([u]) => u === "/api/medications/logs");
    expect(posts).toHaveLength(1);
    expect(posts[0][1]).toMatchObject({ medicationId: 1, date: "2026-10-09", scheduledTime: "20:00", status: "taken" });
    // the row stays where it was, now taken at a time
    expect(screen.getByText(/^Taken at \d{1,2}:\d{2} [AP]M$/)).toBeTruthy();
  });

  test("a skipped dose counts as logged and is not offered for Take", async () => {
    mockApi.medications = [daily(1, "Alpha", ["08:00", "20:00"])];
    mockApi.logs = [{ id: 11, medicationId: 1, date: "2026-10-09", scheduledTime: "20:00", status: "skipped" }];
    await open();
    expect(screen.getByText("1 of 2 today")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Take Alpha/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Take Alpha 10 mg, due at 8:00 AM" })).toBeTruthy();
  });

  test("a failed Take says so under the row, and the count stays", async () => {
    const api = require("../lib/api").default;
    mockApi.medications = [daily(1, "Alpha", ["08:00"])];
    await open();
    api.post.mockRejectedValueOnce(new Error("offline"));
    fireEvent.press(screen.getByRole("button", { name: "Take Alpha 10 mg, due at 8:00 AM" }));
    expect(await screen.findByText("Couldn't log that dose. Please try again.", {}, T)).toBeTruthy();
    expect(screen.getByText("0 of 1 today")).toBeTruthy();
  });

  test("the spoons card reads spent of budget, full when over", async () => {
    mockApi.spoonDay = { date: "2026-10-09", budget: 12, spent: 13, planned: 4 };
    await open();
    expect(screen.getByText("13 of 12 used")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Spoons, 13 of 12 used" }));
    expect(router.push).toHaveBeenCalledWith("/(tabs)/spoons");
  });
});

describe("a failed load", () => {
  test("shows Try again and no metric tiles", async () => {
    mockApi.checkIns = [checkInAgo(30 * HOUR)];
    mockApi.failCheckIns = true;
    await open();
    expect(await screen.findByRole("button", { name: "Try again" }, T)).toBeTruthy();
    expect(screen.getByText("We couldn't load today. Check your connection and try again.")).toBeTruthy();
    expect(screen.queryAllByLabelText(/ today: /)).toHaveLength(0);

    mockApi.failCheckIns = false;
    fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("Mood today: Okay", {}, T)).toBeTruthy();
  });
});

describe("notification primer waits for a first check-in", () => {
  const primer = () => screen.queryByText("Want a nudge?");

  test("a new user with permission undetermined and no check-ins is not asked", async () => {
    mockPush.state = "undetermined";
    await open();
    // give the effect's async permission lookup time to land
    await new Promise((r) => setTimeout(r, 50));
    expect(primer()).toBeNull();
  });

  test("once there is a check-in, the primer is offered", async () => {
    mockPush.state = "undetermined";
    mockApi.checkIns = [checkInAgo(30 * HOUR)];
    await open();
    expect(await screen.findByText("Want a nudge?", {}, T)).toBeTruthy();
  });
});

describe("the announcement card", () => {
  test("says What's new, and Dismiss drops it and tells the server", async () => {
    // no exit animation: its clock is Date, which these tests hold still
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValueOnce(true);
    mockApi.announcement = { id: 7, title: "A calmer look", body: "Every screen has been redrawn." };
    await open();
    expect(await screen.findByText("A calmer look", {}, T)).toBeTruthy();
    expect(screen.getByText("What's new")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Dismiss" }));
    await waitFor(() => expect(screen.queryByText("A calmer look")).toBeNull(), T);
    expect(mockApi.posts.map(([url]) => url)).toContain("/api/announcements/7/dismiss");
  });
});
