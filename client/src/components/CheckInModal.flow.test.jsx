import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CheckInModal from "./CheckInModal";
import { TOAST_MESSAGES, COMBINED_TOAST_MESSAGES } from "../utils/checkinCopy";

// ── a fake API: nothing to read, and the check-in write recorded ────────────
const api = vi.hoisted(() => ({ posts: [], hold: false, release: null }));
const auth = vi.hoisted(() => ({ user: { id: 1, username: "Megan" } }));

vi.mock("axios", () => ({
  default: {
    get: vi.fn(async (url) => (url.endsWith("/api/flares") ? { data: { flares: [] } } : { data: [] })),
    post: vi.fn(async (url, body) => {
      api.posts.push([url.replace(/^.*\/api/, "/api"), body]);
      // a slow save, so a second click can arrive while the first is in flight
      if (api.hold && url.endsWith("/api/checkins")) await new Promise((r) => { api.release = r; });
      return { data: {} };
    }),
  },
}));
vi.mock("../hooks/useAuth", () => ({ useAuth: () => ({ token: "t", user: auth.user }) }));
vi.mock("../lib/analytics", () => ({ track: vi.fn() }));

const NOW = new Date("2026-10-09T12:00:00");

const setReducedMotion = (matches) => {
  window.matchMedia = (query) => ({
    matches: matches && query.includes("prefers-reduced-motion"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  Object.assign(api, { posts: [], hold: false, release: null });
  auth.user = { id: 1, username: "Megan" };
  setReducedMotion(true); // toasts leave at once, so a test never waits on a fade
});
afterEach(() => {
  vi.useRealTimers();
  delete window.matchMedia;
});

const open = (props = {}) =>
  render(<CheckInModal onClose={vi.fn()} onComplete={vi.fn()} askSleep={false} {...props} />);
const btn = (name) => screen.findByRole("button", { name });
const question = (text) => screen.findByRole("heading", { level: 1, name: text });
// the toast's tap target: a button that fills it
const tapToast = (toast) => userEvent.click(within(toast).getByRole("button"));

// choose an answer (a radio); if a toast comes up, tap it away like a person in a hurry
async function pick(name) {
  await userEvent.click(await screen.findByRole("radio", { name }));
  const toast = screen.queryByRole("status");
  if (toast) await tapToast(toast);
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
}

// "No pain" answers with a toast, like any best answer
async function noPain() {
  await userEvent.click(await btn("No pain"));
  await tapToast(await screen.findByRole("status"));
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
}

describe("check-in: skipping the optional answers", () => {
  it("completes with mood alone; energy, anxiety and appetite go up as null", async () => {
    open();
    await noPain();
    await pick("Good"); // mood
    await userEvent.click(await btn("Skip energy"));
    await userEvent.click(await btn("Skip anxiety"));
    await userEvent.click(await btn("Skip appetite"));
    await userEvent.click(await btn("Skip")); // symptoms
    // three skipped, and pain — whose best answer is Very Light — reads No pain
    expect(screen.getAllByText("Skipped")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Pain, no pain. Change" })).toBeTruthy();
    await userEvent.click(await btn("Save check-in"));
    await waitFor(() => expect(api.posts).toHaveLength(1));
    const [url, body] = api.posts[0];
    expect(url).toBe("/api/checkins");
    expect(body).toMatchObject({
      painLevel: null, moodLevel: 4, energyLevel: null, anxietyLevel: null, appetiteLevel: null, sleepLevel: null,
    });
  });

  it("mood has no Skip", async () => {
    open();
    await noPain();
    await question("How is your mood right now?");
    expect(screen.queryByRole("button", { name: /^Skip/ })).toBeNull();
    expect(screen.getByText("Mood is the one question every check-in needs. Everything after it can be skipped.")).toBeTruthy();
  });
});

describe("check-in: answers survive going back and editing", () => {
  it("editing Mood from the review changes only Mood", async () => {
    open();
    await pick("Light"); // pain 4
    await pick("Okay"); // mood 3
    await pick("Full"); // energy 5
    await pick("Mild"); // anxiety 4
    await pick("Fair"); // appetite 3
    await userEvent.click(await btn("Fatigue"));
    // these answers earn a combined toast too
    await userEvent.click(await btn("Continue"));
    const toast = screen.queryByRole("status");
    if (toast) await tapToast(toast);
    await screen.findByRole("button", { name: "Save check-in" });

    await userEvent.click(screen.getByRole("button", { name: "Mood, okay. Change" }));
    await question("How is your mood right now?");
    await pick("Great");

    // back on the review with the new mood and everything else as it was
    await screen.findByRole("button", { name: "Save check-in" });
    expect(screen.getByRole("button", { name: "Mood, great. Change" })).toBeTruthy();
    expect(screen.queryByText("Okay")).toBeNull();
    for (const kept of ["Light", "Full", "Mild", "Fair", "Fatigue"]) {
      expect(screen.getByText(kept)).toBeTruthy();
    }
    await userEvent.click(screen.getByRole("button", { name: "Save check-in" }));
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0][1]).toMatchObject({
      painLevel: 4, moodLevel: 5, energyLevel: 5, anxietyLevel: 4, appetiteLevel: 3, symptoms: ["Fatigue"],
    });
  });

  it("Edit symptoms keeps the chosen symptoms", async () => {
    open();
    await noPain();
    await pick("Good");
    await userEvent.click(await btn("Skip energy"));
    await userEvent.click(await btn("Skip anxiety"));
    await userEvent.click(await btn("Skip appetite"));
    await userEvent.click(await btn("Nausea"));
    await userEvent.click(await btn("Continue"));
    await userEvent.click(await btn("Edit symptoms"));
    // the picker opens with the symptom still ticked, not emptied
    expect((await btn("Nausea")).getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(await btn("Continue"));
    expect(await screen.findByText("Nausea")).toBeTruthy();
  });
});

describe("check-in: Edit symptoms from the review", () => {
  it("with no symptoms chosen, Edit still comes back to the review", async () => {
    open();
    await noPain();
    await pick("Good");
    await userEvent.click(await btn("Skip energy"));
    await userEvent.click(await btn("Skip anxiety"));
    await userEvent.click(await btn("Skip appetite"));
    await userEvent.click(await btn("Skip")); // symptoms
    expect(await screen.findByText("None")).toBeTruthy();
    await userEvent.click(await btn("Edit symptoms"));
    await userEvent.click(await btn("Nausea"));
    await userEvent.click(await btn("Continue"));
    // straight back to the review, the symptom added, with no toast in between
    expect(await btn("Save check-in")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("Nausea")).toBeTruthy();
  });
});

describe("check-in: back goes to the question that was shown", () => {
  it("tracking mind only: Back from mood does not show pain", async () => {
    auth.user = { id: 1, username: "Megan", trackingMode: "mental" };
    open({ askSleep: true });
    await userEvent.click(await btn("Skip sleep")); // sleep → mood (pain is never asked)
    await question("How is your mood right now?");
    await userEvent.click(await btn("Previous question"));
    await question("How did you sleep?");
    expect(screen.queryByText("How is your pain right now?")).toBeNull();
  });

  it("tracking both: Back from mood does show pain", async () => {
    open({ askSleep: true });
    await userEvent.click(await btn("Skip sleep")); // sleep → pain
    await noPain(); // pain → mood
    await question("How is your mood right now?");
    await userEvent.click(await btn("Previous question"));
    await question("How is your pain right now?");
  });
});

describe("check-in: toasts", () => {
  it("No pain gets a best-answer toast, moves on to mood, and is still stored as no value", async () => {
    open();
    await userEvent.click(await btn("No pain"));
    const toast = await screen.findByRole("status");
    expect(TOAST_MESSAGES.best.some((line) => toast.textContent.includes(line))).toBe(true);
    await tapToast(toast);
    await question("How is your mood right now?");
    await pick("Okay");
    await userEvent.click(await btn("Skip the rest and review"));
    await userEvent.click(await btn("Save check-in"));
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0][1].painLevel).toBeNull();
  });

  // one other best answer: two together earn the good check-in toast
  it.each([["both", true], ["mental", false]])("tracking %s: No pain counts towards the combined toast: %s", async (trackingMode, counts) => {
    auth.user = { ...auth.user, trackingMode };
    open();
    if (counts) await noPain();
    await pick("Great"); // mood 5
    await userEvent.click(await btn("Skip energy"));
    await userEvent.click(await btn("Skip anxiety"));
    await userEvent.click(await btn("Skip appetite"));
    await userEvent.click(await btn("Skip")); // symptoms
    if (!counts) {
      // straight to the review, no toast in between
      expect(screen.queryByRole("status")).toBeNull();
      expect(screen.getByRole("button", { name: "Save check-in" })).toBeTruthy();
      return;
    }
    const toast = await screen.findByRole("status");
    expect(COMBINED_TOAST_MESSAGES.twoOrMoreBest.some((line) => toast.textContent.includes(line))).toBe(true);
  });

  it("a tap dismisses an ordinary toast at once", async () => {
    open();
    await noPain();
    await userEvent.click(await screen.findByRole("radio", { name: "Good" }));
    const toast = await screen.findByRole("status");
    await tapToast(toast);
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    await question("How is your energy right now?");
  });

  it("without reduced motion the toast fades before it is removed", async () => {
    setReducedMotion(false);
    open();
    await noPain();
    await userEvent.click(await screen.findByRole("radio", { name: "Good" }));
    const toast = await screen.findByRole("status");
    expect(toast.style.opacity).toBe("1");
    await tapToast(toast);
    expect(toast.style.opacity).toBe("0");
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  });

  it("a toast with the support link ignores a tap on the background and waits for Continue", async () => {
    open();
    await noPain();
    await userEvent.click(await screen.findByRole("radio", { name: "Very Low" })); // mood at its lowest
    const toast = await screen.findByRole("status");
    // no dismiss-on-tap button here: only the link and Continue
    expect(within(toast).queryAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Continue the check-in"]);
    expect(within(toast).getByRole("link").getAttribute("href")).toBe("/support");
    await userEvent.click(toast);
    expect(screen.getByRole("status")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Continue the check-in" }));
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  });
});

describe("check-in: one submit at a time", () => {
  const PREFILL = { painLevel: 3, moodLevel: 3, energyLevel: 3, anxietyLevel: 3, appetiteLevel: 3, symptoms: [] };

  it("two fast clicks on Save make exactly one request, and the button says so", async () => {
    api.hold = true;
    open({ prefill: PREFILL });
    const submit = await btn("Save check-in");
    fireEvent.click(submit);
    fireEvent.click(submit);
    const saving = await screen.findByRole("button", { name: "Saving…" });
    expect(saving.disabled).toBe(true);
    expect(saving.getAttribute("aria-busy")).toBe("true");
    expect(api.posts.filter(([u]) => u === "/api/checkins")).toHaveLength(1);
    api.release();
    await btn("Done");
    expect(api.posts.filter(([u]) => u === "/api/checkins")).toHaveLength(1);
  });
});

describe("check-in: Continue on an answered step", () => {
  it("a first pass has none; going back to an answered step offers it, keeps the value, and shows no toast", async () => {
    open();
    await noPain();
    await question("How is your mood right now?");
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();
    await pick("Good");
    await question("How is your energy right now?");
    expect(screen.queryByRole("button", { name: "Continue" })).toBeNull();

    await userEvent.click(await btn("Previous question"));
    await question("How is your mood right now?");
    expect(screen.getByRole("radio", { name: "Good" }).checked).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.queryByRole("status")).toBeNull();
    await question("How is your energy right now?");

    // the kept value is what goes up
    for (const skip of ["Skip energy", "Skip anxiety", "Skip appetite", "Skip"]) await userEvent.click(await btn(skip));
    await userEvent.click(await btn("Save check-in"));
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0][1].moodLevel).toBe(4);
  });

  it("from the review, Continue returns to the review", async () => {
    open({ prefill: { painLevel: 3, moodLevel: 3, energyLevel: 3, anxietyLevel: 3, appetiteLevel: 3, symptoms: [] } });
    await userEvent.click(await btn("Energy, low. Change"));
    await question("How is your energy right now?");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.queryByRole("status")).toBeNull();
    await btn("Save check-in");
  });
});

describe("check-in: Skip the rest and review", () => {
  it("is absent before mood is answered, present after, and leaves the rest null", async () => {
    open();
    await question("How is your pain right now?");
    expect(screen.queryByRole("button", { name: "Skip the rest and review" })).toBeNull();
    await noPain();
    await question("How is your mood right now?");
    expect(screen.queryByRole("button", { name: "Skip the rest and review" })).toBeNull();
    await pick("Good");
    await question("How is your energy right now?");
    await userEvent.click(await btn("Skip the rest and review"));
    expect(screen.queryByRole("status")).toBeNull();
    await userEvent.click(await btn("Save check-in"));
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0][1]).toMatchObject({
      painLevel: null, moodLevel: 4, energyLevel: null, anxietyLevel: null, appetiteLevel: null, sleepLevel: null, symptoms: null,
    });
  });

  it("is not offered when editing one answer from the review", async () => {
    open({ prefill: { painLevel: 3, moodLevel: 3, energyLevel: 3, anxietyLevel: 3, appetiteLevel: 3, symptoms: [] } });
    await userEvent.click(await btn("Anxiety, moderate. Change"));
    await question("How is your anxiety right now?");
    expect(screen.queryByRole("button", { name: "Skip the rest and review" })).toBeNull();
  });
});

describe("check-in: the progress bar", () => {
  it("reads Question 1 of 7 for the day's first check-in with pain tracked", async () => {
    open({ askSleep: true });
    expect(await screen.findByRole("progressbar", { name: "Question 1 of 7" })).toBeTruthy();
    await userEvent.click(await btn("Skip sleep"));
    expect(await screen.findByRole("progressbar", { name: "Question 2 of 7" })).toBeTruthy();
  });

  it("reads Question 1 of 5 for a later check-in, mind only", async () => {
    auth.user = { id: 1, username: "Megan", trackingMode: "mental" };
    open({ askSleep: false });
    await question("How is your mood right now?");
    expect(screen.getByRole("progressbar", { name: "Question 1 of 5" })).toBeTruthy();
  });

  it("is not on the review", async () => {
    open({ prefill: { painLevel: 3, moodLevel: 3, energyLevel: 3, anxietyLevel: 3, appetiteLevel: 3, symptoms: [] } });
    await btn("Save check-in");
    expect(screen.queryByRole("progressbar")).toBeNull();
  });
});

describe("check-in: the review", () => {
  it("each value is one button ending in Change, opening its step; saving keeps the rest", async () => {
    open({ prefill: { painLevel: 3, moodLevel: 3, energyLevel: 3, anxietyLevel: 3, appetiteLevel: 3, symptoms: ["Nausea"] } });
    await btn("Save check-in");
    const rows = screen.getAllByRole("button", { name: /\. Change$/ });
    expect(rows.map((r) => r.getAttribute("aria-label"))).toEqual([
      "Pain, moderate. Change", "Mood, okay. Change", "Energy, low. Change", "Anxiety, moderate. Change", "Appetite, fair. Change",
    ]);
    await userEvent.click(screen.getByRole("button", { name: "Appetite, fair. Change" }));
    await question("How is your appetite right now?");
    await pick("Great");
    await btn("Save check-in");
    expect(screen.getByRole("button", { name: "Appetite, great. Change" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Save check-in" }));
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0][1]).toMatchObject({
      painLevel: 3, moodLevel: 3, energyLevel: 3, anxietyLevel: 3, appetiteLevel: 5, symptoms: ["Nausea"],
    });
  });

  it("a skipped metric reads Skipped, and its row says so", async () => {
    open({ prefill: { painLevel: 3, moodLevel: 3, energyLevel: null, anxietyLevel: 3, appetiteLevel: 3, symptoms: [] } });
    expect(await btn("Energy, skipped. Change")).toBeTruthy();
    expect(screen.getByText("Skipped")).toBeTruthy();
    expect(screen.getByText("None")).toBeTruthy();
  });

  it("a failed save shows the error as an alert and the review stays open", async () => {
    const axios = (await import("axios")).default;
    axios.post.mockImplementationOnce(async () => { throw { response: { data: { error: "That didn't save." } } }; });
    open({ prefill: { painLevel: 3, moodLevel: 3, energyLevel: 3, anxietyLevel: 3, appetiteLevel: 3, symptoms: [] } });
    await userEvent.click(await btn("Save check-in"));
    expect((await screen.findByRole("alert")).textContent).toBe("That didn't save.");
    expect(screen.getByRole("button", { name: "Save check-in" })).toBeTruthy();
  });

  it("Add a note opens the note field", async () => {
    open({ prefill: { painLevel: 3, moodLevel: 3, energyLevel: 3, anxietyLevel: 3, appetiteLevel: 3, symptoms: [] } });
    await userEvent.click(await btn("Add a note to this check-in"));
    expect(screen.getByRole("textbox", { name: "Anything else about today?" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove note" })).toBeTruthy();
  });
});

describe("check-in: the answers are radios", () => {
  it("real radio inputs, best first, with the chosen one checked", async () => {
    open();
    await noPain();
    await question("How is your mood right now?");
    const radios = screen.getAllByRole("radio");
    expect(radios.map((r) => r.tagName)).toEqual(["INPUT", "INPUT", "INPUT", "INPUT", "INPUT"]);
    expect(radios.map((r) => r.type)).toEqual(["radio", "radio", "radio", "radio", "radio"]);
    expect(screen.getByRole("group", { name: "How is your mood right now?" })).toBeTruthy();
    expect(radios.every((r) => !r.checked)).toBe(true);
    await pick("Good");
    await userEvent.click(await btn("Previous question"));
    await question("How is your mood right now?");
    const after = screen.getAllByRole("radio");
    expect(after.filter((r) => r.checked).map((r) => r.value)).toEqual(["4"]);
  });

  it("the arrow keys move the choice without moving on; Enter chooses it", async () => {
    // jsdom has no CSS.escape, which user-event uses to walk a radio group
    globalThis.CSS ??= {};
    globalThis.CSS.escape ??= (s) => String(s).replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`);
    open();
    await noPain();
    await question("How is your mood right now?");
    screen.getByRole("radio", { name: "Great" }).focus();
    await userEvent.keyboard("{ArrowDown}");
    // still on mood, nothing chosen yet, no toast
    expect(screen.getByRole("heading", { level: 1, name: "How is your mood right now?" })).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("radio", { name: "Good" }).checked).toBe(true);
    await userEvent.keyboard("{Enter}");
    const toast = await screen.findByRole("status");
    await tapToast(toast);
    await question("How is your energy right now?");
    for (const skip of ["Skip energy", "Skip anxiety", "Skip appetite", "Skip"]) await userEvent.click(await btn(skip));
    await userEvent.click(await btn("Save check-in"));
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0][1].moodLevel).toBe(4);
  });
});
