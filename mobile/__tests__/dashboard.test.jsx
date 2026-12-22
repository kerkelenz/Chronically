import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import DashboardScreen from "../app/(tabs)/index";

// ── a fake API: just the reads the dashboard makes on load ──────────────────
const mockApi = { checkIns: [], flares: [], failFlares: false, loaded: false };
// welcome seen and every milestone celebrated, so nothing covers the screen
const mockAuth = { user: null };
const baseUser = () => ({ id: 1, username: "Megan", hasSeenWelcome: true, celebratedMilestones: [7, 30, 90, 180, 365] });

jest.mock("../lib/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(async (url) => {
      if (url === "/api/checkins") return { data: { checkIns: mockApi.checkIns, weather: [] } };
      if (url === "/api/flares") {
        mockApi.loaded = true;
        if (mockApi.failFlares) throw new Error("network down");
        return { data: { flares: mockApi.flares } };
      }
      if (url === "/api/appointments") return { data: { appointments: [] } };
      if (url === "/api/announcements") return { data: { announcement: null } };
      return { data: {} };
    }),
    put: jest.fn(async () => ({ data: {} })),
    post: jest.fn(async () => ({ data: {} })),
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
// the icon pack draws natively; these tests only care which symptoms are listed
jest.mock("../components/SymptomIcon", () => ({ SymptomIcon: () => null }));

const NOW = new Date("2026-10-09T12:00:00"); // local time, in the pinned zone
const HOUR = 60 * 60 * 1000;

const checkInAgo = (ms) => ({
  id: 1,
  painLevel: 3, moodLevel: 3, energyLevel: 3, anxietyLevel: 3, appetiteLevel: 3,
  sleepLevel: null, symptoms: [], note: null,
  date: "2026-10-08",
  createdAt: new Date(NOW.getTime() - ms).toISOString(),
});
const ONGOING_FLARE = { id: 5, startDate: "2026-10-07", endDate: null, note: null };

async function open() {
  render(<DashboardScreen />);
  // every load lands in one Promise.all; wait for the screen to settle on it
  await waitFor(() => expect(mockApi.loaded).toBe(true));
  await waitFor(() => expect(screen.queryByText("Could not load your data. Pull down to try again.")).toBeNull());
  await screen.findByText(/^Good (morning|afternoon|evening),/);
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
  Object.assign(mockApi, { checkIns: [], flares: [], failFlares: false, loaded: false });
  mockAuth.user = baseUser();
  mockPush.state = "granted";
});
afterEach(() => jest.useRealTimers());

describe("flares on the dashboard", () => {
  // every load lands in one Promise.all, so open() returns with flares loaded

  test("a first-time user: the check-in prompt, and no flare link", async () => {
    await open();
    expect(promptShown()).toBe(true);
    expect(flareLinks()).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Same as last time" })).toBeNull();
  });

  test("with a recent check-in: Same as last time stays, on its own", async () => {
    mockApi.checkIns = [checkInAgo(30 * HOUR)];
    await open();
    expect(screen.getByRole("button", { name: "Same as last time" })).toBeTruthy();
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
    expect(await screen.findByText("Glad it's easing")).toBeTruthy();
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

describe("check-in header, dials and edit (phone)", () => {
  const timeOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const recent = (over = {}) => ({ ...checkInAgo(1 * HOUR), date: "2026-10-09", ...over });
  const openEdit = async (c) => {
    mockApi.checkIns = [c];
    await open();
    fireEvent.press(await screen.findByLabelText(`Edit the ${timeOf(c.createdAt)} check-in`));
    await screen.findByText("Edit Check-in");
  };

  test("after a check-in the header says when, not when to do the next", async () => {
    const c = recent();
    mockApi.checkIns = [c];
    await open();
    expect(await screen.findByText(`Checked in at ${timeOf(c.createdAt)}`)).toBeTruthy();
    expect(screen.queryByText(/Next check-in/)).toBeNull();
  });

  test("a metric nobody answered shows a dash and no ring — never 0", async () => {
    mockApi.checkIns = [recent({ energyLevel: null, anxietyLevel: null, appetiteLevel: null })];
    await open();
    for (const name of ["Energy", "Anxiety", "Appetite"]) {
      expect(await screen.findByLabelText(`${name}: no data`)).toBeTruthy();
    }
    expect(screen.queryByText("0.0")).toBeNull();
  });

  test("tapping the selected level again clears it — except mood", async () => {
    await openEdit(recent());
    const api = require("../lib/api").default;
    // pain and anxiety both read "Moderate" at 3; pain's row comes first
    fireEvent.press(screen.getAllByText("Moderate")[0]);
    fireEvent.press(screen.getAllByText("Okay")[0]); // mood, selected: stays
    fireEvent.press(screen.getByText("Save"));
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    expect(api.put.mock.calls.at(-1)[1]).toMatchObject({ painLevel: null, moodLevel: 3, anxietyLevel: 3 });
  });

  test("tracking mind: the check-in's own symptoms lead, then Mood & Mind ones, no physical quick-picks", async () => {
    mockAuth.user = { ...baseUser(), trackingMode: "mental" };
    // dated outside the 14-day window, so the dashboard's own symptom card
    // doesn't list the same names a second time
    await openEdit(recent({ date: "2026-09-01", symptoms: ["Fatigue", "My own thing"] }));
    expect(screen.getByText("My own thing")).toBeTruthy();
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
    expect(await screen.findByText("Want a nudge?")).toBeTruthy();
  });
});

describe("shortcuts and Profile", () => {
  afterEach(() => useLocalSearchParams.mockReturnValue({}));
  const checkInPushes = () => router.push.mock.calls.map(([to]) => to).filter((to) => to?.pathname === "/checkin");

  beforeEach(() => { router.push.mockClear(); router.setParams.mockClear(); });

  it("a widget's Check in opens the check-in once, and asks about sleep on the day's first", async () => {
    useLocalSearchParams.mockReturnValue({ quick: "checkin" });
    await open();
    await waitFor(() => expect(checkInPushes()).toHaveLength(1));
    expect(checkInPushes()[0].params.askSleep).toBe("true");
    expect(router.setParams).toHaveBeenCalledWith({ quick: undefined });
  });

  it("doesn't ask about sleep twice in a day when it comes from a widget", async () => {
    mockApi.checkIns = [{ ...checkInAgo(2 * HOUR), date: "2026-10-09" }];
    useLocalSearchParams.mockReturnValue({ quick: "checkin" });
    await open();
    await waitFor(() => expect(checkInPushes()).toHaveLength(1));
    expect(checkInPushes()[0].params.askSleep).toBe("false");
  });

  it("opening Home normally doesn't start a check-in", async () => {
    await open();
    expect(checkInPushes()).toHaveLength(0);
  });

  it("Profile is one tap from Home", async () => {
    await open();
    fireEvent.press(screen.getByRole("button", { name: "Profile" }));
    expect(router.push).toHaveBeenCalledWith("/profile");
  });
});
