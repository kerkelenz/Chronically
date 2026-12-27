import { AccessibilityInfo, BackHandler, StyleSheet } from "react-native";
import { render, screen, fireEvent, waitFor, within, act } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import CheckInScreen from "../app/checkin";
import { TOAST_MESSAGES, COMBINED_TOAST_MESSAGES } from "../theme/checkinCopy";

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

const NOW = new Date("2026-10-09T12:00:00"); // local, in the pinned zone
const HINT = "Tap to continue"; // what an ordinary toast carries
const T = { timeout: 10000 };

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
const press = async (text) => fireEvent.press(await screen.findByText(text, {}, T));
const pressRole = async (name) => fireEvent.press(await screen.findByRole("button", { name }, T));
const question = (text) => screen.findByRole("header", { name: text }, T);

// press an answer; if a toast comes up, tap it away like a person in a hurry
async function pick(text) {
  await press(text);
  const toast = screen.queryByHintText(HINT);
  if (toast) fireEvent.press(toast);
  await waitFor(() => expect(screen.queryByHintText(HINT)).toBeNull());
}

// "No pain" answers with a toast, like any best answer
async function noPain() {
  await pressRole("No pain");
  fireEvent.press(await screen.findByHintText(HINT, {}, T));
  await waitFor(() => expect(screen.queryByHintText(HINT)).toBeNull());
}

// a quick way to the review: no pain, mood Good, skip the rest one by one
async function toReview() {
  await noPain();
  await pick("Good"); // mood
  await pressRole("Skip energy");
  await pressRole("Skip anxiety");
  await pressRole("Skip appetite");
  await press("Skip"); // symptoms
  await screen.findByText("Save check-in", {}, T);
}

describe("check-in: skipping the optional answers (phone)", () => {
  test("completes with mood alone; pain, energy, anxiety and appetite go up as null", async () => {
    await open();
    await toReview();
    // the review calls the skipped answers what they are
    // three skipped, and pain — whose best answer is Very Light — reads No pain
    expect(screen.getAllByText("Skipped")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Pain, no pain. Change" })).toBeTruthy();
    await press("Save check-in");
    await waitFor(() => expect(mockApi.posts).toHaveLength(1));
    const [url, body] = mockApi.posts[0];
    expect(url).toBe("/api/checkins");
    expect(body).toMatchObject({
      painLevel: null, moodLevel: 4, energyLevel: null, anxietyLevel: null, appetiteLevel: null, sleepLevel: null,
    });
  });

  test("mood has no Skip, and says why", async () => {
    await open();
    await noPain();
    await question("How is your mood right now?");
    expect(screen.queryByRole("button", { name: /^Skip mood/ })).toBeNull();
    expect(screen.queryByText("Skip")).toBeNull();
    expect(screen.getByText("Mood is the one question every check-in needs. Everything after it can be skipped.")).toBeTruthy();
  });
});

describe("check-in: answers are radios (phone)", () => {
  test("five radios, best first, with the chosen one checked when you come back", async () => {
    await open();
    await noPain();
    await question("How is your mood right now?");
    const radios = screen.getAllByRole("radio");
    expect(radios.map((r) => r.props.accessibilityLabel)).toEqual(["Great", "Good", "Okay", "Low", "Very Low"]);
    expect(screen.queryAllByRole("radio", { checked: true })).toHaveLength(0);
    await pick("Good");
    await question("How is your energy right now?");
    await pressRole("Previous question");
    await question("How is your mood right now?");
    expect(screen.getByRole("radio", { name: "Good", checked: true })).toBeTruthy();
    expect(screen.getAllByRole("radio", { checked: true })).toHaveLength(1);
  });
});

describe("check-in: Continue on an answered step (phone)", () => {
  test("absent on a first pass; after going back, keeps the value with no toast", async () => {
    await open();
    await question("How is your pain right now?");
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    await pick("Light"); // pain 4
    await question("How is your mood right now?");
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();

    await pressRole("Previous question");
    await question("How is your pain right now?");
    fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    // no toast: straight on to mood
    expect(screen.queryByHintText(HINT)).toBeNull();
    await question("How is your mood right now?");

    await pick("Good");
    await pressRole("Skip energy");
    await pressRole("Skip anxiety");
    await pressRole("Skip appetite");
    await press("Skip");
    await press("Save check-in");
    await waitFor(() => expect(mockApi.posts).toHaveLength(1));
    expect(mockApi.posts[0][1]).toMatchObject({ painLevel: 4, moodLevel: 4 });
  });
});

describe("check-in: skip the rest and review (phone)", () => {
  test("absent before mood is answered, present after, and posts null for every unanswered metric", async () => {
    await open();
    await question("How is your pain right now?");
    expect(screen.queryByRole("button", { name: "Skip the rest and review" })).toBeNull();
    await pick("Light"); // pain 4
    await question("How is your mood right now?");
    expect(screen.queryByRole("button", { name: "Skip the rest and review" })).toBeNull();
    await pick("Okay"); // mood 3
    await question("How is your energy right now?");
    fireEvent.press(screen.getByRole("button", { name: "Skip the rest and review" }));
    // no toast, straight to the review
    expect(screen.queryByHintText(HINT)).toBeNull();
    await screen.findByText("Does this look right?", {}, T);
    expect(screen.getAllByText("Skipped")).toHaveLength(3);
    await press("Save check-in");
    await waitFor(() => expect(mockApi.posts).toHaveLength(1));
    expect(mockApi.posts[0][1]).toMatchObject({
      painLevel: 4, moodLevel: 3, energyLevel: null, anxietyLevel: null, appetiteLevel: null, sleepLevel: null, symptoms: null,
    });
  });

  test("not offered on a step reached from the review", async () => {
    await open();
    await toReview();
    fireEvent.press(screen.getByRole("button", { name: "Energy, skipped. Change" }));
    await question("How is your energy right now?");
    expect(screen.queryByRole("button", { name: "Skip the rest and review" })).toBeNull();
  });
});

describe("check-in: the review lists every metric asked (phone)", () => {
  test("a skipped sleep on the day's first check-in has its own Skipped row", async () => {
    useLocalSearchParams.mockReturnValue({}); // sleep is asked
    await open();
    await pressRole("Skip sleep");
    await toReview();
    expect(screen.getByRole("button", { name: "Sleep, skipped. Change" })).toBeTruthy();
  });
});

describe("check-in: progress (phone)", () => {
  test("a first check-in of the day with pain tracked has seven questions", async () => {
    useLocalSearchParams.mockReturnValue({}); // sleep is asked
    await open();
    expect(await screen.findByLabelText("Question 1 of 7", {}, T)).toBeTruthy();
    await pressRole("Skip sleep");
    expect(await screen.findByLabelText("Question 2 of 7", {}, T)).toBeTruthy();
  });

  test("a later check-in in mind-only mode has five", async () => {
    mockAuth.user = { id: 1, username: "Megan", trackingMode: "mental" };
    await open();
    await question("How is your mood right now?");
    expect(screen.getByLabelText("Question 1 of 5")).toBeTruthy();
  });

  test("no progress bar on the review", async () => {
    await open();
    await toReview();
    expect(screen.queryByLabelText(/^Question \d+ of \d+$/)).toBeNull();
  });
});

describe("check-in: answers survive going back and editing (phone)", () => {
  test("every review row is one button ending in Change; editing Mood changes only Mood", async () => {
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
    await screen.findByText("Save check-in", {}, T);

    const rows = screen.getAllByRole("button", { name: /\. Change$/ });
    expect(rows.map((r) => r.props.accessibilityLabel)).toEqual([
      "Pain, light. Change", "Mood, okay. Change", "Energy, full. Change", "Anxiety, mild. Change", "Appetite, fair. Change",
    ]);

    fireEvent.press(screen.getByRole("button", { name: "Mood, okay. Change" }));
    await question("How is your mood right now?");
    await pick("Great");

    await screen.findByText("Save check-in", {}, T);
    expect(screen.getByRole("button", { name: "Mood, great. Change" })).toBeTruthy();
    for (const kept of ["Light", "Full", "Mild", "Fair", "Fatigue"]) {
      expect(screen.getByText(kept)).toBeTruthy();
    }
    await press("Save check-in");
    await waitFor(() => expect(mockApi.posts).toHaveLength(1));
    expect(mockApi.posts[0][1]).toMatchObject({
      painLevel: 4, moodLevel: 5, energyLevel: 5, anxietyLevel: 4, appetiteLevel: 3, symptoms: ["Fatigue"],
    });
  });

  test("each row opens its own step, which offers Continue", async () => {
    await open();
    await toReview();
    const steps = [
      ["Pain, no pain. Change", "How is your pain right now?"],
      ["Mood, good. Change", "How is your mood right now?"],
      ["Appetite, skipped. Change", "How is your appetite right now?"],
    ];
    for (const [row, q] of steps) {
      fireEvent.press(screen.getByRole("button", { name: row }));
      await question(q);
      if (row.startsWith("Mood")) {
        // Continue keeps the answer and goes straight back to the review
        fireEvent.press(screen.getByRole("button", { name: "Continue" }));
      } else {
        const metric = row.split(",")[0].toLowerCase();
        if (metric === "pain") await noPain();
        else await pressRole(`Skip ${metric}`);
      }
      await screen.findByText("Save check-in", {}, T);
    }
    expect(screen.getByRole("button", { name: "Mood, good. Change" })).toBeTruthy();
  });
});

describe("check-in: saving (phone)", () => {
  test("Save is disabled and reads Saving… while in flight; two fast presses make one POST", async () => {
    const api = require("../lib/api").default;
    let release;
    api.post.mockImplementationOnce((url, body) => {
      mockApi.posts.push([url, body]);
      return new Promise((resolve) => { release = () => resolve({ data: {} }); });
    });
    await open();
    await toReview();
    const save = screen.getByRole("button", { name: "Save check-in" });
    fireEvent.press(save);
    fireEvent.press(save);
    const busy = await screen.findByRole("button", { name: "Saving…" }, T);
    expect(busy.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    fireEvent.press(busy);
    expect(mockApi.posts).toHaveLength(1);
    await act(async () => release());
    await screen.findByRole("button", { name: "Done" }, T);
    expect(mockApi.posts).toHaveLength(1);
  });

  test("a failed save shows the error as an alert and stays on the review", async () => {
    const api = require("../lib/api").default;
    api.post.mockImplementationOnce(async () => { throw new Error("offline"); });
    await open();
    await toReview();
    await press("Save check-in");
    expect(await screen.findByRole("alert", { name: "Something went wrong. Please try again." }, T)).toBeTruthy();
    expect(screen.getByText("Does this look right?")).toBeTruthy();
  });
});

describe("check-in: back goes to the question that was shown (phone)", () => {
  test("tracking mind only: Back from mood does not show pain", async () => {
    mockAuth.user = { id: 1, username: "Megan", trackingMode: "mental" };
    useLocalSearchParams.mockReturnValue({}); // sleep is asked
    await open();
    await press("Skip"); // sleep → mood (pain is never asked)
    await question("How is your mood right now?");
    await pressRole("Previous question");
    await question("How did you sleep?");
    expect(screen.queryByText("How is your pain right now?")).toBeNull();
  });

  test("tracking both: Back from mood does show pain", async () => {
    useLocalSearchParams.mockReturnValue({});
    await open();
    await press("Skip"); // sleep → pain
    await noPain(); // pain → mood
    await question("How is your mood right now?");
    await pressRole("Previous question");
    await question("How is your pain right now?");
  });

  test("the first question has no Previous question control", async () => {
    await open();
    await question("How is your pain right now?");
    expect(screen.queryByRole("button", { name: "Previous question" })).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });
});

describe("check-in: Android hardware back", () => {
  test("steps back one question, and leaves the screen from the first one", async () => {
    await open();
    await noPain(); // first question → mood
    await question("How is your mood right now?");
    expect(hardwareBack()).toBe(true);
    await question("How is your pain right now?");
    // the first question: the default happens
    expect(hardwareBack()).toBe(false);
  });

  test("dismisses an ordinary toast before anything else", async () => {
    await open();
    await noPain();
    await press("Good"); // mood → toast, and energy underneath
    await screen.findByHintText(HINT, {}, T);
    expect(hardwareBack()).toBe(true);
    await waitFor(() => expect(screen.queryByHintText(HINT)).toBeNull());
    await question("How is your energy right now?"); // still where it was
  });

  test("from an edit, returns to the review", async () => {
    await open();
    await toReview();
    fireEvent.press(screen.getByRole("button", { name: "Mood, good. Change" }));
    await question("How is your mood right now?");
    expect(hardwareBack()).toBe(true);
    await screen.findByText("Save check-in", {}, T);
  });
});

describe("check-in: toasts (phone)", () => {
  test("No pain gets a best-answer toast, moves on to mood, and is still stored as no value", async () => {
    await open();
    await pressRole("No pain");
    const toast = await screen.findByHintText(HINT, {}, T);
    expect(TOAST_MESSAGES.best.filter((line) => within(toast).queryByText(line))).toHaveLength(1);
    fireEvent.press(toast);
    await question("How is your mood right now?");
    await pick("Okay");
    await press("Skip the rest and review");
    await press("Save check-in");
    await waitFor(() => expect(mockApi.posts).toHaveLength(1));
    expect(mockApi.posts[0][1].painLevel).toBeNull();
  });

  // one other best answer: two together earn the good check-in toast
  test.each([["both", true], ["mental", false]])("tracking %s: No pain counts towards the combined toast: %s", async (trackingMode, counts) => {
    mockAuth.user = { ...mockAuth.user, trackingMode };
    await open();
    if (counts) await noPain();
    await pick("Great"); // mood 5
    await pressRole("Skip energy");
    await pressRole("Skip anxiety");
    await pressRole("Skip appetite");
    await press("Skip"); // symptoms
    if (!counts) {
      // straight to the review, no toast in between
      expect(screen.queryByHintText(HINT)).toBeNull();
      expect(screen.getByText("Save check-in")).toBeTruthy();
      return;
    }
    const toast = await screen.findByHintText(HINT, {}, T);
    expect(COMBINED_TOAST_MESSAGES.twoOrMoreBest.filter((line) => within(toast).queryByText(line))).toHaveLength(1);
  });

  test("a toast announces itself politely and says a tap continues", async () => {
    await open();
    await noPain();
    await press("Good");
    const toast = await screen.findByHintText(HINT, {}, T);
    expect(toast.props.accessibilityLiveRegion).toBe("polite");
  });

  test("a toast with the support link makes no tap-to-continue promise and waits for Continue", async () => {
    await open();
    await noPain();
    await press("Very Low"); // mood at its lowest
    const cont = await screen.findByRole("button", { name: "Continue the check-in" }, T);
    expect(screen.getByRole("link")).toBeTruthy();
    expect(screen.queryByHintText(HINT)).toBeNull();
    fireEvent.press(cont);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Continue the check-in" })).toBeNull());
    await question("How is your energy right now?");
  });
});

describe("check-in: the celebration (phone)", () => {
  test("after saving: Done, never Back to Dashboard", async () => {
    await open();
    await toReview();
    await press("Save check-in");
    expect(await screen.findByRole("button", { name: "Done" }, T)).toBeTruthy();
    expect(screen.queryByText("Back to Dashboard")).toBeNull();
  });
});

describe("check-in: the header (phone)", () => {
  test("sits below the status bar, and the footer above the home indicator", async () => {
    render(
      <SafeAreaProvider
        initialMetrics={{ frame: { x: 0, y: 0, width: 440, height: 956 }, insets: { top: 62, left: 0, right: 0, bottom: 34 } }}
      >
        <CheckInScreen />
      </SafeAreaProvider>,
    );
    const holdsBoth = (n) => {
      for (let p = n; p; p = p.parent) if (p.props.testID === "screen-safe-area") return StyleSheet.flatten(p.props.style);
      return null;
    };
    const close = holdsBoth(await screen.findByRole("button", { name: "Close" }, T));
    const footer = holdsBoth(await screen.findByRole("button", { name: "No pain" }, T));
    expect(close.paddingTop).toBe(62);
    expect(footer.paddingBottom).toBe(34);
  });

  test("Close is 44 tall and leaves on the first press, from the first question and a later one", async () => {
    router.canGoBack = () => true;
    await open();
    const leaves = async () => {
      router.back.mockClear();
      const close = await screen.findByRole("button", { name: "Close" }, T);
      expect(StyleSheet.flatten(close.props.style).minHeight).toBeGreaterThanOrEqual(44);
      fireEvent.press(close);
      expect(router.back).toHaveBeenCalledTimes(1);
    };
    await question("How is your pain right now?");
    await leaves();
    await noPain();
    await pick("Good");
    await question("How is your energy right now?");
    await leaves();
    expect(mockApi.posts).toHaveLength(0);
  });
});
