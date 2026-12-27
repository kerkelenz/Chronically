import { render, screen, fireEvent, waitFor, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import TrendsScreen from "../app/(tabs)/trends";
import { formatComparison } from "../theme/trendHelpers";

// ── a fake API that answers per window ──────────────────────────────────────
const mockApi = { calls: [], insights: null, topSymptoms: [], flarePostFails: false, posts: [] };
const NO_INSIGHTS = { cards: [], meta: { message: "Nothing yet", sleepHint: false } };

const mockSummary = (startDate, endDate) => {
  const row = (cur, prev, cd, pd) => ({ current: { mean: cur, days: cd }, previous: { mean: prev, days: pd }, comparable: cd >= 5 && pd >= 5 });
  return {
    window: { startDate, endDate },
    days: [
      { date: "2026-10-01", energy: 3, mood: 3, pain: null, anxiety: null, appetite: null, sleep: null },
      { date: "2026-10-09", energy: 4, mood: 4, pain: null, anxiety: null, appetite: null, sleep: null },
    ],
    comparison: {
      energy: row(3.7, 2.8, 6, 5), mood: row(3.5, 3, 6, 5), pain: row(null, null, 0, 0),
      anxiety: row(3.4, 3.1, 6, 4), appetite: row(null, null, 0, 0), sleep: row(3.2, 3.3, 4, 5),
    },
    minDays: 5,
    everLogged: true,
    topSymptoms: mockApi.topSymptoms,
  };
};

jest.mock("../lib/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(async (url) => {
      mockApi.calls.push(url);
      const q = new URLSearchParams(url.split("?")[1] || "");
      if (url.includes("/api/trends/summary")) return { data: mockSummary(q.get("startDate"), q.get("endDate")) };
      if (url.includes("/api/flares?")) return { data: { flares: [{ id: 1, startDate: "2026-10-02", endDate: null, note: null }] } };
      if (url === "/api/flares") return { data: { flares: [] } };
      if (url.includes("/api/medications/changes")) {
        return { data: { changes: [{ id: 2, medicationId: 10, medicationName: "Tecfidera", kind: "changed", changedAt: "2026-10-05T06:30:00Z", changes: [{ field: "dosage", from: "120 mg", to: "240 mg" }] }] } };
      }
      if (url.includes("/api/medications/logs")) return { data: { logs: [] } };
      if (url === "/api/medications") return { data: { medications: [] } };
      if (url === "/api/appointments") {
        return { data: { appointments: [
          { id: 1, doctorName: "Dr. Lee", specialty: "Rheumatology", status: "completed", date: "2026-10-04T17:00:00Z" },
          { id: 2, doctorName: "Dr. Reyes", status: "cancelled", date: "2026-10-06T17:00:00Z" },
        ] } };
      }
      if (url === "/api/insights") return { data: mockApi.insights || NO_INSIGHTS };
      return { data: {} };
    }),
    post: jest.fn(async (url, body) => {
      mockApi.posts.push([url, body]);
      if (url === "/api/flares" && mockApi.flarePostFails) {
        const err = new Error("conflict");
        err.response = { status: 409, data: { error: "You already have an ongoing flare. End it before starting a new one." } };
        throw err;
      }
      return { data: {} };
    }),
  },
}));
jest.mock("../lib/analytics", () => ({ track: jest.fn() }));
jest.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: { id: 1, username: "Megan" } }) }));
const mockExport = jest.fn(async () => ({ shareUri: "file:///report.pdf" }));
jest.mock("../lib/exportReport", () => ({ prepareDoctorReport: (...a) => mockExport(...a) }));
jest.mock("expo-sharing", () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => {}) }));

const T = { timeout: 10000 };
const NOW = new Date("2026-10-09T12:00:00"); // local, in the pinned zone (America/Los_Angeles)
const ranged = (path) => mockApi.calls.filter((u) => u.includes(path) && u.includes("startDate="));
const selected = (name) => screen.getByRole("button", { name }).props.accessibilityState.selected;

beforeEach(() => {
  // fake only the clock; everything that schedules work stays real
  jest.useFakeTimers({
    doNotFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "setImmediate",
      "clearImmediate", "nextTick", "queueMicrotask", "requestAnimationFrame",
      "cancelAnimationFrame", "hrtime", "performance"],
  });
  jest.setSystemTime(NOW);
  mockApi.calls = [];
  mockApi.insights = null;
  mockApi.topSymptoms = [];
  mockApi.flarePostFails = false;
  mockApi.posts = [];
});
afterEach(() => jest.useRealTimers());

async function open() {
  render(<TrendsScreen />);
  await screen.findByText("Compared with the 30 days before", {}, T);
}

describe("Trends range picker", () => {
  test("7 days / 30 days / 90 days / 1 year, with 30 selected and one ranged fetch each", async () => {
    await open();
    expect(["7 days", "30 days", "90 days", "1 year"].map(selected)).toEqual([false, true, false, false]);
    for (const path of ["/api/trends/summary", "/api/flares?", "/api/medications/changes", "/api/medications/logs"]) {
      expect(ranged(path)).toEqual([expect.stringContaining("startDate=2026-09-10&endDate=2026-10-09")]);
    }
  });

  test("7 days asks for Oct 3 – Oct 9 and becomes the selected pill", async () => {
    await open();
    mockApi.calls = [];
    fireEvent.press(screen.getByRole("button", { name: "7 days" }));
    await screen.findByText("Compared with the 7 days before", {}, T);
    expect(selected("7 days")).toBe(true);
    expect(selected("30 days")).toBe(false);
    for (const path of ["/api/trends/summary", "/api/flares?", "/api/medications/changes", "/api/medications/logs"]) {
      expect(ranged(path)).toEqual([expect.stringContaining("startDate=2026-10-03&endDate=2026-10-09")]);
    }
  });

  test("1 year words the comparison as a year", async () => {
    await open();
    fireEvent.press(screen.getByRole("button", { name: "1 year" }));
    expect(await screen.findByText("Compared with the year before", {}, T)).toBeTruthy();
    expect(screen.getByLabelText("Energy averaged 3.7 this year vs 2.8 the year before (6 vs 5 days logged)")).toBeTruthy();
  });
});

describe("annotations", () => {
  test("a same-day dose change and appointment share one 44pt marker, labelled with both", async () => {
    await open();
    const marker = screen.getByRole("button", {
      name: "Dosage 120 mg → 240 mg · Tecfidera · Oct 4; Appointment · Dr. Lee (Rheumatology) · Oct 4",
    });
    expect(within(marker).getByText("2")).toBeTruthy();
    expect(marker.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ width: 44 })]));
    expect(screen.queryByText(/Dr\. Reyes/)).toBeNull();
  });

  test("the chart's summary sentence is its accessible label", async () => {
    await open();
    expect(screen.getByLabelText(
      "Last 30 days. 1 flare: Since Oct 2 · ongoing. 1 medication change. 1 appointment. Energy from 3.0 to 4.0. Mood from 3.0 to 4.0.",
    )).toBeTruthy();
  });

  test("tapping the marker lists both; toggling Appointments off leaves a single diamond", async () => {
    await open();
    fireEvent.press(screen.getByRole("button", { name: /Tecfidera/ }));
    expect(screen.getByText("Appointment · Dr. Lee (Rheumatology) · Oct 4")).toBeTruthy();
    const toggle = screen.getByRole("switch", { name: "Appointments" });
    expect(toggle.props.accessibilityState.checked).toBe(true);
    fireEvent.press(toggle);
    await waitFor(() => expect(screen.getByRole("switch", { name: "Appointments" }).props.accessibilityState.checked).toBe(false));
    expect(screen.getByRole("button", { name: "Dosage 120 mg → 240 mg · Tecfidera · Oct 4" })).toBeTruthy();
  });
});

describe("period comparison", () => {
  test("rows for comparable metrics only, then one line for the rest", async () => {
    await open();
    expect(screen.getByLabelText("Energy averaged 3.7 these 30 days vs 2.8 the 30 days before (6 vs 5 days logged)")).toBeTruthy();
    expect(screen.getByLabelText("Mood averaged 3.5 these 30 days vs 3.0 the 30 days before (6 vs 5 days logged)")).toBeTruthy();
    // the numbers themselves, beside each row
    expect(screen.getByText("3.7 vs 2.8")).toBeTruthy();
    expect(screen.getAllByText("6 vs 5 days logged")).toHaveLength(2);
    expect(screen.getByText("Not enough days to compare yet for pain, anxiety, appetite, and sleep.")).toBeTruthy();
  });
});

describe("Your flares", () => {
  test("carries the trends.flares tip anchor", async () => {
    await open();
    const anchors = screen.UNSAFE_root.findAll((n) => n.props?.id === "trends.flares" && typeof n.type === "function");
    expect(anchors.length).toBeGreaterThan(0);
    expect(within(anchors[0]).getByRole("button", { name: "Your flares" })).toBeTruthy();
  });

  test("with no flares: says where flares come from, and adding a past one is right there", async () => {
    await open();
    fireEvent.press(screen.getByRole("button", { name: "Your flares" }));
    expect(await screen.findByText("When a flare starts, you can mark it here or at the end of a check-in. I'll shade it on your charts.", {}, T)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Add a past flare" }));
    expect(await screen.findByText("Add a past flare", {}, T)).toBeTruthy();
  });
});

describe("insights", () => {
  const NOTE = "Patterns from your own check-ins, not medical advice.";

  test("a card is followed by one line saying where the patterns come from", async () => {
    mockApi.insights = { cards: [{ id: "f1-fatigue-energy", headline: "Lower energy on Fatigue days", body: "Energy averaged 2.1 on Fatigue days vs 3.4 on other days.", evidence: "Based on 8 and 22 days" }], meta: { message: null, sleepHint: false } };
    await open();
    expect(await screen.findByText("Lower energy on Fatigue days", {}, T)).toBeTruthy();
    expect(screen.getAllByText(NOTE)).toHaveLength(1);
  });

  test("with no cards there is nothing to caveat", async () => {
    await open();
    expect(await screen.findByText("Nothing yet", {}, T)).toBeTruthy();
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});

describe("doctor report", () => {
  it("is a row beside Your flares, found by its label, at least 44 tall", async () => {
    await open();
    expect(screen.getByRole("button", { name: "Your flares" })).toBeTruthy();
    const link = screen.getByRole("button", { name: "Doctor report" });
    expect(link.props.accessibilityLabel).toBe("Doctor report");
    expect(StyleSheet.flatten(link.props.style).minHeight).toBeGreaterThanOrEqual(44);
  });

  it("opens the options sheet; exporting from it counts the export once", async () => {
    const { track } = require("../lib/analytics");
    track.mockClear();
    await open();
    fireEvent.press(screen.getByRole("button", { name: "Doctor report" }));
    fireEvent.press(await screen.findByText("Create report", {}, T));
    await waitFor(() => expect(mockExport).toHaveBeenCalledTimes(1));
    expect(mockExport.mock.calls[0][0]).toMatchObject({ username: "Megan" });
    await waitFor(() => expect(track.mock.calls.filter(([n]) => n === "report_exported")).toHaveLength(1));
  });
});

describe("the range control", () => {
  test("is a segmented control named Time range, each range a button with its selected state", async () => {
    await open();
    const week = screen.getByRole("button", { name: "7 days" });
    expect(week.props.accessibilityHint).toBe("Time range");
    expect(selected("30 days")).toBe(true);
    mockApi.calls = [];
    fireEvent.press(week);
    await screen.findByText("Compared with the 7 days before", {}, T);
    expect(ranged("/api/trends/summary")).toHaveLength(1);
  });
});

describe("comparison rows", () => {
  test("each row's accessible name is formatComparison's sentence for its metric", async () => {
    await open();
    const summary = mockSummary("2026-09-10", "2026-10-09");
    for (const [key, name] of [["energy", "Energy"], ["mood", "Mood"]]) {
      expect(screen.getByLabelText(formatComparison(name, summary.comparison[key], 30))).toBeTruthy();
    }
  });
});

describe("chart card", () => {
  test("names the range and counts the days with check-ins", async () => {
    await open();
    expect(screen.getByText("Sep 10 to Oct 9")).toBeTruthy();
    expect(screen.getByText("2 days with check-ins")).toBeTruthy();
    expect(screen.getByText("Higher on the chart is a better day, for every measure.")).toBeTruthy();
  });

  test("a metric toggle hides its series; the last one left on stays on", async () => {
    await open();
    // only metrics with data in the range get a toggle
    expect(screen.queryByRole("button", { name: "Pain" })).toBeNull();
    const mood = screen.getByRole("button", { name: "Mood" });
    expect(mood.props.accessibilityState.selected).toBe(true);
    fireEvent.press(mood);
    await waitFor(() => expect(screen.getByRole("button", { name: "Mood" }).props.accessibilityState.selected).toBe(false));
    // the chart no longer describes the hidden series
    expect(screen.getByLabelText(/1 appointment\. Energy from 3\.0 to 4\.0\.$/)).toBeTruthy();
    // Energy is now the only one on: pressing it does nothing
    fireEvent.press(screen.getByRole("button", { name: "Energy" }));
    expect(screen.getByRole("button", { name: "Energy" }).props.accessibilityState.selected).toBe(true);
    // and nothing else came back on
    expect(screen.getByRole("button", { name: "Mood" }).props.accessibilityState.selected).toBe(false);
  });
});

describe("patterns", () => {
  test("the empty state shows the server's message and no mascot", async () => {
    mockApi.insights = { cards: [], meta: { message: "Keep checking in and patterns will show up here.", sleepHint: false } };
    await open();
    expect(await screen.findByText("Keep checking in and patterns will show up here.", {}, T)).toBeTruthy();
    expect(screen.getByRole("header", { name: "Patterns" })).toBeTruthy();
    expect(screen.UNSAFE_root.findAll((n) => n.type?.name === "ChronicleMark")).toHaveLength(0);
  });

  test("a card names its family above the headline", async () => {
    mockApi.insights = {
      cards: [
        { id: "f1-fatigue-energy", family: "symptom", headline: "Lower energy on Fatigue days", body: "b", evidence: "Across 8 days with Fatigue" },
        { id: "f5-monday", family: "weekday", headline: "Mondays", body: "b2", evidence: "e2" },
      ],
      meta: { message: null, sleepHint: true },
    };
    await open();
    expect(await screen.findByText("Lower energy on Fatigue days", {}, T)).toBeTruthy();
    expect(screen.getByText("Weekdays")).toBeTruthy();
    expect(screen.getByText("Across 8 days with Fatigue")).toBeTruthy();
    expect(screen.getByText("Answering the sleep question unlocks sleep insights.")).toBeTruthy();
  });
});

describe("most logged symptoms", () => {
  test("lists the server's symptoms with their day counts", async () => {
    mockApi.topSymptoms = [{ name: "Fatigue", days: 11 }, { name: "Nausea", days: 1 }];
    await open();
    expect(screen.getByRole("header", { name: "Most logged symptoms" })).toBeTruthy();
    expect(screen.getByText("on 11 days")).toBeTruthy();
    expect(screen.getByText("on 1 day")).toBeTruthy();
    expect(screen.getByText("Counted once per day, in the selected range.")).toBeTruthy();
  });

  test("is absent when the range has no symptoms", async () => {
    await open();
    expect(screen.queryByText("Most logged symptoms")).toBeNull();
    expect(screen.queryByText("Counted once per day, in the selected range.")).toBeNull();
  });
});

describe("the flares sheet", () => {
  test("the server's one-ongoing-flare message shows in the sheet, which stays open", async () => {
    mockApi.flarePostFails = true;
    await open();
    fireEvent.press(screen.getByRole("button", { name: "Your flares" }));
    fireEvent.press(await screen.findByText("Add a past flare", {}, T));
    expect(await screen.findByRole("header", { name: "Add a past flare" }, T)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert", { name: "You already have an ongoing flare. End it before starting a new one." }, T)).toBeTruthy();
    expect(screen.getByRole("header", { name: "Add a past flare" })).toBeTruthy();
    expect(mockApi.posts.map(([u]) => u)).toEqual(["/api/flares"]);
  });

  test("listing: Close, and no Save until a form is open", async () => {
    await open();
    fireEvent.press(screen.getByRole("button", { name: "Your flares" }));
    expect(await screen.findByRole("header", { name: "Your flares" }, T)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });
});
