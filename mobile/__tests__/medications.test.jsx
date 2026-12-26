import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import MedicationsScreen from "../app/(tabs)/medications";
import { colors } from "../theme/tokens";
import { describeSchedule } from "../theme/medications";

const T = { timeout: 10000 };
const NOW = new Date("2026-10-09T14:30:00"); // local time, in the pinned zone
const TODAY = "2026-10-09";

const med = (id, name, times, extra = {}) => ({
  id, name, dosage: "10 mg", type: "pill", active: true, frequency: "daily",
  scheduledTimes: times, startDate: "2026-01-01", unitsPerDose: 1, ...extra,
});
const TECFIDERA = med(11, "Tecfidera", ["21:00"], {
  dosage: "240 mg", supplyCount: 30, supply: { remaining: 4, daysLeft: 4, low: true, recount: false },
});
const VITAMIN_D = med(12, "Vitamin D", ["21:00"], { dosage: "2000 IU", type: "supplement" });

// ── a fake API: what the screen loads, and what it writes ───────────────────
const mockApi = { medications: [], logs: [], failLoad: false, failSave: false, posts: [], puts: [], deletes: [], created: {} };

jest.mock("../lib/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(async (url) => {
      if (mockApi.failLoad) throw new Error("offline");
      if (url.startsWith("/api/medications/logs")) return { data: { logs: mockApi.logs } };
      if (url.startsWith("/api/medications")) return { data: { medications: mockApi.medications } };
      return { data: {} };
    }),
    post: jest.fn(async (url, body) => {
      mockApi.posts.push([url, body]);
      if (url === "/api/medications" && mockApi.failSave) throw new Error("server");
      if (url === "/api/medications/logs") {
        const log = { id: 900 + mockApi.posts.length, takenAt: body.takenAt ?? null, skipReason: null, ...body };
        mockApi.created[log.id] = log;
        return { data: { log } };
      }
      return { data: { medication: { id: 99, ...body, active: true } } };
    }),
    put: jest.fn(async (url, body) => {
      mockApi.puts.push([url, body]);
      const id = Number(url.split("/").pop());
      if (url.startsWith("/api/medications/logs/")) return { data: { log: { ...mockApi.created[id], ...body } } };
      return { data: { medication: { id, ...body } } };
    }),
    delete: jest.fn(async (url) => { mockApi.deletes.push(url); return { data: {} }; }),
  },
}));
jest.mock("../lib/analytics", () => ({ track: jest.fn() }));
jest.mock("../components/MedHistorySheet", () => () => null);

beforeEach(() => {
  // fake only the clock; everything that schedules work stays real
  jest.useFakeTimers({
    doNotFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "setImmediate",
      "clearImmediate", "nextTick", "queueMicrotask", "requestAnimationFrame",
      "cancelAnimationFrame", "hrtime", "performance"],
  });
  jest.setSystemTime(NOW);
  jest.clearAllMocks();
  Object.assign(mockApi, {
    medications: [TECFIDERA, VITAMIN_D], logs: [], failLoad: false, failSave: false, posts: [], puts: [], deletes: [], created: {},
  });
  useLocalSearchParams.mockReturnValue({});
});
afterEach(() => jest.useRealTimers());

async function open(params = {}) {
  useLocalSearchParams.mockReturnValue(params);
  render(<MedicationsScreen />);
  await screen.findByRole("header", { name: "Your medications" }, T);
}
const colorOf = (el) => [].concat(el.props.style).flat(Infinity).reduce((acc, s) => ({ ...acc, ...(s || {}) }), {}).color;
const logPosts = () => mockApi.posts.filter(([u]) => u === "/api/medications/logs");

describe("a refill notification tap", () => {
  it("opens nothing on a normal visit", async () => {
    await open({});
    expect(screen.queryByRole("header", { name: "Tecfidera" })).toBeNull();
  });

  it("opens that medication's detail, where its supply line and Refill live", async () => {
    await open({ medId: "11" });
    expect(await screen.findByRole("header", { name: "Tecfidera" }, T)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Refill" })).toBeTruthy();
  });

  it("clears the param, so coming back to the tab does not reopen it", async () => {
    await open({ medId: "11" });
    await waitFor(() => expect(router.setParams).toHaveBeenCalledWith({ medId: undefined }));
  });

  it("opens nothing for a medication that no longer exists, and still clears", async () => {
    await open({ medId: "9999" });
    await waitFor(() => expect(router.setParams).toHaveBeenCalledWith({ medId: undefined }));
    expect(screen.queryByRole("button", { name: "Refill" })).toBeNull();
  });

  it("accepts the array form expo-router can hand over", async () => {
    await open({ medId: ["11"] });
    expect(await screen.findByRole("header", { name: "Tecfidera" }, T)).toBeTruthy();
  });
});

describe("due now", () => {
  beforeEach(() => {
    mockApi.medications = [
      med(1, "Alpha", ["08:00"]), // six and a half hours ago: not logged
      med(2, "Beta", ["14:00"]), // due now
      med(3, "Gamma", ["14:15"]), // due next
    ];
  });

  it("shows the first unanswered due dose; Taken logs it once through Today's endpoint and moves on", async () => {
    await open();
    expect(screen.getByText("Due now")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Beta 10 mg" })).toBeTruthy();
    expect(screen.getByText("1 pill, scheduled for 2:00 PM")).toBeTruthy();
    expect(screen.getByText("Taken or skipped are both honest answers.")).toBeTruthy();

    fireEvent.press(screen.getByRole("button", { name: "Taken: Beta 10 mg" }));
    expect(await screen.findByRole("header", { name: "Gamma 10 mg" }, T)).toBeTruthy();
    expect(logPosts()).toHaveLength(1);
    expect(logPosts()[0][1]).toMatchObject({ medicationId: 2, date: TODAY, scheduledTime: "14:00", status: "taken" });

    fireEvent.press(screen.getByRole("button", { name: "Taken: Gamma 10 mg" }));
    await waitFor(() => expect(logPosts()).toHaveLength(2));
    await waitFor(() => expect(screen.queryByText("Due now")).toBeNull(), T);
  });

  it("Skip records the skip at once, in one request, with no reason", async () => {
    await open();
    fireEvent.press(screen.getByRole("button", { name: "Skip Beta 10 mg" }));
    await waitFor(() => expect(logPosts()).toHaveLength(1));
    expect(logPosts()[0][1]).toMatchObject({ medicationId: 2, scheduledTime: "14:00", status: "skipped" });
    expect(logPosts()[0][1].skipReason).toBeUndefined();
    // no sheet asks why; the row just reads Skipped
    expect(screen.queryByRole("header", { name: "Skipped dose" })).toBeNull();
    expect(await screen.findByRole("button", { name: "Beta 10 mg, 2:00 PM, skipped. Add a reason" }, T)).toBeTruthy();
  });

  it("a reason can be added to a skipped dose afterwards, then changed, then cleared", async () => {
    await open();
    fireEvent.press(screen.getByRole("button", { name: "Skip Beta 10 mg" }));
    fireEvent.press(await screen.findByRole("button", { name: "Beta 10 mg, 2:00 PM, skipped. Add a reason" }, T));
    expect(await screen.findByRole("header", { name: "Skipped dose" }, T)).toBeTruthy();
    expect(screen.getByLabelText("Reason (optional)")).toBeTruthy();

    // add
    fireEvent.press(screen.getByRole("radio", { name: "Forgot" }));
    fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockApi.puts).toHaveLength(1));
    expect(mockApi.puts[0]).toEqual([expect.stringMatching(/^\/api\/medications\/logs\/\d+$/), { skipReason: "Forgot" }]);
    const row = await screen.findByRole("button", { name: "Beta 10 mg, 2:00 PM, skipped, forgot. Change" }, T);
    expect(screen.getByText("Forgot")).toBeTruthy(); // the reason in the sublabel

    // change: the sheet opens on the saved reason
    fireEvent.press(row);
    expect(await screen.findByRole("radio", { name: "Forgot", checked: true }, T)).toBeTruthy();
    fireEvent.press(screen.getByRole("radio", { name: "Side effects" }));
    fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockApi.puts).toHaveLength(2));
    expect(mockApi.puts[1][1]).toEqual({ skipReason: "Side effects" });

    // clear: choosing the selected reason again removes it
    fireEvent.press(await screen.findByRole("button", { name: "Beta 10 mg, 2:00 PM, skipped, side effects. Change" }, T));
    fireEvent.press(await screen.findByRole("radio", { name: "Side effects", checked: true }, T));
    fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockApi.puts).toHaveLength(3));
    expect(mockApi.puts[2][1]).toEqual({ skipReason: null });
    expect(await screen.findByRole("button", { name: "Beta 10 mg, 2:00 PM, skipped. Add a reason" }, T)).toBeTruthy();
  });

  it("Undo skip, from the skipped dose's sheet, removes the log after confirming", async () => {
    await open();
    fireEvent.press(screen.getByRole("button", { name: "Skip Beta 10 mg" }));
    fireEvent.press(await screen.findByRole("button", { name: "Beta 10 mg, 2:00 PM, skipped. Add a reason" }, T));
    fireEvent.press(await screen.findByRole("button", { name: "Undo skip" }, T));
    expect(await screen.findByRole("header", { name: "Undo this dose?" }, T)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(mockApi.deletes).toEqual([expect.stringMatching(/^\/api\/medications\/logs\/\d+$/)]));
    // the dose is unanswered again: the due card offers it
    expect(await screen.findByRole("button", { name: "Skip Beta 10 mg" }, T)).toBeTruthy();
  });

  it("a dose long past and unanswered reads Not logged, in ink2 — no warning colour", async () => {
    await open();
    expect(screen.getByRole("button", { name: "Alpha 10 mg, 8:00 AM, not logged" })).toBeTruthy();
    const text = screen.getByText("Not logged");
    expect(colorOf(text)).toBe(colors.light.ink2);
    expect(colorOf(text)).not.toBe(colors.light.caution);
  });

  it("a taken dose's row names when it was taken", async () => {
    mockApi.logs = [{ id: 5, medicationId: 1, date: TODAY, scheduledTime: "08:00", status: "taken", takenAt: new Date("2026-10-09T08:04:00").toISOString() }];
    await open();
    expect(screen.getByRole("button", { name: "Alpha 10 mg, 8:00 AM, taken at 8:04 AM" })).toBeTruthy();
  });
});

describe("your medications", () => {
  it("low supply reads in caution; a normal one in ink2", async () => {
    await open();
    expect(colorOf(screen.getByText(/Running low/))).toBe(colors.light.caution);
    expect(colorOf(screen.getByText(describeSchedule(VITAMIN_D)))).toBe(colors.light.ink2);
  });

  it("a row opens the medication's detail: Edit, History, Pause, and Refill only when supply is tracked", async () => {
    await open();
    fireEvent.press(screen.getByRole("button", { name: `Vitamin D 2000 IU, ${describeSchedule(VITAMIN_D)}` }));
    expect(await screen.findByRole("header", { name: "Vitamin D" }, T)).toBeTruthy();
    for (const name of ["Edit", "History", "Pause"]) expect(screen.getByRole("button", { name })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Refill" })).toBeNull();
    expect(screen.getByLabelText(/^Last 7 days: taken \d+, skipped \d+, not logged \d+$/)).toBeTruthy();
  });
});

describe("the add sheet", () => {
  it("As needed hides Schedule and Times and says what it means", async () => {
    await open();
    fireEvent.press(screen.getByRole("button", { name: "Add a medication" }));
    expect(await screen.findByRole("header", { name: "Add medication" }, T)).toBeTruthy();
    expect(screen.getByText("Times")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "As needed" }));
    expect(await screen.findByText(/^No schedule and no reminders\./, {}, T)).toBeTruthy();
    expect(screen.queryByText("Times")).toBeNull();
    expect(screen.queryByText("Schedule")).toBeNull();
  });

  it("Remind me before I run out saves refillReminderDays, and null when it is off", async () => {
    await open();
    fireEvent.press(screen.getByRole("button", { name: "Add a medication" }));
    fireEvent.changeText(await screen.findByLabelText("Name", {}, T), "Baclofen");
    fireEvent(screen.getByLabelText("Track supply"), "valueChange", true);
    fireEvent.changeText(await screen.findByLabelText("How many on hand", {}, T), "60");
    expect(screen.getByLabelText("Remind me before I run out").props.value).toBe(true);
    // the number is held to 1–60, as on the web
    fireEvent.changeText(screen.getByLabelText("Days left before reminding"), "90");
    expect(screen.getByLabelText("Days left before reminding").props.value).toBe("60");
    fireEvent.changeText(screen.getByLabelText("Days left before reminding"), "10");
    fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockApi.posts.filter(([u]) => u === "/api/medications")).toHaveLength(1));
    expect(mockApi.posts.find(([u]) => u === "/api/medications")[1]).toMatchObject({ refillReminderDays: 10 });
  });

  it("with the reminder switched off, refillReminderDays is null", async () => {
    await open();
    fireEvent.press(screen.getByRole("button", { name: "Add a medication" }));
    fireEvent.changeText(await screen.findByLabelText("Name", {}, T), "Baclofen");
    fireEvent(screen.getByLabelText("Track supply"), "valueChange", true);
    fireEvent.changeText(await screen.findByLabelText("How many on hand", {}, T), "60");
    fireEvent(screen.getByLabelText("Remind me before I run out"), "valueChange", false);
    expect(screen.queryByLabelText("Days left before reminding")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mockApi.posts.filter(([u]) => u === "/api/medications")).toHaveLength(1));
    expect(mockApi.posts.find(([u]) => u === "/api/medications")[1]).toMatchObject({ refillReminderDays: null });
  });

  it("a failed save shows in the sheet and keeps it open", async () => {
    mockApi.failSave = true;
    await open();
    fireEvent.press(screen.getByRole("button", { name: "Add a medication" }));
    fireEvent.changeText(await screen.findByLabelText("Name", {}, T), "Baclofen");
    fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert", { name: "Couldn't save. Please try again." }, T)).toBeTruthy();
    expect(screen.getByRole("header", { name: "Add medication" })).toBeTruthy();
  });
});

describe("a failed load", () => {
  it("shows Try again and no lists", async () => {
    mockApi.failLoad = true;
    render(<MedicationsScreen />);
    expect(await screen.findByRole("button", { name: "Try again" }, T)).toBeTruthy();
    expect(screen.getByText("We couldn't load your medications. Check your connection and try again.")).toBeTruthy();
    expect(screen.queryByRole("header", { name: "Today" })).toBeNull();
    expect(screen.queryByRole("header", { name: "Your medications" })).toBeNull();
  });
});
