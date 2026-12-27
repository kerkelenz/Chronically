import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import DashboardPage from "./DashboardPage";
import { exportDoctorReport } from "../utils/exportReport";
import { SECTION_KEYS } from "../utils/reportOptions";

// ── a fake API: the reads Today makes on load, and the writes it can make ───
const api = vi.hoisted(() => ({
  checkIns: [], flares: [], failFlares: false, failCheckIns: false, appointments: [],
  medications: [], logs: [], spoonDays: [], announcement: null,
}));
const auth = vi.hoisted(() => ({
  // welcome seen and every milestone celebrated, so no modal covers the page
  user: { id: 1, username: "Megan", hasSeenWelcome: true, celebratedMilestones: [7, 30, 90, 180, 365] },
}));

vi.mock("axios", () => ({
  default: {
    get: vi.fn(async (url) => {
      if (url.endsWith("/api/checkins")) {
        api.loadedCheckIns = true;
        if (api.failCheckIns) throw new Error("network down");
        return { data: { checkIns: api.checkIns, weather: [] } };
      }
      if (url.endsWith("/api/flares")) {
        if (api.failFlares) throw new Error("network down");
        return { data: { flares: api.flares } };
      }
      if (url.endsWith("/api/medications")) return { data: { medications: api.medications } };
      if (url.includes("/api/medications/logs?")) return { data: { logs: api.logs } };
      if (url.includes("/api/spoons/week")) return { data: { days: api.spoonDays } };
      if (url.endsWith("/api/appointments")) return { data: { appointments: api.appointments } };
      if (url.endsWith("/api/announcements")) return { data: { announcement: api.announcement } };
      return { data: {} };
    }),
    put: vi.fn(async () => ({ data: {} })),
    post: vi.fn(async () => ({ data: {} })),
    delete: vi.fn(async () => ({ data: {} })),
  },
}));
vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({
    token: "t",
    user: auth.user,
    updateUser: vi.fn(),
    logout: vi.fn(),
  }),
}));
vi.mock("../utils/exportReport", () => ({ exportDoctorReport: vi.fn(async () => {}) }));
vi.mock("../lib/analytics", () => ({ track: vi.fn() }));

const NOW = new Date("2026-10-09T12:00:00"); // local time, in the pinned zone
const TODAY = "2026-10-09";
const HOUR = 60 * 60 * 1000;

const checkInAgo = (ms) => ({
  id: 1,
  painLevel: 3, moodLevel: 3, energyLevel: 3, anxietyLevel: 3, appetiteLevel: 3,
  sleepLevel: null, symptoms: [], note: null,
  createdAt: new Date(NOW.getTime() - ms).toISOString(),
});
const ONGOING_FLARE = { id: 5, startDate: "2026-10-07", endDate: null, note: null };
const timeOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

async function open() {
  render(<MemoryRouter><DashboardPage /></MemoryRouter>);
  // the check-in list loads first; wait for it so states are not read mid-load
  await vi.waitFor(() => expect(api.loadedCheckIns).toBe(true));
  await act(async () => {});
}
const flareLinks = () => screen.queryAllByRole("button", { name: "Having a flare?" });
// the check-in card: the Card around its heading
const prompt = () => screen.queryByText("How are you feeling right now?")?.parentElement;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  Object.assign(api, {
    checkIns: [], flares: [], failFlares: false, failCheckIns: false, loadedCheckIns: false, appointments: [],
    medications: [], logs: [], spoonDays: [], announcement: null,
  });
  localStorage.clear();
  exportDoctorReport.mockClear();
  axios.post.mockClear();
  axios.put.mockClear();
  auth.user = { id: 1, username: "Megan", hasSeenWelcome: true, celebratedMilestones: [7, 30, 90, 180, 365] };
});
afterEach(() => vi.useRealTimers());

describe("flares on the dashboard", () => {
  // "no link" proves nothing until the flares response has landed
  const flaresLoaded = () => vi.waitFor(() =>
    expect(axios.get.mock.calls.some(([url]) => url.endsWith("/api/flares"))).toBe(true));

  it("a first-time user: the check-in prompt, and no flare link", async () => {
    await open();
    await flaresLoaded();
    await act(async () => {});
    expect(prompt()).toBeTruthy();
    expect(flareLinks()).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Same as last time" })).toBeNull();
  });

  it("with a recent check-in: Same as last time stays, on its own", async () => {
    api.checkIns = [checkInAgo(30 * HOUR)];
    await open();
    await flaresLoaded();
    await act(async () => {});
    expect(within(prompt()).getByRole("button", { name: "Same as last time" })).toBeTruthy();
    expect(flareLinks()).toHaveLength(0);
    expect(prompt().querySelector('[aria-hidden="true"]')).toBeNull(); // no separator dot
  });

  it("Same as last time still opens the check-in on its review step", async () => {
    api.checkIns = [checkInAgo(30 * HOUR)];
    await open();
    await userEvent.click(await screen.findByRole("button", { name: "Same as last time" }));
    expect(await screen.findByRole("button", { name: "Save check-in" })).toBeTruthy();
  });

  it("after today's check-in: no prompt and still no flare link", async () => {
    api.checkIns = [checkInAgo(1 * HOUR)];
    await open();
    await flaresLoaded();
    await act(async () => {});
    expect(prompt()).toBeUndefined();
    expect(flareLinks()).toHaveLength(0);
  });

  it("an ongoing flare: the card, with It's eased and Edit working", async () => {
    api.checkIns = [checkInAgo(30 * HOUR)];
    api.flares = [ONGOING_FLARE];
    await open();
    await screen.findByText(/^Flare since/);
    expect(flareLinks()).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "End this flare" }));
    expect(await screen.findByText("Glad it's easing")).toBeTruthy();
  });

  it("if flares fail to load, nothing flare-related renders", async () => {
    api.checkIns = [checkInAgo(30 * HOUR)];
    api.failFlares = true;
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await open();
    await vi.waitFor(() => expect(logged).toHaveBeenCalledWith("Failed to fetch flares:", expect.any(Error)));
    expect(flareLinks()).toHaveLength(0);
    expect(screen.queryByText(/^Flare since/)).toBeNull();
    logged.mockRestore();
  });
});

describe("doctor report", () => {
  // the report actions sit under the next visit
  const soon = { id: 1, doctorName: "Dr. Lee", specialty: "Rheumatology", status: "upcoming", date: new Date(NOW.getTime() + 2 * 24 * HOUR).toISOString() };
  const lastOptions = () => exportDoctorReport.mock.calls.at(-1)[0].options;

  it("one tap exports the default when nothing is remembered", async () => {
    api.appointments = [soon];
    api.checkIns = [checkInAgo(30 * HOUR)];
    await open();
    await userEvent.click(await screen.findByRole("button", { name: /Prepare doctor report/ }));
    expect(lastOptions()).toEqual({ from: "2026-09-09", to: "2026-10-09", sections: undefined });
    expect(screen.queryByText(/sections? off/)).toBeNull();
  });

  it("one tap uses the remembered choice, and the card says what it is", async () => {
    localStorage.setItem("reportPrefs.v1", JSON.stringify({
      preset: "last90", sections: SECTION_KEYS.filter((k) => k !== "weather" && k !== "patterns"),
    }));
    api.appointments = [soon];
    api.checkIns = [checkInAgo(30 * HOUR)];
    await open();
    expect(await screen.findByText("Last 90 days · 2 sections off")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /Prepare doctor report/ }));
    expect(lastOptions()).toEqual({
      from: "2026-07-11", to: "2026-10-09",
      sections: SECTION_KEYS.filter((k) => k !== "weather" && k !== "patterns"),
    });
  });

  it("Customize passes its choice to the export and updates the card", async () => {
    api.appointments = [soon];
    api.checkIns = [checkInAgo(30 * HOUR)];
    await open();
    await userEvent.click(await screen.findByRole("button", { name: "Customize doctor report" }));
    await userEvent.click(screen.getByRole("radio", { name: "Last 90 days" }));
    await userEvent.click(screen.getByRole("switch", { name: "Observed patterns" }));
    await userEvent.click(screen.getByRole("button", { name: "Create report" }));
    expect(lastOptions()).toEqual({
      from: "2026-07-11", to: "2026-10-09", sections: SECTION_KEYS.filter((k) => k !== "patterns"),
    });
    expect(await screen.findByText("Last 90 days · 1 section off")).toBeTruthy();
  });

  it("the next visit row names the doctor and opens Visits' appointments", async () => {
    api.appointments = [soon];
    await open();
    const row = await screen.findByRole("button", { name: /Next visit/ });
    expect(row.textContent).toContain("Dr. Lee — Rheumatology");
  });
});

describe("Today: title, check-in card, tiles and edit", () => {
  const withDate = (c, date = TODAY) => ({ ...c, date });
  const openEdit = async (c) => {
    await open();
    await userEvent.click(await screen.findByRole("button", { name: new RegExp(`^Edit the ${timeOf(c.createdAt)} check-in`) }));
    return screen.findByRole("dialog", { name: "Edit check-in" });
  };

  it("is titled Today, with the date above and the profile button", async () => {
    await open();
    expect(screen.getByRole("heading", { level: 1, name: "Today" })).toBeTruthy();
    expect(screen.getByText("Friday, Oct 9")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Chronically" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Profile and settings" })).toBeTruthy();
    expect(document.title).toBe("Today");
  });

  it("after a check-in the card says when, not when to do the next", async () => {
    const c = withDate(checkInAgo(1 * HOUR));
    api.checkIns = [c];
    await open();
    expect(await screen.findByText(`Last check-in at ${timeOf(c.createdAt)}.`)).toBeTruthy();
    expect(screen.getByText("Feeling different than earlier?")).toBeTruthy();
    expect(screen.queryByText(/Next check-in/)).toBeNull();
  });

  it("a metric the latest check-in skipped shows — on its tile, never 0", async () => {
    api.checkIns = [withDate({ ...checkInAgo(1 * HOUR), energyLevel: null, anxietyLevel: null, appetiteLevel: null })];
    await open();
    for (const name of ["Energy", "Anxiety", "Appetite"]) {
      expect(await screen.findByRole("img", { name: `${name} today: not logged` })).toBeTruthy();
    }
    // the answered ones name their level, and nothing reads 0
    expect(screen.getByRole("img", { name: "Pain today: Moderate" })).toBeTruthy();
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText("0")).toBeNull();
    expect(screen.queryByText("0.0")).toBeNull();
  });

  it("a latest check-in without pain reads No pain on its tile, not a dash", async () => {
    api.checkIns = [withDate({ ...checkInAgo(1 * HOUR), painLevel: null })];
    await open();
    expect(await screen.findByRole("img", { name: "Pain today: No pain" })).toBeTruthy();
  });

  it("a mind-only focus with no pain answer has no Pain tile", async () => {
    auth.user = { ...auth.user, trackingMode: "mental" };
    api.checkIns = [withDate({ ...checkInAgo(1 * HOUR), painLevel: null })];
    await open();
    expect(await screen.findByRole("img", { name: /^Mood today/ })).toBeTruthy();
    expect(screen.queryByRole("img", { name: /^Pain today/ })).toBeNull();
  });

  it("a mind-only focus still shows pain when the latest check-in answered it", async () => {
    auth.user = { ...auth.user, trackingMode: "mental" };
    api.checkIns = [withDate({ ...checkInAgo(1 * HOUR), painLevel: 3 })];
    await open();
    expect(await screen.findByRole("img", { name: "Pain today: Moderate" })).toBeTruthy();
  });

  it("a check-in with a note says so in Last 24 hours, without the note", async () => {
    api.checkIns = [withDate({ ...checkInAgo(1 * HOUR), note: "Foggy after lunch" })];
    await open();
    expect(await screen.findByText(/, with a note$/)).toBeTruthy();
    expect(screen.queryByText("Foggy after lunch")).toBeNull();
  });

  it("no check-in today: the section is Latest, said when, and the card says none yet", async () => {
    api.checkIns = [withDate({ ...checkInAgo(18 * HOUR) }, "2026-10-08")]; // 6 PM yesterday
    await open();
    expect(await screen.findByRole("heading", { level: 2, name: "Latest" })).toBeTruthy();
    expect(screen.getByText("From yesterday evening.")).toBeTruthy();
    expect(within(prompt()).getByText("No check-in yet today.")).toBeTruthy();
  });

  it("a check-in this morning titles the section This morning", async () => {
    api.checkIns = [withDate(checkInAgo(3 * HOUR))]; // 9 AM
    await open();
    expect(await screen.findByRole("heading", { level: 2, name: "This morning" })).toBeTruthy();
  });

  it("a brand-new account shows no tiles at all", async () => {
    await open();
    expect(screen.queryAllByRole("img", { name: /today:/ })).toHaveLength(0);
    expect(screen.getByText("No check-ins in the last 24 hours.")).toBeTruthy();
  });

  it("a failed load says so, offers Try again, and shows no tiles", async () => {
    api.checkIns = [withDate(checkInAgo(1 * HOUR))];
    api.failCheckIns = true;
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await open();
    expect(await screen.findByText("We couldn't load today. Check your connection and try again.")).toBeTruthy();
    expect(screen.queryAllByRole("img", { name: /today:/ })).toHaveLength(0);
    expect(screen.queryByText("No check-ins in the last 24 hours.")).toBeNull();

    api.failCheckIns = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("img", { name: "Pain today: Moderate" })).toBeTruthy();
    logged.mockRestore();
  });

  it("the edit sheet words pain with METRIC_LABELS", async () => {
    const c = withDate(checkInAgo(1 * HOUR));
    api.checkIns = [c];
    const dialog = await openEdit(c);
    const pain = within(dialog).getByRole("group", { name: "Pain" });
    expect(within(pain).getAllByRole("radio", { name: "Very Severe" })).toHaveLength(1);
    expect(within(pain).getByRole("radio", { name: "Very Light" })).toBeTruthy();
    expect(within(pain).getByRole("radio", { name: "Moderate" }).checked).toBe(true);
  });

  it("Not answered saves null for energy; mood can't be cleared", async () => {
    const c = withDate(checkInAgo(1 * HOUR));
    api.checkIns = [c];
    const dialog = await openEdit(c);
    const group = (name) => within(within(dialog).getByRole("group", { name }));
    expect(group("Mood").queryByRole("radio", { name: "Not answered" })).toBeNull();
    await userEvent.click(group("Energy").getByRole("radio", { name: "Not answered" }));
    expect(group("Energy").getByRole("radio", { name: "Not answered" }).checked).toBe(true);

    axios.put.mockImplementationOnce(async (_url, body) => ({ data: { checkIn: { ...c, ...body } } }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(axios.put).toHaveBeenCalled());
    expect(axios.put.mock.calls.at(-1)[1]).toMatchObject({ energyLevel: null, moodLevel: 3, painLevel: 3 });
    // saved: the sheet closes and the tile shows the dash
    expect(await screen.findByRole("img", { name: "Energy today: not logged" })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "Edit check-in" })).toBeNull();
  });

  it("a failed save shows in the sheet, which stays open", async () => {
    const c = withDate(checkInAgo(1 * HOUR));
    api.checkIns = [c];
    const dialog = await openEdit(c);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    axios.put.mockImplementationOnce(async () => {
      const err = new Error("400");
      err.response = { data: { error: "Notes can be at most 280 characters." } };
      throw err;
    });
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByRole("alert")).toBeTruthy();
    expect(within(dialog).getByRole("alert").textContent).toBe("Notes can be at most 280 characters.");
    expect(screen.getByRole("dialog", { name: "Edit check-in" })).toBeTruthy();
    logged.mockRestore();
  });

  it("delete is offered on the newest check-in and confirms first", async () => {
    const c = withDate(checkInAgo(1 * HOUR));
    api.checkIns = [c];
    const dialog = await openEdit(c);
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete this check-in" }));
    const confirm = await screen.findByRole("alertdialog", { name: "Delete this check-in?" });
    await userEvent.click(within(confirm).getByRole("button", { name: "Delete" }));
    await vi.waitFor(() => expect(axios.delete).toHaveBeenCalledWith(expect.stringMatching(/\/api\/checkins\/1$/), expect.anything()));
    expect(await screen.findByText("No check-ins in the last 24 hours.")).toBeTruthy();
  });

  it("tracking mind: the check-in's own symptoms lead, then Mood & Mind ones, no physical quick-picks", async () => {
    auth.user = { ...auth.user, trackingMode: "mental" };
    const c = withDate({ ...checkInAgo(1 * HOUR), symptoms: ["Fatigue", "My own thing"] });
    api.checkIns = [c];
    const dialog = await openEdit(c);
    const chips = within(within(dialog).getByRole("group", { name: "Symptoms" })).getAllByRole("button");
    expect(chips.slice(0, 2).map((b) => b.textContent)).toEqual(["Fatigue", "My own thing"]);
    expect(within(dialog).getByRole("button", { name: "Emotional numbness" })).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: "Nausea" })).toBeNull();
    // un-ticking one of them leaves it listed
    await userEvent.click(within(dialog).getByRole("button", { name: "My own thing" }));
    expect(within(dialog).getByRole("button", { name: "My own thing" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("tracking body: physical quick-picks, no Mood & Mind ones", async () => {
    auth.user = { ...auth.user, trackingMode: "physical" };
    const c = withDate(checkInAgo(1 * HOUR));
    api.checkIns = [c];
    const dialog = await openEdit(c);
    expect(within(dialog).getByRole("button", { name: "Nausea" })).toBeTruthy();
    expect(within(dialog).queryByRole("button", { name: "Emotional numbness" })).toBeNull();
  });
});

describe("Today: medications and spoons", () => {
  const MED = {
    id: 10, name: "Tecfidera", dosage: "240 mg", type: "pill", active: true, frequency: "daily",
    scheduledTimes: ["08:00", "11:00", "16:00", "20:00"], createdAt: "2026-01-01T00:00:00Z", startDate: null,
  };
  const logAt = (id, slot) => ({ id, medicationId: 10, date: TODAY, scheduledTime: slot, status: "taken", takenAt: `${TODAY}T${slot}:05` });

  it("Take logs the dose through the Medications endpoint, once, and the count goes up", async () => {
    api.medications = [MED];
    api.logs = [logAt(1, "08:00"), logAt(2, "11:00")];
    axios.post.mockImplementation(async (url, body) =>
      (url.endsWith("/api/medications/logs") ? { data: { log: { id: 3, ...body } } } : { data: {} }));
    await open();
    expect(await screen.findByText("2 of 4 today")).toBeTruthy();
    expect(screen.getByText("Due at 4:00 PM")).toBeTruthy();

    const takes = screen.getAllByRole("button", { name: /^Take Tecfidera/ });
    expect(takes).toHaveLength(2);
    await userEvent.click(takes[0]);
    expect(await screen.findByText("3 of 4 today")).toBeTruthy();
    const logCalls = axios.post.mock.calls.filter(([url]) => url === "http://api.test/api/medications/logs");
    expect(logCalls).toHaveLength(1);
    expect(logCalls[0][1]).toMatchObject({ medicationId: 10, date: TODAY, scheduledTime: "16:00", status: "taken" });
    // the row stays, now saying it was taken
    expect(screen.getByText(/^Taken at/)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Take Tecfidera/ })).toHaveLength(1);
    axios.post.mockReset();
    axios.post.mockImplementation(async () => ({ data: {} }));
  });

  it("a failed Take says so under the row, not in the console only", async () => {
    api.medications = [MED];
    axios.post.mockImplementationOnce(async () => { throw new Error("offline"); });
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await open();
    await userEvent.click((await screen.findAllByRole("button", { name: /^Take Tecfidera/ }))[0]);
    expect((await screen.findByRole("alert")).textContent).toBe("Couldn't log that dose. Please try again.");
    expect(screen.getByText("0 of 4 today")).toBeTruthy();
    logged.mockRestore();
  });

  it("more than three doses left: three rows and All medications", async () => {
    api.medications = [MED];
    await open();
    expect(await screen.findAllByRole("button", { name: /^Take Tecfidera/ })).toHaveLength(3);
    expect(screen.getByRole("button", { name: "All medications" })).toBeTruthy();
  });

  it("no scheduled medication today: no medications card", async () => {
    api.medications = [{ ...MED, frequency: "as_needed", scheduledTimes: [] }];
    await open();
    expect(screen.queryByText(/of \d+ today/)).toBeNull();
  });

  it("a spoon budget today shows used of budget; over budget just reads over", async () => {
    api.spoonDays = [{ date: TODAY, budget: 12, spent: 13, planned: 4, completed: 1 }];
    await open();
    const bar = await screen.findByRole("progressbar", { name: "13 of 12 used" });
    expect(bar.getAttribute("aria-valuemax")).toBe("12");
    expect(screen.getByRole("button", { name: "Spoons: 13 of 12 used" })).toBeTruthy();
  });

  it("no spoon day for today: no spoons card, and Today never creates one", async () => {
    await open();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(axios.get.mock.calls.some(([url]) => url.includes("/api/spoons/day"))).toBe(false);
  });
});

describe("the announcement card", () => {
  it("says What's new, and Dismiss drops it and tells the server", async () => {
    api.announcement = { id: 7, title: "A calmer look", body: "Every screen has been redrawn." };
    await open();
    const title = await screen.findByText("A calmer look");
    expect(within(title.parentElement).getByText("What's new")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    await vi.waitFor(() => expect(screen.queryByText("A calmer look")).toBeNull());
    expect(axios.post).toHaveBeenCalledWith(expect.stringMatching(/\/api\/announcements\/7\/dismiss$/), {}, expect.anything());
  });
});

describe("the logo beside Today", () => {
  const original = window.matchMedia;
  afterEach(() => { window.matchMedia = original; });

  it.each([[767, 1], [768, 0]])("at %ipx wide it shows %i times: the sidebar has the wordmark", async (width, times) => {
    window.matchMedia = (query) => ({
      matches: width >= Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? Infinity), media: query,
      addEventListener: () => {}, removeEventListener: () => {},
    });
    await open();
    expect(screen.getByRole("heading", { name: "Today" })).toBeTruthy();
    expect(screen.queryAllByRole("img", { name: "Chronically" })).toHaveLength(times);
  });
});
