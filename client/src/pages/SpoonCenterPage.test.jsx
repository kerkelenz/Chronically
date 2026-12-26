import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within, waitFor, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { track } from "../lib/analytics";
import SpoonCenterPage from "./SpoonCenterPage";

// ── a fake API that behaves like the real one where it matters ──────────────
const api = vi.hoisted(() => ({
  days: {},       // date -> { day, entries }
  weekDays: [],
  activities: [],
  failPut: false,
  failDay: false,
  hold: null,     // a date whose day response waits for release()
  release: null,
  calls: [],
  nextId: 100,
}));

vi.mock("axios", () => {
  const dayFor = (date) => {
    if (!api.days[date]) api.days[date] = { day: { id: api.nextId++, date, budget: 12, budgetEdited: false }, entries: [] };
    return api.days[date];
  };
  const byId = (id) => Object.values(api.days).find((d) => String(d.day.id) === String(id));
  return {
    default: {
      get: vi.fn(async (url) => {
        api.calls.push(["GET", url]);
        if (url.includes("/activities")) return { data: { activities: api.activities } };
        if (url.includes("/spoons/day?")) {
          if (api.failDay) throw new Error("network down");
          const date = decodeURIComponent(url.split("date=")[1]);
          const d = dayFor(date);
          // copies, as a real response would be: the page must never share the server's arrays
          const body = { data: { day: { ...d.day }, entries: d.entries.map((e) => ({ ...e })), baseline: 12 } };
          if (api.hold === date) return new Promise((resolve) => { api.release = () => resolve(body); });
          return body;
        }
        if (url.includes("/spoons/week")) return { data: { days: api.weekDays } };
        if (url.includes("/spoons/month")) return { data: { days: [] } };
        return { data: {} };
      }),
      put: vi.fn(async (url, body) => {
        api.calls.push(["PUT", url, body]);
        if (url.endsWith("/reflection")) {
          if (api.failPut) throw new Error("network down");
          const d = byId(url.split("/day/")[1].split("/")[0]);
          // the server's own rule: null clears the note; no note key keeps it
          if (body.reflection === null) Object.assign(d.day, { reflection: null, reflectionNote: null });
          else if ("reflectionNote" in body) Object.assign(d.day, body);
          else d.day.reflection = body.reflection;
          return { data: { day: { ...d.day } } };
        }
        if (url.includes("/entries/")) {
          const id = Number(url.split("/entries/")[1]);
          for (const d of Object.values(api.days)) {
            const e = d.entries.find((x) => x.id === id);
            if (e) { Object.assign(e, body); return { data: { entry: { ...e } } }; }
          }
        }
        return { data: {} };
      }),
      post: vi.fn(async (url, body) => {
        api.calls.push(["POST", url, body]);
        if (url.includes("/entries")) {
          const d = byId(url.split("/day/")[1].split("/")[0]);
          const entry = { id: api.nextId++, completed: false, position: d.entries.length, ...body };
          d.entries.push(entry);
          return { data: { entry: { ...entry } } };
        }
        if (url.endsWith("/activities")) return { data: { activity: { id: api.nextId++, pinned: false, ...body } } };
        return { data: {} };
      }),
      delete: vi.fn(async (url) => {
        api.calls.push(["DELETE", url]);
        const id = Number(url.split("/entries/")[1]);
        for (const d of Object.values(api.days)) d.entries = d.entries.filter((e) => e.id !== id);
        return { data: {} };
      }),
    },
  };
});
vi.mock("../hooks/useAuth", () => ({ useAuth: () => ({ token: "t", user: { id: 1, username: "Megan" }, logout: vi.fn() }) }));
vi.mock("../lib/analytics", () => ({ track: vi.fn() }));

const TODAY = "2026-10-09"; // a Friday
const YESTERDAY = "2026-10-08";
const SHOWER = { id: 1, name: "Shower", cost: 2, completed: false, position: 0 };
const writes = () => api.calls.filter(([m]) => m !== "GET");
const entryPosts = () => api.calls.filter(([m, u]) => m === "POST" && u.includes("/entries"));

function seed(date, day = {}, entries = [SHOWER]) {
  api.days[date] = {
    day: { id: date === TODAY ? 7 : api.nextId++, date, budget: 12, budgetEdited: false, ...day },
    entries: entries.map((e) => ({ ...e })),
  };
}

async function open(at) {
  vi.setSystemTime(new Date(at)); // local time, in the pinned zone
  const user = userEvent.setup();
  render(<MemoryRouter><SpoonCenterPage /></MemoryRouter>);
  // the page has loaded once the week strip shows this week
  await screen.findByText("Oct 4 – 10");
  return user;
}
const cell = (date) =>
  screen.getByRole("button", {
    name: new RegExp("^" + new Date(date + "T12:00:00").toLocaleDateString("en-US",
      { weekday: "long", month: "long", day: "numeric", year: "numeric" })),
  });
// the reflection's answers: toggle buttons in a group named by the question
const answer = (name) => screen.getByRole("button", { name });
const chosen = () => ["Lighter than planned", "About right", "Heavier than planned"]
  .filter((n) => screen.queryByRole("button", { name: n })?.getAttribute("aria-pressed") === "true");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] }); // only the clock; timers stay real
  Object.assign(api, { days: {}, weekDays: [], activities: [], failPut: false, failDay: false, hold: null, release: null, calls: [], nextId: 100 });
  track.mockClear();
  try { localStorage.clear(); } catch { /* not available */ }
});
afterEach(() => vi.useRealTimers());

// ── when the card is offered ────────────────────────────────────────────────
describe("the end-of-day reflection is offered", () => {
  it("not in the morning: nobody can say yet how the day went", async () => {
    seed(TODAY);
    await open("2026-10-09T09:00:00");
    await screen.findByText("Shower");
    expect(screen.queryByText("How did today actually go?")).toBeNull();
  });

  it("from 17:00 today, with three unchosen answers", async () => {
    seed(TODAY);
    await open("2026-10-09T18:00:00");
    const group = await screen.findByRole("group", { name: "How did today actually go?" });
    expect(screen.getByText("One tap is enough. Only you see this.")).toBeTruthy();
    expect(within(group).getAllByRole("button").map((r) => r.textContent))
      .toEqual(["Lighter than planned", "About right", "Heavier than planned"]);
    expect(chosen()).toEqual([]);
    expect(screen.queryByText("Add a note")).toBeNull();
  });

  it("in the morning too, once already answered", async () => {
    seed(TODAY, { reflection: "about_right" });
    await open("2026-10-09T09:00:00");
    await screen.findByRole("group", { name: "How did today actually go?" });
    expect(chosen()).toEqual(["About right"]);
    expect(screen.getByText("Add a note")).toBeTruthy();
  });

  it("for a past day only if something was planned", async () => {
    seed(TODAY);
    seed(YESTERDAY, {}, []);
    const user = await open("2026-10-09T18:00:00");
    await user.click(cell(YESTERDAY));
    await screen.findByRole("heading", { name: "What Thursday held" });
    expect(screen.queryByRole("group", { name: /actually go/ })).toBeNull();
  });

  it("for a past day with a plan, worded for that day", async () => {
    seed(TODAY);
    seed(YESTERDAY);
    const user = await open("2026-10-09T09:00:00");
    await user.click(cell(YESTERDAY));
    expect(await screen.findByRole("group", { name: "How did this day actually go?" })).toBeTruthy();
  });

  it("never for a future day, even with a plan, even in the evening", async () => {
    seed(TODAY);
    seed("2026-10-10");
    const user = await open("2026-10-09T20:00:00");
    await user.click(cell("2026-10-10"));
    await screen.findByRole("heading", { name: "Plan for Saturday" });
    expect(screen.queryByRole("group", { name: /actually go/ })).toBeNull();
  });
});

// ── answering ───────────────────────────────────────────────────────────────
describe("answering", () => {
  it("saves one tap as the answer alone, so an existing note survives; the chosen one tapped again clears it", async () => {
    seed(TODAY);
    const user = await open("2026-10-09T20:00:00");
    await screen.findByRole("group", { name: "How did today actually go?" });

    await user.click(answer("Heavier than planned"));
    await waitFor(() => expect(chosen()).toEqual(["Heavier than planned"]));
    expect(writes()).toEqual([["PUT", "http://api.test/api/spoons/day/7/reflection", { reflection: "heavier" }]]);

    await user.click(answer("About right"));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[1][2]).toEqual({ reflection: "about_right" });

    // no note to lose, so the chosen answer tapped again clears at once
    await user.click(answer("About right"));
    await waitFor(() => expect(writes()).toHaveLength(3));
    expect(writes()[2][2]).toEqual({ reflection: null });
    await waitFor(() => expect(chosen()).toEqual([]));
  });

  it("puts the old answer back, and says so where it happened, when saving fails", async () => {
    seed(TODAY, { reflection: "lighter" });
    api.failPut = true;
    const user = await open("2026-10-09T20:00:00");
    await screen.findByRole("group", { name: "How did today actually go?" });
    vi.spyOn(console, "error").mockImplementation(() => {});

    await user.click(answer("Heavier than planned"));
    const line = await screen.findByRole("alert");
    expect(line.textContent).toMatch(/Couldn.t save that/);
    expect(chosen()).toEqual(["Lighter than planned"]);
    expect(line.style.color).toBe("var(--c-caution)"); // never red
  });

  it("saves a note trimmed, alongside the answer", async () => {
    seed(TODAY, { reflection: "heavier" });
    const user = await open("2026-10-09T20:00:00");
    await user.click(await screen.findByText("Add a note"));

    const sheet = screen.getByRole("dialog", { name: "Note" });
    const box = within(sheet).getByLabelText("Note (optional)");
    expect(box.getAttribute("maxlength")).toBe("280");
    await user.type(box, "  Walked too far.  ");
    await user.click(within(sheet).getByRole("button", { name: "Save" }));

    await screen.findByText("Walked too far.");
    expect(writes().at(-1)[2]).toEqual({ reflection: "heavier", reflectionNote: "Walked too far." });
    expect(screen.getByText("Edit note")).toBeTruthy();
  });

  it("stores an emptied note as nothing, not a blank", async () => {
    seed(TODAY, { reflection: "heavier", reflectionNote: "Old words." });
    const user = await open("2026-10-09T20:00:00");
    await user.click(await screen.findByText("Edit note"));
    const box = screen.getByLabelText("Note (optional)");
    expect(box.value).toBe("Old words.");
    await user.clear(box);
    await user.type(box, "   ");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(writes().at(-1)[2]).toEqual({ reflection: "heavier", reflectionNote: null }));
    expect(await screen.findByText("Add a note")).toBeTruthy();
  });

  it("Remove note takes the note away and keeps the answer", async () => {
    seed(TODAY, { reflection: "heavier", reflectionNote: "Old words." });
    const user = await open("2026-10-09T20:00:00");
    await user.click(await screen.findByText("Edit note"));
    await user.click(screen.getByRole("button", { name: "Remove note" }));
    await waitFor(() => expect(writes().at(-1)[2]).toEqual({ reflection: "heavier", reflectionNote: null }));
    await waitFor(() => expect(screen.queryByText("Old words.")).toBeNull());
    expect(chosen()).toEqual(["Heavier than planned"]);
  });

  it("a failed note save says so in the sheet and keeps it open", async () => {
    seed(TODAY, { reflection: "heavier" });
    const user = await open("2026-10-09T20:00:00");
    vi.spyOn(console, "error").mockImplementation(() => {});
    await user.click(await screen.findByText("Add a note"));
    api.failPut = true;
    const sheet = screen.getByRole("dialog", { name: "Note" });
    await user.type(within(sheet).getByLabelText("Note (optional)"), "Something");
    await user.click(within(sheet).getByRole("button", { name: "Save" }));
    expect((await within(sheet).findByRole("alert")).textContent).toMatch(/Couldn.t save that/);
    expect(screen.getByRole("dialog", { name: "Note" })).toBeTruthy();
  });

  it("shows the counter only near the limit", async () => {
    seed(TODAY, { reflection: "about_right" });
    const user = await open("2026-10-09T20:00:00");
    await user.click(await screen.findByText("Add a note"));
    const box = screen.getByLabelText("Note (optional)");
    box.focus();
    await user.paste("a".repeat(239));
    expect(screen.queryByText("239/280")).toBeNull();
    await user.paste("a");
    expect(screen.getByText("240/280")).toBeTruthy();
  });

  it("asks before clearing an answer that has a note, and Keep keeps it", async () => {
    seed(TODAY, { reflection: "heavier", reflectionNote: "Something I wrote." });
    const user = await open("2026-10-09T20:00:00");
    await screen.findByText("Something I wrote.");
    await user.click(answer("Heavier than planned"));

    const dialog = screen.getByRole("alertdialog", { name: "Clear this reflection?" });
    expect(within(dialog).getByText("Your note for this day will be removed too.")).toBeTruthy();
    expect(writes()).toEqual([]);
    await user.click(within(dialog).getByRole("button", { name: "Keep" }));
    expect(writes()).toEqual([]);
    expect(screen.getByText("Something I wrote.")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

    await user.click(answer("Heavier than planned"));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(writes().at(-1)[2]).toEqual({ reflection: null }));
    await waitFor(() => expect(screen.queryByText("Something I wrote.")).toBeNull());
    expect(chosen()).toEqual([]);
  });

  it("clears at once when there is no note to lose", async () => {
    seed(TODAY, { reflection: "lighter" });
    const user = await open("2026-10-09T20:00:00");
    await screen.findByRole("group", { name: "How did today actually go?" });
    await user.click(answer("Lighter than planned"));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await waitFor(() => expect(writes().at(-1)[2]).toEqual({ reflection: null }));
  });
});

// ── the week strip ──────────────────────────────────────────────────────────
describe("the week strip", () => {
  it("names every day with what was planned and how it felt", async () => {
    seed(TODAY);
    api.weekDays = [
      { date: "2026-10-04", budget: 12, spent: 6, planned: 3, completed: 3, reflection: "lighter", hasNote: false },
      { date: "2026-10-05", budget: 12, spent: 14, planned: 5, completed: 4, reflection: "heavier", hasNote: true },
      { date: "2026-10-07", budget: 12, spent: 1, planned: 1, completed: 0, reflection: null, hasNote: false },
    ];
    await open("2026-10-09T20:00:00");
    await waitFor(() => expect(cell("2026-10-04").getAttribute("aria-label"))
      .toBe("Sunday, October 4, 2026: 6 of 12 spoons used. You noted it felt lighter than planned"));
    // an unplanned day says so — never "0 of 12"
    expect(cell("2026-10-06").getAttribute("aria-label")).toBe("Tuesday, October 6, 2026: nothing planned");
    expect(cell("2026-10-07").getAttribute("aria-label")).toBe("Wednesday, October 7, 2026: 1 of 12 spoons used");
    // the legend is gone; one line explains the only mark that needs it
    expect(screen.getByText("A dot means you noted how the day felt.")).toBeTruthy();
    expect(screen.queryByText("Reflected")).toBeNull();
  });

  it("each cell is one button with the weekday, date and spent-of-budget, and the selected one is pressed", async () => {
    seed(TODAY, {}, [{ ...SHOWER, cost: 7 }]);
    await open("2026-10-09T20:00:00");
    const today = await waitFor(() => {
      const el = cell(TODAY);
      expect(el.getAttribute("aria-label")).toBe("Friday, October 9, 2026: 7 of 12 spoons used");
      return el;
    });
    expect(today.getAttribute("aria-pressed")).toBe("true");
    expect(cell(YESTERDAY).getAttribute("aria-pressed")).toBe("false");
  });

  it("pages by week without writing anything", async () => {
    seed(TODAY);
    const user = await open("2026-10-09T20:00:00");

    await user.click(screen.getByRole("button", { name: "Next week" }));
    await user.click(screen.getByRole("button", { name: "Next week" }));
    expect(await screen.findByText("Oct 18 – 24")).toBeTruthy();
    await user.click(await screen.findByRole("button", { name: /^This week.*Show it$/ }));
    expect(await screen.findByText("Oct 4 – 10")).toBeTruthy();

    for (let i = 0; i < 5; i++) await user.click(screen.getByRole("button", { name: "Previous week" }));
    expect(await screen.findByText("Aug 30 – Sep 5")).toBeTruthy();
    expect(writes()).toEqual([]); // browsing must never create days
  });

  it("labels weeks that cross a month and a year", async () => {
    seed(TODAY);
    const user = await open("2026-10-09T20:00:00");
    await user.click(screen.getByRole("button", { name: "Previous week" }));
    expect(await screen.findByText("Sep 27 – Oct 3")).toBeTruthy();
    for (let i = 0; i < 13; i++) await user.click(screen.getByRole("button", { name: "Next week" }));
    expect(await screen.findByText("Dec 27 – Jan 2")).toBeTruthy();
  });

  it("a day picked in the month follows into the week strip, across a week boundary", async () => {
    seed(TODAY);
    const user = await open("2026-10-09T20:00:00");
    await user.click(screen.getByRole("button", { name: "Month" }));
    expect(await screen.findByText("October 2026")).toBeTruthy();
    await user.click(cell("2026-10-11")); // the Sunday after: next week
    expect(await screen.findByRole("heading", { name: "Plan for Sunday" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Week" }));
    expect(await screen.findByText("Oct 11 – 17")).toBeTruthy();
    expect(cell("2026-10-11").getAttribute("aria-pressed")).toBe("true");
  });

  it("defaults to Week, switches to Month, and keeps the viewed day", async () => {
    seed(TODAY);
    seed(YESTERDAY);
    const user = await open("2026-10-09T20:00:00");
    expect(screen.getByRole("group", { name: "View" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Week" }).getAttribute("aria-pressed")).toBe("true");

    await user.click(cell(YESTERDAY));
    await screen.findByRole("heading", { name: "What Thursday held" });
    await user.click(screen.getByRole("button", { name: "Month" }));
    expect(await screen.findByText("October 2026")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "What Thursday held" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Week" }));
    expect(await screen.findByText("Oct 4 – 10")).toBeTruthy();
  });

  it("remembers Week or Month between visits, and has no collapse", async () => {
    seed(TODAY);
    const user = await open("2026-10-09T20:00:00");
    expect(screen.queryByRole("button", { name: /calendar$/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Month" }));
    expect(await screen.findByText("October 2026")).toBeTruthy();
    cleanup();
    render(<MemoryRouter><SpoonCenterPage /></MemoryRouter>);
    expect(await screen.findByText("October 2026")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Month" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("the This week row brings the week view back", async () => {
    seed(TODAY);
    const user = await open("2026-10-09T20:00:00");
    await user.click(screen.getByRole("button", { name: "Month" }));
    expect(await screen.findByText("October 2026")).toBeTruthy();
    await user.click(await screen.findByRole("button", { name: /^This week.*Show it$/ }));
    expect(await screen.findByText("Oct 4 – 10")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Week" }).getAttribute("aria-pressed")).toBe("true");
  });
});

// ── the budget ──────────────────────────────────────────────────────────────
describe("the budget card", () => {
  const usesWarningColour = () =>
    [...document.querySelectorAll("[style]")].some((el) => /--c-(caution|destructive)/.test(el.getAttribute("style")));

  it("reads spent of budget and what is left today", async () => {
    seed(TODAY, {}, [{ ...SHOWER, cost: 7 }]);
    await open("2026-10-09T10:00:00");
    expect(await screen.findByText("of 12 spoons used")).toBeTruthy();
    const card = document.querySelector('[data-tip="spoons.ring"]');
    expect(within(card).getByText("7")).toBeTruthy();
    expect(screen.getByText("5 left for the rest of today.")).toBeTruthy();
    expect(screen.getByRole("img", { name: "5 left for the rest of today." })).toBeTruthy();
  });

  it("over budget, the numbers say so and nothing turns a warning colour", async () => {
    seed(TODAY, {}, [{ ...SHOWER, cost: 13 }]);
    await open("2026-10-09T10:00:00");
    expect(await screen.findByText("You used 13 of 12.")).toBeTruthy();
    expect(screen.getByText(/That's a fuller day than usual/)).toBeTruthy();
    expect(usesWarningColour()).toBe(false);
  });

  it("a future day is planned, with what is left to plan", async () => {
    seed(TODAY);
    seed("2026-10-10", {}, [{ ...SHOWER, id: 2, cost: 4 }]);
    const user = await open("2026-10-09T10:00:00");
    await user.click(cell("2026-10-10"));
    expect(await screen.findByText("of 12 spoons planned")).toBeTruthy();
    expect(screen.getByText("8 left to plan.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Plan for Saturday" })).toBeTruthy();
  });

  it("a past day speaks in the past tense", async () => {
    seed(TODAY);
    seed(YESTERDAY, {}, [{ ...SHOWER, id: 3, cost: 5 }]);
    const user = await open("2026-10-09T10:00:00");
    await user.click(cell(YESTERDAY));
    expect(await screen.findByText("You used 5 of 12.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "What Thursday held" })).toBeTruthy();
  });
});

// ── the day's plan ──────────────────────────────────────────────────────────
describe("the day's plan", () => {
  it("is a list of checkboxes named by the activity and whether it is done", async () => {
    seed(TODAY);
    const user = await open("2026-10-09T10:00:00");
    const box = await screen.findByRole("checkbox", { name: "Shower, not done" });
    expect(box.checked).toBe(false);
    await user.click(box);
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Shower, done" }).checked).toBe(true));
    expect(writes()).toEqual([["PUT", "http://api.test/api/spoons/entries/1", { completed: true }]]);
  });

  it("the entry sheet changes a cost, and removes the entry through the confirm dialog", async () => {
    seed(TODAY);
    const user = await open("2026-10-09T10:00:00");
    await user.click(await screen.findByRole("button", { name: "Shower, 2 spoons. Change" }));
    let sheet = screen.getByRole("dialog", { name: "Shower" });
    const cost = within(sheet).getByLabelText("Spoons");
    await user.clear(cost);
    await user.type(cost, "3");
    await user.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(writes().at(-1)).toEqual(["PUT", "http://api.test/api/spoons/entries/1", { cost: 3 }]));
    expect(await screen.findByText("3 spoons")).toBeTruthy();
    expect(screen.getByText("9 left for the rest of today.")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Shower, 3 spoons. Change" }));
    sheet = screen.getByRole("dialog", { name: "Shower" });
    await user.click(within(sheet).getByRole("button", { name: "Remove from this day" }));
    const confirm = screen.getByRole("alertdialog", { name: "Remove Shower from this day?" });
    await user.click(within(confirm).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(writes().at(-1)).toEqual(["DELETE", "http://api.test/api/spoons/entries/1"]));
    expect(await screen.findByText("No activities planned yet — add the first one for your day.")).toBeTruthy();
  });

  it("an empty day explains itself and offers Add an activity", async () => {
    seed(TODAY, {}, []);
    await open("2026-10-09T10:00:00");
    expect(await screen.findByText("No activities planned yet — add the first one for your day.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add an activity" })).toBeTruthy();
  });

  it("two fast presses on an activity add it once, and planning is tracked once", async () => {
    seed(TODAY, {}, []);
    api.activities = [{ id: 50, name: "Groceries", cost: 4, pinned: false }];
    const user = await open("2026-10-09T10:00:00");
    await user.click(await screen.findByRole("button", { name: "Add an activity" }));
    const sheet = screen.getByRole("dialog", { name: "Add an activity" });
    await user.dblClick(within(sheet).getByRole("button", { name: "Add Groceries, 4 spoons" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Add an activity" })).toBeNull());
    expect(entryPosts()).toHaveLength(1);
    expect(await screen.findByRole("checkbox", { name: "Groceries, not done" })).toBeTruthy();
    expect(track).toHaveBeenCalledWith("spoon_day_planned");
    expect(track).toHaveBeenCalledTimes(1);

    // a second activity on a day already planned is not a new plan
    api.activities = [{ id: 51, name: "Shower", cost: 2, pinned: false }];
    await user.click(screen.getByRole("button", { name: "Add" }));
    const again = screen.getByRole("dialog", { name: "Add an activity" });
    await user.type(within(again).getByLabelText("Spoon cost"), "2");
    await user.type(within(again).getByLabelText("Search or name an activity"), "Stretch");
    await user.click(within(again).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(entryPosts()).toHaveLength(2));
    expect(track).toHaveBeenCalledTimes(1);
  });
});

// ── loading ─────────────────────────────────────────────────────────────────
describe("loading a day", () => {
  it("a failed load offers Try again, and trying again recovers", async () => {
    seed(TODAY);
    api.failDay = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
    const user = await open("2026-10-09T10:00:00");
    expect(await screen.findByText("We couldn't load your spoons. Check your connection and try again.")).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
    api.failDay = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("checkbox", { name: "Shower, not done" })).toBeTruthy();
  });

  it("switching days quickly shows the last-requested day's plan", async () => {
    seed(TODAY);
    seed(YESTERDAY, {}, [{ id: 8, name: "Yesterday's walk", cost: 3, completed: false, position: 0 }]);
    seed("2026-10-07", {}, [{ id: 9, name: "Wednesday's swim", cost: 4, completed: false, position: 0 }]);
    const user = await open("2026-10-09T10:00:00");
    await screen.findByText("Shower");
    api.hold = YESTERDAY; // yesterday's answer arrives last
    await user.click(cell(YESTERDAY));
    await user.click(cell("2026-10-07"));
    expect(await screen.findByText("Wednesday's swim")).toBeTruthy();
    api.release();
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.getByText("Wednesday's swim")).toBeTruthy();
    expect(screen.queryByText("Yesterday's walk")).toBeNull();
  });
});
