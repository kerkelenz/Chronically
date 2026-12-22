import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CheckInModal from "./CheckInModal";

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
// the toast's tap target: a button that fills it
const tapToast = (toast) => userEvent.click(within(toast).getByRole("button"));

// press an answer; if a toast comes up, tap it away like a person in a hurry
async function pick(name) {
  await userEvent.click(await btn(name));
  const toast = screen.queryByRole("status");
  if (toast) await tapToast(toast);
  await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
}

describe("check-in: skipping the optional answers", () => {
  it("completes with mood alone; energy, anxiety and appetite go up as null", async () => {
    open();
    await userEvent.click(await btn("No pain"));
    await pick("Good"); // mood
    await userEvent.click(await btn("Skip energy"));
    await userEvent.click(await btn("Skip anxiety"));
    await userEvent.click(await btn("Skip appetite"));
    await userEvent.click(await btn("Skip")); // symptoms
    // the review calls the skipped answers what they are, and says nothing else
    expect(screen.getAllByText("Skipped")).toHaveLength(3);
    await userEvent.click(await btn("Submit Check-in"));
    await waitFor(() => expect(api.posts).toHaveLength(1));
    const [url, body] = api.posts[0];
    expect(url).toBe("/api/checkins");
    expect(body).toMatchObject({
      painLevel: null, moodLevel: 4, energyLevel: null, anxietyLevel: null, appetiteLevel: null, sleepLevel: null,
    });
  });

  it("mood has no Skip", async () => {
    open();
    await userEvent.click(await btn("No pain"));
    await screen.findByText("How is your mood right now?");
    expect(screen.queryByRole("button", { name: /^Skip mood/ })).toBeNull();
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
    await pick("Continue"); // these answers earn a combined toast too
    await screen.findByRole("button", { name: "Submit Check-in" });

    await userEvent.click(screen.getByRole("button", { name: "Edit Mood level" }));
    await screen.findByText("How is your mood right now?");
    await pick("Great");

    // back on the review with the new mood and everything else as it was
    await screen.findByRole("button", { name: "Submit Check-in" });
    expect(screen.getByText("Great")).toBeTruthy();
    expect(screen.queryByText("Okay")).toBeNull();
    for (const kept of ["Light", "Full", "Mild", "Fair", "Fatigue"]) {
      expect(screen.getByText(kept)).toBeTruthy();
    }
    await userEvent.click(screen.getByRole("button", { name: "Submit Check-in" }));
    await waitFor(() => expect(api.posts).toHaveLength(1));
    expect(api.posts[0][1]).toMatchObject({
      painLevel: 4, moodLevel: 5, energyLevel: 5, anxietyLevel: 4, appetiteLevel: 3, symptoms: ["Fatigue"],
    });
  });

  it("Edit symptoms keeps the chosen symptoms", async () => {
    open();
    await userEvent.click(await btn("No pain"));
    await pick("Good");
    await userEvent.click(await btn("Skip energy"));
    await userEvent.click(await btn("Skip anxiety"));
    await userEvent.click(await btn("Skip appetite"));
    await userEvent.click(await btn("Nausea"));
    await userEvent.click(await btn("Continue"));
    await userEvent.click(await btn("Edit symptoms"));
    // the picker opens with the symptom still ticked, not emptied
    await btn("Continue");
    await userEvent.click(await btn("Continue"));
    expect(await screen.findByText("Nausea")).toBeTruthy();
  });
});

describe("check-in: back goes to the question that was shown", () => {
  it("tracking mind only: Back from mood does not show pain", async () => {
    auth.user = { id: 1, username: "Megan", trackingMode: "mental" };
    open({ askSleep: true });
    await userEvent.click(await btn("Skip")); // sleep → mood (pain is never asked)
    await screen.findByText("How is your mood right now?");
    await userEvent.click(await btn("back"));
    await screen.findByText("How did you sleep?");
    expect(screen.queryByText("How is your pain right now?")).toBeNull();
  });

  it("tracking both: Back from mood does show pain", async () => {
    open({ askSleep: true });
    await userEvent.click(await btn("Skip")); // sleep → pain
    await userEvent.click(await btn("No pain")); // pain → mood
    await screen.findByText("How is your mood right now?");
    await userEvent.click(await btn("back"));
    await screen.findByText("How is your pain right now?");
  });
});

describe("check-in: toasts", () => {
  it("a tap dismisses an ordinary toast at once", async () => {
    open();
    await userEvent.click(await btn("No pain"));
    await userEvent.click(await btn("Good"));
    const toast = await screen.findByRole("status");
    await tapToast(toast);
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    await screen.findByText("How is your energy right now?");
  });

  it("without reduced motion the toast fades before it is removed", async () => {
    setReducedMotion(false);
    open();
    await userEvent.click(await btn("No pain"));
    await userEvent.click(await btn("Good"));
    const toast = await screen.findByRole("status");
    expect(toast.style.opacity).toBe("1");
    await tapToast(toast);
    expect(toast.style.opacity).toBe("0");
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  });

  it("a toast with the support link ignores a tap on the background and waits for Continue", async () => {
    open();
    await userEvent.click(await btn("No pain"));
    await userEvent.click(await btn("Very Low")); // mood at its lowest
    const toast = await screen.findByRole("status");
    // no dismiss-on-tap button here: only the link and Continue
    expect(within(toast).queryAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Continue the check-in"]);
    await userEvent.click(toast);
    expect(screen.getByRole("status")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Continue the check-in" }));
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  });
});

describe("check-in: one submit at a time", () => {
  const PREFILL = { painLevel: 3, moodLevel: 3, energyLevel: 3, anxietyLevel: 3, appetiteLevel: 3, symptoms: [] };

  it("two fast clicks on Submit make exactly one request, and the button says so", async () => {
    api.hold = true;
    open({ prefill: PREFILL });
    const submit = await btn("Submit Check-in");
    fireEvent.click(submit);
    fireEvent.click(submit);
    const saving = await screen.findByRole("button", { name: "Saving…" });
    expect(saving.disabled).toBe(true);
    expect(saving.getAttribute("aria-busy")).toBe("true");
    expect(api.posts.filter(([u]) => u === "/api/checkins")).toHaveLength(1);
    api.release();
    await screen.findByText("Back to Dashboard");
    expect(api.posts.filter(([u]) => u === "/api/checkins")).toHaveLength(1);
  });
});
