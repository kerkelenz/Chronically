import { describe, test, expect } from "vitest";
import { latestValues, weekSeries, daypartLabel, latestFromLabel, checkInSummary, todayTiles } from "./todayHelpers";

const LABELS = {
  pain: { 1: "Very Severe", 2: "Severe", 3: "Moderate", 4: "Light", 5: "Very Light" },
  mood: { 1: "Very Low", 2: "Low", 3: "Okay", 4: "Good", 5: "Great" },
  energy: { 1: "Exhausted", 2: "Drained", 3: "Low", 4: "Good", 5: "Full" },
};
// local wall-clock times, so the tests read the same in any time zone
const at = (y, mo, d, h, mi = 0) => new Date(y, mo - 1, d, h, mi).toISOString();
const ci = (date, createdAt, levels) => ({ date, createdAt, painLevel: null, moodLevel: null, energyLevel: null, anxietyLevel: null, appetiteLevel: null, sleepLevel: null, ...levels });
const TODAY = "2026-12-26";

describe("latestValues", () => {
  test("the newest check-in's values, with a skipped metric as null (not 0)", () => {
    const list = [
      ci("2026-12-25", at(2026, 12, 25, 20), { moodLevel: 2, energyLevel: 2 }),
      ci(TODAY, at(2026, 12, 26, 9, 40), { moodLevel: 4, painLevel: 3, energyLevel: null }),
    ];
    const r = latestValues(list, TODAY);
    expect(r.isToday).toBe(true);
    expect(r.checkIn.createdAt).toBe(at(2026, 12, 26, 9, 40));
    expect(r.values).toEqual({ pain: 3, mood: 4, energy: null, anxiety: null, appetite: null, sleep: null });
  });

  test("no check-in today: the latest is yesterday's and isToday is false", () => {
    const r = latestValues([ci("2026-12-25", at(2026, 12, 25, 19), { moodLevel: 3 })], TODAY);
    expect(r.isToday).toBe(false);
    expect(r.values.mood).toBe(3);
  });

  test("no check-ins at all: everything null", () => {
    const r = latestValues([], TODAY);
    expect(r.checkIn).toBeNull();
    expect(r.isToday).toBe(false);
    expect(Object.values(r.values).every((v) => v === null)).toBe(true);
  });
});

describe("weekSeries", () => {
  test("a day with two check-ins is their average; skipped answers are left out", () => {
    const list = [
      ci(TODAY, at(2026, 12, 26, 8), { moodLevel: 2, energyLevel: 4 }),
      ci(TODAY, at(2026, 12, 26, 18), { moodLevel: 5, energyLevel: null }),
    ];
    const w = weekSeries(list, TODAY);
    expect(w.mood[6]).toBe(3.5);
    expect(w.energy[6]).toBe(4); // the null was not averaged in as 0
  });

  test("seven days ending today, oldest first; a day with no value is null", () => {
    const list = [
      ci("2026-12-20", at(2026, 12, 20, 9), { moodLevel: 1 }), // first day of the window
      ci("2026-12-19", at(2026, 12, 19, 9), { moodLevel: 5 }), // one day too early
      ci("2026-12-27", at(2026, 12, 27, 9), { moodLevel: 5 }), // after today
      ci(TODAY, at(2026, 12, 26, 9), { moodLevel: 4 }),
    ];
    const w = weekSeries(list, TODAY);
    expect(w.mood).toEqual([1, null, null, null, null, null, 4]);
    expect(w.pain).toEqual([null, null, null, null, null, null, null]);
  });

  test("the window crosses a month and a year boundary", () => {
    const w = weekSeries([ci("2026-12-27", at(2026, 12, 27, 9), { moodLevel: 3 })], "2027-01-02");
    expect(w.mood).toEqual([3, null, null, null, null, null, null]);
  });
});

describe("daypartLabel", () => {
  test.each([
    [4, 59, "Last night"],
    [5, 0, "This morning"],
    [11, 59, "This morning"],
    [12, 0, "This afternoon"],
    [16, 59, "This afternoon"],
    [17, 0, "This evening"],
    [23, 30, "This evening"],
    [0, 15, "Last night"],
  ])("%i:%i is %s", (h, m, label) => {
    expect(daypartLabel(new Date(2026, 11, 26, h, m))).toBe(label);
  });
});

describe("latestFromLabel", () => {
  test("yesterday, earlier this week, and older", () => {
    expect(latestFromLabel(ci("2026-12-25", at(2026, 12, 25, 19)), TODAY)).toBe("From yesterday evening.");
    expect(latestFromLabel(ci("2026-12-22", at(2026, 12, 22, 8)), TODAY)).toBe("From Tuesday morning.");
    expect(latestFromLabel(ci("2026-12-02", at(2026, 12, 2, 8)), TODAY)).toBe("From Dec 2.");
  });
});

describe("checkInSummary", () => {
  test("label words in the given order, skipping unanswered ones", () => {
    const c = ci(TODAY, at(2026, 12, 26, 9), { moodLevel: 4, painLevel: 4, energyLevel: 3 });
    expect(checkInSummary(c, LABELS, ["mood", "pain", "energy"])).toBe("Mood good, pain light, energy low");
    expect(checkInSummary({ ...c, painLevel: null }, LABELS, ["mood", "pain", "energy"])).toBe("Mood good, energy low");
    expect(checkInSummary(ci(TODAY, at(2026, 12, 26, 9)), LABELS)).toBe("No answers");
  });
});

describe("todayTiles", () => {
  const latest = (levels) => [ci(TODAY, at(2026, 12, 26, 9), { moodLevel: 3, ...levels })];
  test("pain is left out for a mind-only focus unless the latest check-in answered it", () => {
    expect(todayTiles(latest({}), TODAY, "mental")).not.toContain("pain");
    expect(todayTiles(latest({ painLevel: 2 }), TODAY, "mental")).toContain("pain");
    expect(todayTiles(latest({}), TODAY, "both")).toContain("pain");
    expect(todayTiles(latest({}), TODAY, "physical")).toContain("pain");
  });
  test("sleep appears once it has ever been answered", () => {
    expect(todayTiles(latest({}), TODAY, "both")).not.toContain("sleep");
    const list = [...latest({}), ci("2026-12-20", at(2026, 12, 20, 8), { sleepLevel: 4 })];
    expect(todayTiles(list, TODAY, "both")).toEqual(["pain", "mood", "energy", "anxiety", "appetite", "sleep"]);
  });
});

describe("checkInSummary and notes", () => {
  test("a note is mentioned, never quoted", () => {
    const c = ci(TODAY, at(2026, 12, 26, 9), { moodLevel: 4, painLevel: 4 });
    expect(checkInSummary({ ...c, note: "Foggy" }, LABELS)).toBe("Mood good, pain light, with a note");
    expect(checkInSummary({ ...c, note: "   " }, LABELS)).toBe("Mood good, pain light");
    expect(checkInSummary({ ...ci(TODAY, at(2026, 12, 26, 9)), note: "x" }, LABELS)).toBe("With a note");
  });
  test("the default order is mood first", () => {
    const c = ci(TODAY, at(2026, 12, 26, 9), { moodLevel: 4, painLevel: 4, energyLevel: 3 });
    expect(checkInSummary(c, LABELS)).toBe("Mood good, pain light, energy low");
  });
});
