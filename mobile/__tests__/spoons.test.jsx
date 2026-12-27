import { render, screen, fireEvent, waitFor, act } from "@testing-library/react-native";
import SpoonCenterScreen from "../app/(tabs)/spoons";
import { track } from "../lib/analytics";
import { colors } from "../theme/tokens";

// ── a fake API that behaves like the real one where it matters ──────────────
const mockApi = {
  days: {}, weekDays: [], activities: [], failPut: false, failDay: false, calls: [], nextId: 100, holds: {},
};

jest.mock("../lib/api", () => {
  const dayFor = (date) => {
    if (!mockApi.days[date]) {
      mockApi.days[date] = { day: { id: mockApi.nextId++, date, budget: 12, budgetEdited: false }, entries: [] };
    }
    return mockApi.days[date];
  };
  const byId = (id) => Object.values(mockApi.days).find((d) => String(d.day.id) === String(id));
  return {
    __esModule: true,
    default: {
      get: jest.fn(async (url) => {
        mockApi.calls.push(["GET", url]);
        if (url.includes("/activities")) return { data: { activities: mockApi.activities } };
        if (url.includes("/spoons/day?")) {
          const date = decodeURIComponent(url.split("date=")[1]);
          if (mockApi.failDay) throw new Error("offline");
          if (mockApi.holds[date]) await mockApi.holds[date];
          const d = dayFor(date);
          return { data: { day: { ...d.day }, entries: d.entries.map((e) => ({ ...e })), baseline: 12 } };
        }
        if (url.includes("/spoons/week")) return { data: { days: mockApi.weekDays } };
        if (url.includes("/spoons/month")) return { data: { days: [] } };
        return { data: {} };
      }),
      put: jest.fn(async (url, body) => {
        mockApi.calls.push(["PUT", url, body]);
        if (url.endsWith("/reflection")) {
          if (mockApi.failPut) throw new Error("network down");
          const d = byId(url.split("/day/")[1].split("/")[0]);
          if (body.reflection === null) Object.assign(d.day, { reflection: null, reflectionNote: null });
          else if ("reflectionNote" in body) Object.assign(d.day, body);
          else d.day.reflection = body.reflection;
          return { data: { day: { ...d.day } } };
        }
        if (url.includes("/entries/")) {
          const id = Number(url.split("/entries/")[1]);
          for (const d of Object.values(mockApi.days)) {
            const e = d.entries.find((x) => x.id === id);
            if (e) { Object.assign(e, body); return { data: { entry: { ...e } } }; }
          }
        }
        return { data: {} };
      }),
      post: jest.fn(async (url, body) => {
        mockApi.calls.push(["POST", url, body]);
        if (url.endsWith("/entries")) {
          // a moment's delay, so a second tap lands while the first is in flight
          await new Promise((r) => setTimeout(r, 30));
          const d = byId(url.split("/day/")[1].split("/")[0]);
          const entry = { id: mockApi.nextId++, completed: false, position: d.entries.length, ...body };
          d.entries.push(entry);
          return { data: { entry: { ...entry } } };
        }
        if (url.endsWith("/activities")) return { data: { activity: { id: mockApi.nextId++, pinned: false, ...body } } };
        return { data: {} };
      }),
      delete: jest.fn(async (url) => { mockApi.calls.push(["DELETE", url]); return { data: {} }; }),
    },
  };
});
jest.mock("../lib/analytics", () => ({ track: jest.fn() }));
// react-native-svg is stood in by the shared setup

const T = { timeout: 10000 };
const TODAY = "2026-10-09"; // a Friday
const YESTERDAY = "2026-10-08";
const TOMORROW = "2026-10-10";
const SHOWER = { id: 1, name: "Shower", cost: 2, completed: false, position: 0 };
const writes = () => mockApi.calls.filter(([m]) => m !== "GET");
const posts = (suffix) => mockApi.calls.filter(([m, u]) => m === "POST" && u.endsWith(suffix));

function seed(date, day = {}, entries = [SHOWER]) {
  mockApi.days[date] = {
    day: { id: date === TODAY ? 7 : mockApi.nextId++, date, budget: 12, budgetEdited: false, ...day },
    entries: entries.map((e) => ({ ...e })),
  };
}

async function open(at) {
  jest.setSystemTime(new Date(at)); // local time, in the pinned zone
  render(<SpoonCenterScreen />);
  await screen.findByText("Oct 4 \u2013 10", {}, T);
}
const fullDate = (date) => new Date(date + "T12:00:00").toLocaleDateString("en-US",
  { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const cell = (date) => screen.getByLabelText(new RegExp("^" + fullDate(date)));
const CHOICES = ["Lighter than planned", "About right", "Heavier than planned"];
const choice = (name) => screen.getByRole("button", { name });
const chosen = () => CHOICES.filter((n) => screen.queryByRole("button", { name: n })?.props.accessibilityState?.selected);
const press = (el) => fireEvent.press(el);
// the colours used anywhere under an element
const colorsUnder = (el) => {
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== "object") return;
    const styles = [].concat(n.props?.style).flat(Infinity).filter(Boolean);
    for (const s of styles) for (const k of ["color", "backgroundColor", "borderColor"]) if (s[k]) out.push(s[k]);
    (n.children || []).forEach(walk);
  };
  walk(el);
  return out;
};

beforeEach(() => {
  // only the clock: faking timers too would stall animations and waitFor
  jest.useFakeTimers({
    doNotFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "setImmediate",
      "clearImmediate", "nextTick", "queueMicrotask", "requestAnimationFrame",
      "cancelAnimationFrame", "hrtime", "performance"],
  });
  Object.assign(mockApi, {
    days: {}, weekDays: [], activities: [], failPut: false, failDay: false, calls: [], nextId: 100, holds: {},
  });
  track.mockClear();
});
afterEach(() => jest.useRealTimers());

// ── when the reflection is offered ──────────────────────────────────────────
describe("the end-of-day reflection is offered", () => {
  it("not in the morning", async () => {
    seed(TODAY);
    await open("2026-10-09T09:00:00");
    await screen.findByText("Shower", {}, T);
    expect(screen.queryByText("How did today actually go?")).toBeNull();
  });

  it("from 17:00 today, with three unchosen answers", async () => {
    seed(TODAY);
    await open("2026-10-09T18:00:00");
    await screen.findByText("How did today actually go?", {}, T);
    expect(screen.getByText("One tap is enough. Only you see this.")).toBeTruthy();
    expect(CHOICES.map((n) => choice(n))).toHaveLength(3);
    expect(chosen()).toEqual([]);
    expect(screen.queryByText("Add a note")).toBeNull();
  });

  it("in the morning too, once already answered", async () => {
    seed(TODAY, { reflection: "about_right" });
    await open("2026-10-09T09:00:00");
    await screen.findByText("How did today actually go?", {}, T);
    expect(chosen()).toEqual(["About right"]);
    expect(screen.getByText("Add a note")).toBeTruthy();
  });

  it("for a past day only if something was planned", async () => {
    seed(TODAY);
    seed(YESTERDAY, {}, []);
    await open("2026-10-09T18:00:00");
    press(cell(YESTERDAY));
    await screen.findByRole("header", { name: "What Thursday held" }, T);
    expect(screen.queryByRole("button", { name: "About right" })).toBeNull();
  });

  it("for a past day with a plan, worded for that day", async () => {
    seed(TODAY);
    seed(YESTERDAY);
    await open("2026-10-09T09:00:00");
    press(cell(YESTERDAY));
    expect(await screen.findByText("How did this day actually go?", {}, T)).toBeTruthy();
  });

  it("never for a future day", async () => {
    seed(TODAY);
    seed(TOMORROW);
    await open("2026-10-09T20:00:00");
    press(cell(TOMORROW));
    await screen.findByRole("header", { name: "Plan for Saturday" }, T);
    expect(screen.queryByRole("button", { name: "About right" })).toBeNull();
  });
});

// ── answering ───────────────────────────────────────────────────────────────
describe("answering the reflection", () => {
  it("one tap saves the answer alone, so an existing note survives; another answer changes it", async () => {
    seed(TODAY);
    await open("2026-10-09T20:00:00");
    await screen.findByText("How did today actually go?", {}, T);

    press(choice("Heavier than planned"));
    await waitFor(() => expect(chosen()).toEqual(["Heavier than planned"]));
    expect(writes()).toEqual([["PUT", "/api/spoons/day/7/reflection", { reflection: "heavier" }]]);

    press(choice("About right"));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[1][2]).toEqual({ reflection: "about_right" });
    await waitFor(() => expect(chosen()).toEqual(["About right"]));
  });

  it("tapping the chosen answer again clears it", async () => {
    seed(TODAY, { reflection: "lighter" });
    await open("2026-10-09T20:00:00");
    await screen.findByText("How did today actually go?", {}, T);
    press(choice("Lighter than planned"));
    await waitFor(() => expect(writes().at(-1)[2]).toEqual({ reflection: null }));
    await waitFor(() => expect(chosen()).toEqual([]));
  });

  it("puts the old answer back, and says so, when saving fails", async () => {
    seed(TODAY, { reflection: "lighter" });
    mockApi.failPut = true;
    jest.spyOn(console, "error").mockImplementation(() => {});
    await open("2026-10-09T20:00:00");
    await screen.findByText("How did today actually go?", {}, T);

    press(choice("Heavier than planned"));
    const line = await screen.findByRole("alert", { name: /Couldn.t save that/ }, T);
    expect(chosen()).toEqual(["Lighter than planned"]);
    expect(colorsUnder(line)).toContain(colors.light.caution); // amber, never red
  });

  it("saves a note trimmed, alongside the answer", async () => {
    seed(TODAY, { reflection: "heavier" });
    await open("2026-10-09T20:00:00");
    press(await screen.findByRole("button", { name: "Add a note" }, T));

    expect(await screen.findByRole("header", { name: "Note" }, T)).toBeTruthy();
    const box = screen.getByLabelText("Note (optional)");
    expect(box.props.maxLength).toBe(280);
    expect(box.props.placeholder).toBe("What made it lighter or heavier?");
    fireEvent.changeText(box, "  Walked too far.  ");
    press(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Walked too far.", {}, T)).toBeTruthy();
    expect(writes().at(-1)[2]).toEqual({ reflection: "heavier", reflectionNote: "Walked too far." });
    expect(screen.getByRole("button", { name: "Edit note" })).toBeTruthy();
  });

  it("stores an emptied note as nothing, not a blank", async () => {
    seed(TODAY, { reflection: "heavier", reflectionNote: "Old words." });
    await open("2026-10-09T20:00:00");
    press(await screen.findByRole("button", { name: "Edit note" }, T));
    const box = await screen.findByLabelText("Note (optional)", {}, T);
    expect(box.props.value).toBe("Old words.");
    fireEvent.changeText(box, "   ");
    press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(writes().at(-1)[2]).toEqual({ reflection: "heavier", reflectionNote: null }));
  });

  it("Remove note clears the note and keeps the answer", async () => {
    seed(TODAY, { reflection: "heavier", reflectionNote: "Old words." });
    await open("2026-10-09T20:00:00");
    press(await screen.findByRole("button", { name: "Edit note" }, T));
    press(await screen.findByRole("button", { name: "Remove note" }, T));
    await waitFor(() => expect(writes().at(-1)[2]).toEqual({ reflection: "heavier", reflectionNote: null }));
    await waitFor(() => expect(screen.queryByText("Old words.")).toBeNull());
    expect(chosen()).toEqual(["Heavier than planned"]);
  });

  it("a failed note save says so in the sheet, which stays open", async () => {
    seed(TODAY, { reflection: "heavier" });
    await open("2026-10-09T20:00:00");
    press(await screen.findByRole("button", { name: "Add a note" }, T));
    fireEvent.changeText(await screen.findByLabelText("Note (optional)", {}, T), "A note.");
    mockApi.failPut = true;
    jest.spyOn(console, "error").mockImplementation(() => {});
    press(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert", { name: /Couldn.t save that/ }, T)).toBeTruthy();
    expect(screen.getByRole("header", { name: "Note" })).toBeTruthy();
  });

  it("shows the counter only near the limit", async () => {
    seed(TODAY, { reflection: "about_right" });
    await open("2026-10-09T20:00:00");
    press(await screen.findByRole("button", { name: "Add a note" }, T));
    const box = await screen.findByLabelText("Note (optional)", {}, T);
    fireEvent.changeText(box, "a".repeat(239));
    expect(screen.queryByText("239/280")).toBeNull();
    fireEvent.changeText(box, "a".repeat(240));
    expect(screen.getByText("240/280")).toBeTruthy();
  });

  it("asks before clearing an answer that has a note, and Keep keeps it", async () => {
    seed(TODAY, { reflection: "heavier", reflectionNote: "Something I wrote." });
    await open("2026-10-09T20:00:00");
    await screen.findByText("Something I wrote.", {}, T);
    press(choice("Heavier than planned"));

    expect(await screen.findByRole("header", { name: "Clear this reflection?" }, T)).toBeTruthy();
    expect(screen.getByText("Your note for this day will be removed too.")).toBeTruthy();
    expect(writes()).toEqual([]);
    press(screen.getByRole("button", { name: "Keep" }));
    expect(writes()).toEqual([]);
    await waitFor(() => expect(screen.queryByRole("header", { name: "Clear this reflection?" })).toBeNull());
    expect(screen.getByText("Something I wrote.")).toBeTruthy();

    press(choice("Heavier than planned"));
    await screen.findByRole("header", { name: "Clear this reflection?" }, T);
    press(screen.getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(writes().at(-1)[2]).toEqual({ reflection: null }));
    await waitFor(() => expect(screen.queryByText("Something I wrote.")).toBeNull());
  });

  it("clears at once when there is no note to lose", async () => {
    seed(TODAY, { reflection: "lighter" });
    await open("2026-10-09T20:00:00");
    await screen.findByText("How did today actually go?", {}, T);
    press(choice("Lighter than planned"));
    expect(screen.queryByRole("header", { name: "Clear this reflection?" })).toBeNull();
    await waitFor(() => expect(writes().at(-1)[2]).toEqual({ reflection: null }));
  });
});

// ── the day picker ──────────────────────────────────────────────────────────
describe("the week strip", () => {
  it("names every day with what was planned and how it felt, as a button with its selected state", async () => {
    seed(TODAY);
    mockApi.weekDays = [
      { date: "2026-10-04", budget: 12, spent: 6, planned: 3, completed: 3, reflection: "lighter", hasNote: false },
      { date: "2026-10-07", budget: 12, spent: 1, planned: 1, completed: 0, reflection: null, hasNote: false },
    ];
    await open("2026-10-09T20:00:00");
    await waitFor(() => expect(cell("2026-10-04").props.accessibilityLabel)
      .toBe("Sunday, October 4, 2026: 6 of 12 spoons used. You noted it felt lighter than planned"));
    expect(cell("2026-10-06").props.accessibilityLabel).toBe("Tuesday, October 6, 2026: nothing planned");
    expect(cell("2026-10-07").props.accessibilityLabel).toBe("Wednesday, October 7, 2026: 1 of 12 spoons used");
    expect(cell("2026-10-07").props.accessibilityRole).toBe("button");
    expect(cell(TODAY).props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    expect(cell("2026-10-07").props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
  });

  it("a day with no plan has no bar; a planned one does", async () => {
    seed(TODAY);
    mockApi.weekDays = [{ date: "2026-10-07", budget: 12, spent: 3, planned: 1, completed: 0, reflection: null, hasNote: false }];
    await open("2026-10-09T20:00:00");
    await waitFor(() => expect(cell("2026-10-07").props.accessibilityLabel).toMatch(/3 of 12/));
    const trackOf = (date) => colorsUnder(cell(date)).filter((col) => col === colors.light.track);
    expect(trackOf("2026-10-06")).toEqual([]); // nothing planned: no track at all
    expect(trackOf("2026-10-07").length).toBeGreaterThan(0);
    // and in the month grid, no reflection dot
    press(screen.getByRole("button", { name: "Month" }));
    await screen.findByText("October 2026", {}, T);
    expect(colorsUnder(cell("2026-10-06")).filter((col) => col === colors.light.track)).toEqual([]);
  });

  it("pages by week without writing anything, and This week comes back", async () => {
    seed(TODAY);
    await open("2026-10-09T20:00:00");
    press(screen.getByRole("button", { name: "Next week" }));
    press(screen.getByRole("button", { name: "Next week" }));
    expect(await screen.findByText("Oct 18 \u2013 24", {}, T)).toBeTruthy();
    press(screen.getByRole("button", { name: /^This week/ }));
    expect(await screen.findByText("Oct 4 \u2013 10", {}, T)).toBeTruthy();
    for (let i = 0; i < 5; i++) press(screen.getByRole("button", { name: "Previous week" }));
    expect(await screen.findByText("Aug 30 \u2013 Sep 5", {}, T)).toBeTruthy();
    expect(writes()).toEqual([]);
  });

  it("labels weeks that cross a month and a year", async () => {
    seed(TODAY);
    await open("2026-10-09T20:00:00");
    press(screen.getByRole("button", { name: "Previous week" }));
    expect(await screen.findByText("Sep 27 \u2013 Oct 3", {}, T)).toBeTruthy();
    for (let i = 0; i < 13; i++) press(screen.getByRole("button", { name: "Next week" }));
    expect(await screen.findByText("Dec 27 \u2013 Jan 2", {}, T)).toBeTruthy();
  });

  it("a day picked in the month follows into the week strip", async () => {
    seed(TODAY);
    await open("2026-10-09T20:00:00");
    press(screen.getByRole("button", { name: "Month" }));
    expect(await screen.findByText("October 2026", {}, T)).toBeTruthy();
    press(cell("2026-10-13"));
    await screen.findByRole("header", { name: "Plan for Tuesday" }, T);
    press(screen.getByRole("button", { name: "Week" }));
    expect(await screen.findByText("Oct 11 \u2013 17", {}, T)).toBeTruthy();
  });

  it("defaults to Week, switches to Month, and keeps the viewed day", async () => {
    seed(TODAY);
    seed(YESTERDAY);
    await open("2026-10-09T20:00:00");
    expect(screen.getByRole("button", { name: "Week" }).props.accessibilityState.selected).toBe(true);
    press(cell(YESTERDAY));
    await screen.findByRole("header", { name: "What Thursday held" }, T);
    press(screen.getByRole("button", { name: "Month" }));
    expect(await screen.findByText("October 2026", {}, T)).toBeTruthy();
    expect(screen.getByRole("header", { name: "What Thursday held" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Previous month" })).toBeTruthy();
  });
});

// ── the budget ──────────────────────────────────────────────────────────────
describe("the budget card", () => {
  const plan = (costs) => costs.map((cost, i) => ({ id: 50 + i, name: `Thing ${i + 1}`, cost, completed: false, position: i }));

  it("today: 7 of 12 spoons used, 5 left for the rest of today", async () => {
    seed(TODAY, {}, plan([2, 5]));
    await open("2026-10-09T10:00:00");
    expect(await screen.findByText("of 12 spoons used", {}, T)).toBeTruthy();
    // the spent count, in the display style (the week strip has a 7th too)
    const big = screen.getAllByText("7").find((n) => [].concat(n.props.style).flat(Infinity).some((s) => s && s.fontSize === 44));
    expect(big).toBeTruthy();
    expect(screen.getByText("5 left for the rest of today.")).toBeTruthy();
    // the pips are one element, named by the same sentence
    expect(screen.getByLabelText("5 left for the rest of today.")).toBeTruthy();
  });

  it("over budget: the numbers say so, and nothing turns a warning colour", async () => {
    seed(TODAY, {}, plan([6, 7]));
    await open("2026-10-09T10:00:00");
    const line = await screen.findByText("You used 13 of 12.", {}, T);
    expect(screen.getByText(/That.s a fuller day than usual/)).toBeTruthy();
    // walk up to the card and check every colour in it
    let card = line;
    while (card.parent && !colorsUnder(card).includes(colors.light.card)) card = card.parent;
    const used = colorsUnder(card);
    expect(used).not.toContain(colors.light.caution);
    expect(used).not.toContain(colors.light.destructive);
  });

  it("a future day reads planned, and left to plan", async () => {
    seed(TODAY);
    seed(TOMORROW, {}, plan([3]));
    await open("2026-10-09T10:00:00");
    press(cell(TOMORROW));
    expect(await screen.findByText("of 12 spoons planned", {}, T)).toBeTruthy();
    expect(screen.getByText("9 left to plan.")).toBeTruthy();
  });

  it("Change opens this day's budget, which links to the usual budget", async () => {
    seed(TODAY);
    await open("2026-10-09T10:00:00");
    press(await screen.findByRole("button", { name: "Change this day's budget" }, T));
    expect(await screen.findByRole("header", { name: "Budget for today" }, T)).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText("Today's spoon budget"), "10");
    press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(writes()).toEqual([["PUT", "/api/spoons/day/7", { budget: 10 }]]));
  });
});

// ── the day's plan ──────────────────────────────────────────────────────────
describe("the day's plan", () => {
  it("is a list of checkboxes named by the activity and whether it is done; ticking calls the endpoint once", async () => {
    seed(TODAY);
    await open("2026-10-09T10:00:00");
    const box = await screen.findByRole("checkbox", { name: "Shower, not done" }, T);
    expect(box.props.accessibilityState.checked).toBe(false);
    press(box);
    press(box); // a second tap while the first is in flight does nothing
    expect(await screen.findByRole("checkbox", { name: "Shower, done" }, T)).toBeTruthy();
    expect(writes()).toEqual([["PUT", "/api/spoons/entries/1", { completed: true }]]);
    expect(screen.getByText("2 spoons")).toBeTruthy();
  });

  it("the entry sheet changes a cost, and removes the entry through the confirm dialog", async () => {
    seed(TODAY);
    await open("2026-10-09T10:00:00");
    press(await screen.findByRole("button", { name: "Shower, 2 spoons. Change" }, T));
    expect(await screen.findByRole("header", { name: "Shower" }, T)).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText("Spoons"), "3");
    press(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(writes()).toEqual([["PUT", "/api/spoons/entries/1", { cost: 3 }]]));
    expect(await screen.findByText("3 spoons", {}, T)).toBeTruthy();

    press(screen.getByRole("button", { name: "Shower, 3 spoons. Change" }));
    press(await screen.findByRole("button", { name: "Remove from this day" }, T));
    expect(await screen.findByRole("header", { name: "Remove Shower from this day?" }, T)).toBeTruthy();
    press(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(writes().at(-1)).toEqual(["DELETE", "/api/spoons/entries/1"]));
    expect(await screen.findByRole("button", { name: "Add an activity" }, T)).toBeTruthy();
  });

  it("an empty day says so and offers Add an activity", async () => {
    seed(TODAY, {}, []);
    await open("2026-10-09T10:00:00");
    expect(await screen.findByText("No activities planned yet — add the first one for your day.", {}, T)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add an activity" })).toBeTruthy();
  });
});

// ── adding ──────────────────────────────────────────────────────────────────
describe("adding an activity", () => {
  beforeEach(() => {
    mockApi.activities = [{ id: 31, name: "Groceries", cost: 4, pinned: false }];
  });

  it("two fast presses on a library activity add one entry; the first entry of the day is spoon_day_planned", async () => {
    seed(TODAY, {}, []);
    await open("2026-10-09T10:00:00");
    press(await screen.findByRole("button", { name: "Add an activity" }, T));
    const row = await screen.findByRole("button", { name: "Add Groceries, 4 spoons" }, T);
    press(row);
    press(row);
    expect(await screen.findByRole("checkbox", { name: "Groceries, not done" }, T)).toBeTruthy();
    expect(posts("/entries")).toHaveLength(1);
    expect(track).toHaveBeenCalledWith("spoon_day_planned");
    expect(track).toHaveBeenCalledTimes(1);
  });

  it("adding to a day that already has a plan is not spoon_day_planned", async () => {
    seed(TODAY);
    await open("2026-10-09T10:00:00");
    press(await screen.findByRole("button", { name: "Add" }, T));
    press(await screen.findByRole("button", { name: "Add Groceries, 4 spoons" }, T));
    expect(await screen.findByRole("checkbox", { name: "Groceries, not done" }, T)).toBeTruthy();
    expect(track).not.toHaveBeenCalled();
  });

  it("Save makes a new activity and adds it, once for two fast presses", async () => {
    seed(TODAY, {}, []);
    await open("2026-10-09T10:00:00");
    press(await screen.findByRole("button", { name: "Add an activity" }, T));
    fireEvent.changeText(await screen.findByLabelText("Search or name an activity", {}, T), "Laundry");
    // the name to create follows the search
    expect(screen.getByLabelText("Activity name").props.value).toBe("Laundry");
    fireEvent.changeText(screen.getByLabelText("Spoon cost"), "3");
    const create = screen.getByRole("button", { name: "Save" });
    press(create);
    press(create);
    expect(await screen.findByRole("checkbox", { name: "Laundry, not done" }, T)).toBeTruthy();
    expect(posts("/activities")).toHaveLength(1);
    expect(posts("/entries")).toHaveLength(1);
    expect(track).toHaveBeenCalledTimes(1);
  });

  it("the pinned routine fills an empty today, and that is spoon_day_planned", async () => {
    mockApi.activities = [{ id: 31, name: "Meds", cost: 1, pinned: true }];
    seed(TODAY, {}, []);
    await open("2026-10-09T10:00:00");
    expect(await screen.findByRole("checkbox", { name: "Meds, not done" }, T)).toBeTruthy();
    expect(track).toHaveBeenCalledWith("spoon_day_planned");
  });
});

// ── loading ─────────────────────────────────────────────────────────────────
describe("loading a day", () => {
  it("a failed load says so and offers Try again", async () => {
    mockApi.failDay = true;
    jest.spyOn(console, "error").mockImplementation(() => {});
    jest.setSystemTime(new Date("2026-10-09T10:00:00"));
    render(<SpoonCenterScreen />);
    expect(await screen.findByText("We couldn't load your spoons. Check your connection and try again.", {}, T)).toBeTruthy();
    mockApi.failDay = false;
    seed(TODAY);
    press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("checkbox", { name: "Shower, not done" }, T)).toBeTruthy();
  });

  it("switching days quickly shows the last-requested day's plan", async () => {
    seed(TODAY);
    seed(YESTERDAY, {}, [{ id: 61, name: "Old errand", cost: 3, completed: false, position: 0 }]);
    seed(TOMORROW, {}, [{ id: 62, name: "Pottery", cost: 4, completed: false, position: 0 }]);
    await open("2026-10-09T10:00:00");
    await screen.findByRole("checkbox", { name: "Shower, not done" }, T);

    // yesterday's answer is slow; tomorrow's lands first
    let release;
    mockApi.holds[YESTERDAY] = new Promise((r) => { release = r; });
    press(cell(YESTERDAY));
    press(cell(TOMORROW));
    expect(await screen.findByRole("checkbox", { name: "Pottery, not done" }, T)).toBeTruthy();
    await act(async () => { release(); await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.getByRole("checkbox", { name: "Pottery, not done" })).toBeTruthy();
    expect(screen.queryByRole("checkbox", { name: "Old errand, not done" })).toBeNull();
  });
});
