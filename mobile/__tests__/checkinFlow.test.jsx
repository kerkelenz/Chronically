import { AccessibilityInfo, BackHandler } from "react-native";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react-native";
import { useLocalSearchParams } from "expo-router";
import CheckInScreen from "../app/checkin";

// ── a fake API: the reads are empty, the check-in write is recorded ─────────
const mockApi = { posts: [] };
const mockAuth = { user: { id: 1, username: "Megan" } };

jest.mock("../lib/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(async (url) => (url === "/api/flares" ? { data: { flares: [] } } : { data: [] })),
    post: jest.fn(async (url, body) => {
      mockApi.posts.push([url, body]);
      return { data: {} };
    }),
  },
}));
// the screen only opens when navigated to deliberately
jest.mock("../lib/checkinNav", () => ({ consumeDeliberateOpen: () => true }));
jest.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: mockAuth.user }) }));
jest.mock("../lib/analytics", () => ({ track: jest.fn() }));
// the icon pack draws natively and has nothing to say about these flows
jest.mock("../components/SymptomIcon", () => ({ SymptomIcon: () => null }));

const NOW = new Date("2026-10-09T12:00:00"); // local, in the pinned zone
const HINT = "Tap to continue"; // what an ordinary toast carries

let backSpy;
// the newest hardware-back handler the screen registered
const hardwareBack = () => {
  const calls = backSpy.mock.calls.filter(([name]) => name === "hardwareBackPress");
  const handler = calls.at(-1)[1];
  let handled;
  act(() => { handled = handler(); });
  return handled;
};

beforeEach(() => {
  // fake only the clock; everything that schedules work stays real
  jest.useFakeTimers({
    doNotFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "setImmediate",
      "clearImmediate", "nextTick", "queueMicrotask", "requestAnimationFrame",
      "cancelAnimationFrame", "hrtime", "performance"],
  });
  jest.setSystemTime(NOW);
  mockApi.posts = [];
  mockAuth.user = { id: 1, username: "Megan" };
  useLocalSearchParams.mockReturnValue({ askSleep: "false" });
  // reduced motion on, so a toast leaves at once and a test never waits on a fade
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  backSpy = jest.spyOn(BackHandler, "addEventListener").mockImplementation(() => ({ remove: jest.fn() }));
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function open() {
  render(<CheckInScreen />);
  await act(async () => {}); // let the reduce-motion check settle
}
const press = async (text) => fireEvent.press(await screen.findByText(text));
const pressRole = async (name) => fireEvent.press(await screen.findByRole("button", { name }));

// press an answer; if a toast comes up, tap it away like a person in a hurry
async function pick(text) {
  await press(text);
  const toast = screen.queryByHintText(HINT);
  if (toast) fireEvent.press(toast);
  await waitFor(() => expect(screen.queryByHintText(HINT)).toBeNull());
}

describe("check-in: skipping the optional answers (phone)", () => {
  test("completes with mood alone; energy, anxiety and appetite go up as null", async () => {
    await open();
    await press("No pain");
    await pick("Good"); // mood
    await pressRole("Skip energy");
    await pressRole("Skip anxiety");
    await pressRole("Skip appetite");
    await press("Skip"); // symptoms
    // the review calls the skipped answers what they are
    expect(screen.getAllByText("Skipped")).toHaveLength(3);
    await press("Submit Check-in");
    await waitFor(() => expect(mockApi.posts).toHaveLength(1));
    const [url, body] = mockApi.posts[0];
    expect(url).toBe("/api/checkins");
    expect(body).toMatchObject({
      painLevel: null, moodLevel: 4, energyLevel: null, anxietyLevel: null, appetiteLevel: null, sleepLevel: null,
    });
  });

  test("mood has no Skip", async () => {
    await open();
    await press("No pain");
    await screen.findByText("How is your mood right now?");
    expect(screen.queryByRole("button", { name: /^Skip mood/ })).toBeNull();
  });
});

describe("check-in: answers survive going back and editing (phone)", () => {
  test("editing Mood from the review changes only Mood", async () => {
    await open();
    await pick("Light"); // pain 4
    await pick("Okay"); // mood 3
    await pick("Full"); // energy 5
    await pick("Mild"); // anxiety 4
    await pick("Fair"); // appetite 3
    await press("Fatigue");
    await press("Continue");
    // these answers earn a combined toast too
    const combo = screen.queryByHintText(HINT);
    if (combo) fireEvent.press(combo);
    await screen.findByText("Submit Check-in");

    fireEvent.press(screen.getByLabelText("Edit Mood level"));
    await screen.findByText("How is your mood right now?");
    await pick("Great");

    await screen.findByText("Submit Check-in");
    expect(screen.getByText("Great")).toBeTruthy();
    expect(screen.queryByText("Okay")).toBeNull();
    for (const kept of ["Light", "Full", "Mild", "Fair", "Fatigue"]) {
      expect(screen.getByText(kept)).toBeTruthy();
    }
    await press("Submit Check-in");
    await waitFor(() => expect(mockApi.posts).toHaveLength(1));
    expect(mockApi.posts[0][1]).toMatchObject({
      painLevel: 4, moodLevel: 5, energyLevel: 5, anxietyLevel: 4, appetiteLevel: 3, symptoms: ["Fatigue"],
    });
  });
});

describe("check-in: back goes to the question that was shown (phone)", () => {
  test("tracking mind only: Back from mood does not show pain", async () => {
    mockAuth.user = { id: 1, username: "Megan", trackingMode: "mental" };
    useLocalSearchParams.mockReturnValue({}); // sleep is asked
    await open();
    await press("Skip"); // sleep → mood (pain is never asked)
    await screen.findByText("How is your mood right now?");
    await press("back");
    await screen.findByText("How did you sleep?");
    expect(screen.queryByText("How is your pain right now?")).toBeNull();
  });

  test("tracking both: Back from mood does show pain", async () => {
    useLocalSearchParams.mockReturnValue({});
    await open();
    await press("Skip"); // sleep → pain
    await press("No pain"); // pain → mood
    await screen.findByText("How is your mood right now?");
    await press("back");
    await screen.findByText("How is your pain right now?");
  });
});

describe("check-in: Android hardware back", () => {
  test("steps back one question, and leaves the screen from the first one", async () => {
    await open();
    await press("No pain"); // first question → mood
    await screen.findByText("How is your mood right now?");
    expect(hardwareBack()).toBe(true);
    await screen.findByText("How is your pain right now?");
    // the first question: the default happens
    expect(hardwareBack()).toBe(false);
  });

  test("dismisses an ordinary toast before anything else", async () => {
    await open();
    await press("No pain");
    await press("Good"); // mood → toast, and energy underneath
    await screen.findByHintText(HINT);
    expect(hardwareBack()).toBe(true);
    await waitFor(() => expect(screen.queryByHintText(HINT)).toBeNull());
    await screen.findByText("How is your energy right now?"); // still where it was
  });

  test("from an edit, returns to the review", async () => {
    await open();
    await press("No pain");
    await pick("Good");
    await pressRole("Skip energy");
    await pressRole("Skip anxiety");
    await pressRole("Skip appetite");
    await press("Skip"); // symptoms → review
    await screen.findByText("Submit Check-in");
    fireEvent.press(screen.getByLabelText("Edit Mood level"));
    await screen.findByText("How is your mood right now?");
    expect(hardwareBack()).toBe(true);
    await screen.findByText("Submit Check-in");
  });
});

describe("check-in: toasts (phone)", () => {
  test("a toast announces itself politely and says a tap continues", async () => {
    await open();
    await press("No pain");
    await press("Good");
    const toast = await screen.findByHintText(HINT);
    expect(toast.props.accessibilityLiveRegion).toBe("polite");
  });

  test("a toast with the support link makes no tap-to-continue promise and waits for Continue", async () => {
    await open();
    await press("No pain");
    await press("Very Low"); // mood at its lowest
    const cont = await screen.findByRole("button", { name: "Continue the check-in" });
    expect(screen.getByRole("link")).toBeTruthy();
    expect(screen.queryByHintText(HINT)).toBeNull();
    fireEvent.press(cont);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Continue the check-in" })).toBeNull());
    await screen.findByText("How is your energy right now?");
  });
});
