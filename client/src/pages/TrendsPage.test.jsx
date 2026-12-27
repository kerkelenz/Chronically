import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import TrendsPage from "./TrendsPage";
import { exportDoctorReport } from "../utils/exportReport";
import { formatComparison } from "../utils/trendHelpers";

// ── a fake API that answers per window, and can hold a response back ────────
const api = vi.hoisted(() => ({
  calls: [], hold: null, release: null, insights: { cards: [], meta: { message: "Nothing yet", sleepHint: false } },
  topSymptoms: [], postError: null, posts: [],
}));

const summaryFor = (startDate, endDate) => {
  const days = startDate === "2026-10-03"
    ? [{ date: "2026-10-04", energy: 3, mood: 4, pain: null, anxiety: null, appetite: null, sleep: null },
      { date: "2026-10-08", energy: 4, mood: 3, pain: null, anxiety: null, appetite: null, sleep: null }]
    : [{ date: "2026-10-01", energy: 3, mood: 3, pain: null, anxiety: null, appetite: null, sleep: null },
      { date: "2026-10-09", energy: 4, mood: 4, pain: null, anxiety: null, appetite: null, sleep: null }];
  const row = (cur, prev, cd, pd) => ({ current: { mean: cur, days: cd }, previous: { mean: prev, days: pd }, comparable: cd >= 5 && pd >= 5 });
  return {
    window: { startDate, endDate },
    days,
    comparison: {
      energy: row(3.7, 2.8, 6, 5), mood: row(3.5, 3, 6, 5), pain: row(null, null, 0, 0),
      anxiety: row(3.4, 3.1, 6, 4), appetite: row(null, null, 0, 0), sleep: row(3.2, 3.3, 4, 5),
    },
    minDays: 5,
    everLogged: true,
    topSymptoms: api.topSymptoms,
  };
};

vi.mock("axios", () => ({
  default: {
    get: vi.fn(async (url) => {
      api.calls.push(url);
      const q = new URLSearchParams(url.split("?")[1] || "");
      const s = q.get("startDate");
      const e = q.get("endDate");
      if (url.includes("/api/trends/summary")) {
        const body = { data: summaryFor(s, e) };
        if (api.hold && s === api.hold) return new Promise((resolve) => { api.release = () => resolve(body); });
        return body;
      }
      if (url.includes("/api/flares?")) return { data: { flares: [{ id: 1, startDate: "2026-10-02", endDate: null, note: null }] } };
      if (url.endsWith("/api/flares")) return { data: { flares: [] } };
      if (url.includes("/api/medications/changes")) {
        return { data: { changes: [{ id: 2, medicationId: 10, medicationName: "Tecfidera", kind: "changed", changedAt: "2026-10-05T06:30:00Z", changes: [{ field: "dosage", from: "120 mg", to: "240 mg" }] }] } };
      }
      if (url.includes("/api/medications/logs")) return { data: { logs: [] } };
      if (url.endsWith("/api/medications")) return { data: { medications: [] } };
      if (url.endsWith("/api/appointments")) {
        return { data: { appointments: [
          { id: 1, doctorName: "Dr. Lee", specialty: "Rheumatology", status: "completed", date: "2026-10-04T17:00:00Z", notesAfter: "private" },
          { id: 2, doctorName: "Dr. Reyes", status: "cancelled", date: "2026-10-06T17:00:00Z" },
        ] } };
      }
      if (url.endsWith("/api/insights")) return { data: api.insights };
      return { data: {} };
    }),
    post: vi.fn(async (url, body) => {
      api.posts.push([url, body]);
      if (api.postError) throw api.postError;
      return { data: {} };
    }),
  },
}));
// the mascot, made findable: it must not appear on Trends
vi.mock("../components/ChronicleMark", () => ({ default: () => <span data-testid="chronicle-mark" /> }));
vi.mock("../utils/exportReport", () => ({ exportDoctorReport: vi.fn(async () => {}) }));
vi.mock("../hooks/useAuth", () => ({ useAuth: () => ({ token: "t", user: { id: 1, username: "Megan" }, logout: vi.fn() }) }));

const NOW = new Date("2026-10-09T12:00:00"); // local, in the pinned zone (America/Los_Angeles)
const ranged = (path) => api.calls.filter((u) => u.includes(path) && u.includes("startDate="));
const pill = (name) => screen.getByRole("button", { name });

async function open() {
  render(<MemoryRouter><TrendsPage /></MemoryRouter>);
  await screen.findByText("Compared with the 30 days before");
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  exportDoctorReport.mockClear();
  localStorage.clear();
  Object.assign(api, {
    calls: [], hold: null, release: null, insights: { cards: [], meta: { message: "Nothing yet", sleepHint: false } },
    topSymptoms: [], postError: null, posts: [],
  });
});
afterEach(() => vi.useRealTimers());

describe("Trends range picker", () => {
  it("reads 7 days / 30 days / 90 days / 1 year, with 30 selected on open", async () => {
    await open();
    const range = screen.getByRole("group", { name: "Time range" });
    expect(within(range).getAllByRole("button").map((b) => b.textContent)).toEqual(["7 days", "30 days", "90 days", "1 year"]);
    expect(["7 days", "30 days", "90 days", "1 year"].map((n) => pill(n).getAttribute("aria-pressed")))
      .toEqual(["false", "true", "false", "false"]);
    // one request each, for the 30 days ending today
    for (const path of ["/api/trends/summary", "/api/flares?", "/api/medications/changes", "/api/medications/logs"]) {
      expect(ranged(path)).toEqual([expect.stringContaining("startDate=2026-09-10&endDate=2026-10-09")]);
    }
  });

  it("7 days on Oct 9 asks for Oct 3 – Oct 9, not 8 days", async () => {
    await open();
    api.calls = [];
    await userEvent.click(pill("7 days"));
    await screen.findByText("Compared with the 7 days before");
    expect(pill("7 days").getAttribute("aria-pressed")).toBe("true");
    for (const path of ["/api/trends/summary", "/api/flares?", "/api/medications/changes", "/api/medications/logs"]) {
      expect(ranged(path)).toEqual([expect.stringContaining("startDate=2026-10-03&endDate=2026-10-09")]);
    }
  });

  it("a rapid 7 → 1 year → 7 ends on 7-day data, even when the year answers last", async () => {
    await open();
    api.hold = "2025-10-10"; // the 1-year request's start date
    await userEvent.click(pill("7 days"));
    await screen.findByText("Compared with the 7 days before");
    await userEvent.click(pill("1 year"));
    await userEvent.click(pill("7 days"));
    await waitFor(() => expect(pill("7 days").getAttribute("aria-pressed")).toBe("true"));
    api.release(); // the stale year finally lands
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByText("Compared with the 7 days before")).toBeTruthy();
    expect(screen.queryByText("Compared with the year before")).toBeNull();
  });
});

describe("annotations", () => {
  it("a dose change and an appointment on the same day share one marker, labelled with both", async () => {
    await open();
    // 06:30Z on Oct 5 is still Oct 4 in Los Angeles
    const marker = screen.getByRole("button", {
      name: "Dosage 120 mg → 240 mg · Tecfidera · Oct 4; Appointment · Dr. Lee (Rheumatology) · Oct 4",
    });
    expect(within(marker).getByText("2")).toBeTruthy(); // the count badge
    expect(screen.queryByText(/Dr\. Reyes/)).toBeNull(); // cancelled: never shown
    expect(screen.queryByText(/private/)).toBeNull(); // notes: never shown
  });

  it("the chart is described in one sentence for a screen reader", async () => {
    await open();
    expect(screen.getByRole("group", {
      name: "Last 30 days. 1 flare: Since Oct 2 · ongoing. 1 medication change. 1 appointment. Energy from 3.0 to 4.0. Mood from 3.0 to 4.0.",
    })).toBeTruthy();
  });

  it("the card names the range and counts the days with check-ins", async () => {
    await open();
    expect(screen.getByRole("heading", { name: "Sep 10 to Oct 9" })).toBeTruthy();
    expect(screen.getByText("2 days with check-ins")).toBeTruthy();
    expect(screen.getByText("Higher on the chart is a better day, for every measure.")).toBeTruthy();
  });

  it("tapping a marker opens its list; Escape closes it", async () => {
    await open();
    await userEvent.click(screen.getByRole("button", { name: /Tecfidera/ }));
    const pop = screen.getByRole("dialog", { name: "Annotations for this day" });
    expect(within(pop).getByText("Appointment · Dr. Lee (Rheumatology) · Oct 4")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Annotations for this day" })).toBeNull();
  });

  it("turning Appointments off leaves a single dose-change marker", async () => {
    await open();
    const toggle = screen.getByRole("button", { name: "Appointments" });
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: "Dosage 120 mg → 240 mg · Tecfidera · Oct 4" })).toBeTruthy();
  });
});

describe("period comparison", () => {
  it("rows for comparable metrics only, each named by formatComparison, then one line for the rest", async () => {
    await open();
    const row = (cur, prev, cd, pd) => ({ current: { mean: cur, days: cd }, previous: { mean: prev, days: pd } });
    const energy = screen.getByRole("group", { name: formatComparison("Energy", row(3.7, 2.8, 6, 5), 30) });
    expect(energy.getAttribute("aria-label")).toBe("Energy averaged 3.7 these 30 days vs 2.8 the 30 days before (6 vs 5 days logged)");
    expect(within(energy).getByText("3.7 vs 2.8")).toBeTruthy();
    expect(within(energy).getByText("6 vs 5 days logged")).toBeTruthy();
    expect(screen.getByRole("group", { name: formatComparison("Mood", row(3.5, 3, 6, 5), 30) })).toBeTruthy();
    expect(screen.queryByRole("group", { name: /^Anxiety averaged/ })).toBeNull();
    expect(screen.getByText("Not enough days to compare yet for pain, anxiety, appetite, and sleep.")).toBeTruthy();
    expect(screen.getByText("Averages on the 1–5 scale, where 5 is best for every metric.")).toBeTruthy();
  });
});

describe("Your flares", () => {
  it("carries the trends.flares tip anchor", async () => {
    await open();
    expect(screen.getByRole("button", { name: "Your flares" }).closest("[data-tip]").getAttribute("data-tip")).toBe("trends.flares");
  });

  it("with no flares: says where flares come from, and adding a past one is right there", async () => {
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Your flares" }));
    expect(await screen.findByText("When a flare starts, you can mark it here or at the end of a check-in. I'll shade it on your charts.")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Add a past flare" }));
    expect(await screen.findByLabelText("Started")).toBeTruthy();
  });
});

describe("insights", () => {
  const NOTE = "Patterns from your own check-ins, not medical advice.";

  it("a card is followed by one line saying where the patterns come from", async () => {
    api.insights = { cards: [{ id: "f1-fatigue-energy", headline: "Lower energy on Fatigue days", body: "Energy averaged 2.1 on Fatigue days vs 3.4 on other days.", evidence: "Based on 8 and 22 days" }], meta: { message: null, sleepHint: false } };
    await open();
    expect(await screen.findByText("Lower energy on Fatigue days")).toBeTruthy();
    expect(screen.getAllByText(NOTE)).toHaveLength(1);
  });

  it("with no cards there is nothing to caveat", async () => {
    await open();
    expect(await screen.findByText("Nothing yet")).toBeTruthy();
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});

describe("doctor report", () => {
  it("sits after Your flares, and opens the report options", async () => {
    await open();
    const names = screen.getAllByRole("button").map((b) => b.textContent);
    expect(names.indexOf("Doctor report")).toBeGreaterThan(names.indexOf("Your flares"));
    await userEvent.click(screen.getByRole("button", { name: "Doctor report" }));
    expect(await screen.findByRole("button", { name: "Create report" })).toBeTruthy();
    expect(exportDoctorReport).not.toHaveBeenCalled();
  });

  it("exporting from the dialog calls the export once, for this user", async () => {
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Doctor report" }));
    await userEvent.click(await screen.findByRole("button", { name: "Create report" }));
    await waitFor(() => expect(exportDoctorReport).toHaveBeenCalledTimes(1));
    expect(exportDoctorReport.mock.calls[0][0]).toMatchObject({ token: "t", username: "Megan" });
  });

  it("says Preparing… and is disabled while it works, and a failure is a quiet line", async () => {
    let fail;
    exportDoctorReport.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Doctor report" }));
    await userEvent.click(await screen.findByRole("button", { name: "Create report" }));
    const busy = await screen.findByRole("button", { name: "Doctor report, preparing…" });
    expect(busy.disabled).toBe(true);
    expect(within(busy).getByText("Preparing…")).toBeTruthy();
    fail(new Error("boom"));
    expect(await screen.findByText("Failed to prepare report. Please try again.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Doctor report" }).disabled).toBe(false);
  });
});

describe("patterns", () => {
  it("is headed Patterns; the empty state is the server's message, and no mascot", async () => {
    await open();
    expect(await screen.findByRole("heading", { name: "Patterns" })).toBeTruthy();
    expect(screen.getByText("Nothing yet")).toBeTruthy();
    expect(screen.queryByTestId("chronicle-mark")).toBeNull();
  });

  it("a card names its family above the headline, and keeps its sample counts", async () => {
    api.insights = { cards: [{ id: "f1-fatigue-energy", family: "symptom", headline: "Lower energy on Fatigue days", body: "Energy averaged 2.1 on Fatigue days vs 3.4 on other days.", evidence: "Based on 8 and 22 days" }], meta: { message: null, sleepHint: true } };
    await open();
    const headline = await screen.findByRole("heading", { name: "Lower energy on Fatigue days" });
    const card = headline.closest("[data-tip]");
    expect(card.getAttribute("data-tip")).toBe("trends.insightCard");
    expect(within(card).getByText("Energy")).toBeTruthy();
    expect(within(card).getByText("Based on 8 and 22 days")).toBeTruthy();
    expect(screen.getByText("Answering the sleep question unlocks sleep insights.")).toBeTruthy();
  });
});

describe("most logged symptoms", () => {
  it("lists the server's symptoms, counted in days", async () => {
    api.topSymptoms = [{ name: "Fatigue", days: 11 }, { name: "Nausea", days: 1 }];
    await open();
    expect(await screen.findByRole("heading", { name: "Most logged symptoms" })).toBeTruthy();
    expect(screen.getByText("on 11 days")).toBeTruthy();
    expect(screen.getByText("on 1 day")).toBeTruthy();
    expect(screen.getByText("Counted once per day, in the selected range.")).toBeTruthy();
  });

  it("is absent when the range has none", async () => {
    await open();
    expect(screen.queryByRole("heading", { name: "Most logged symptoms" })).toBeNull();
  });
});

describe("metric toggles", () => {
  const chart = () => screen.getByRole("group", { name: /^Last 30 days\./ }).getAttribute("aria-label");

  it("one per metric with data; turning one off hides its series; the last stays on", async () => {
    await open();
    const toggles = within(screen.getByRole("group", { name: "Measures on the chart" })).getAllByRole("button");
    expect(toggles.map((b) => b.textContent)).toEqual(["Energy", "Mood"]);
    expect(toggles.map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "true"]);

    await userEvent.click(screen.getByRole("button", { name: "Mood" }));
    expect(screen.getByRole("button", { name: "Mood" }).getAttribute("aria-pressed")).toBe("false");
    expect(chart()).toContain("Energy from 3.0 to 4.0.");
    expect(chart()).not.toContain("Mood from");

    // Energy is the last one on: it can't be turned off
    await userEvent.click(screen.getByRole("button", { name: "Energy" }));
    expect(screen.getByRole("button", { name: "Energy" }).getAttribute("aria-pressed")).toBe("true");
    expect(chart()).toContain("Energy from 3.0 to 4.0.");
  });
});

describe("the flares sheet", () => {
  it("a 409 from the server shows its message in the sheet, which stays open", async () => {
    const message = "There's already an ongoing flare. End it before starting another.";
    api.postError = Object.assign(new Error("conflict"), { response: { status: 409, data: { error: message } } });
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Your flares" }));
    const sheet = await screen.findByRole("dialog", { name: "Your flares" });
    expect(within(sheet).getByRole("button", { name: "Close" })).toBeTruthy();
    expect(within(sheet).queryByRole("button", { name: "Save" })).toBeNull(); // no form open, no Save
    await userEvent.click(within(sheet).getByRole("button", { name: "Add a past flare" }));
    const form = await screen.findByRole("dialog", { name: "Add a past flare" });
    await userEvent.click(within(form).getByRole("button", { name: "Save" }));
    expect((await within(form).findByRole("alert")).textContent).toBe(message);
    expect(screen.getByRole("dialog", { name: "Add a past flare" })).toBeTruthy();
    expect(api.posts).toHaveLength(1);
  });
});
