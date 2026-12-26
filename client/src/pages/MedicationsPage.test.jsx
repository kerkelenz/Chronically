import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import MedicationsPage from "./MedicationsPage";

// ── a fake API: the two reads the page makes, and the writes it can make ─────
const api = vi.hoisted(() => ({ medications: [], logs: [], failLoad: false, failSave: false, nextId: 100, saved: {} }));

vi.mock("axios", () => ({
  default: {
    get: vi.fn(async (url) => {
      if (url.endsWith("/api/medications")) {
        if (api.failLoad) throw new Error("network down");
        return { data: { medications: api.medications } };
      }
      if (url.includes("/api/medications/logs?")) return { data: { logs: api.logs } };
      if (url.includes("/history")) return { data: { entries: [] } };
      return { data: {} };
    }),
    post: vi.fn(async (url, body) => {
      if (url.endsWith("/api/medications/logs")) {
        const log = { id: api.nextId++, skipReason: null, ...body, takenAt: body.takenAt ?? null };
        api.saved[log.id] = log;
        return { data: { log } };
      }
      if (url.endsWith("/api/medications")) {
        if (api.failSave) {
          const err = new Error("bad");
          err.response = { data: { error: "Something about that didn't save." } };
          throw err;
        }
        return { data: { medication: { id: api.nextId++, active: true, ...body } } };
      }
      return { data: {} };
    }),
    put: vi.fn(async (url, body) => {
      const id = Number(url.split("/api/medications/logs/")[1]);
      if (api.saved[id]) {
        api.saved[id] = { ...api.saved[id], ...body };
        return { data: { log: api.saved[id] } };
      }
      return { data: {} };
    }),
    delete: vi.fn(async () => ({ data: {} })),
  },
}));
vi.mock("../hooks/useAuth", () => ({ useAuth: () => ({ token: "t", user: { id: 1, username: "Megan" } }) }));
vi.mock("../lib/analytics", () => ({ track: vi.fn() }));

const NOW = new Date("2026-10-09T12:00:00"); // local time, in the pinned zone
const TODAY = "2026-10-09";

const med = (over = {}) => ({
  id: 10, name: "Gabapentin", dosage: "300 mg", type: "pill", active: true, frequency: "daily",
  scheduledTimes: ["11:30", "11:45"], createdAt: "2026-01-01T00:00:00Z", startDate: null,
  unitsPerDose: 1, supply: null, ...over,
});

async function open() {
  const utils = render(<MemoryRouter><MedicationsPage /></MemoryRouter>);
  await vi.waitFor(() => expect(axios.get).toHaveBeenCalled());
  await act(async () => {});
  return utils;
}
const dueCard = () => screen.queryByText(/^(Due now|Earlier today)$/)?.parentElement ?? null;
const logPosts = () => axios.post.mock.calls.filter(([url]) => url.endsWith("/api/medications/logs"));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  Object.assign(api, { medications: [], logs: [], failLoad: false, failSave: false, nextId: 100, saved: {} });
  axios.get.mockClear();
  axios.post.mockClear();
  axios.put.mockClear();
  axios.delete.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("Medications: the due-now card", () => {
  it("shows the first unanswered due dose; Taken logs it once and the card moves on, then goes", async () => {
    api.medications = [med()];
    await open();
    const card = dueCard();
    expect(within(card).getByText("Due now")).toBeTruthy();
    expect(within(card).getByRole("heading", { name: "Gabapentin 300 mg" })).toBeTruthy();
    expect(within(card).getByText("1 pill, scheduled for 11:30 AM")).toBeTruthy();

    await userEvent.click(within(card).getByRole("button", { name: "Taken" }));
    await vi.waitFor(() => expect(logPosts()).toHaveLength(1));
    // the endpoint Today's Take calls, through the same module
    expect(logPosts()[0][0]).toBe("http://api.test/api/medications/logs");
    expect(logPosts()[0][1]).toMatchObject({ medicationId: 10, date: TODAY, scheduledTime: "11:30", status: "taken" });
    expect(await screen.findByText("1 pill, scheduled for 11:45 AM")).toBeTruthy();

    await userEvent.click(within(dueCard()).getByRole("button", { name: "Taken" }));
    await vi.waitFor(() => expect(logPosts()).toHaveLength(2));
    await vi.waitFor(() => expect(dueCard()).toBeNull());
    expect(screen.getByText("All logged for today")).toBeTruthy();
  });

  it("a dose past its hour reads Earlier today", async () => {
    api.medications = [med({ scheduledTimes: ["10:00"] })]; // two hours ago at noon
    await open();
    expect(within(dueCard()).getByText("Earlier today")).toBeTruthy();
  });

  it("four hours past its time, an unanswered dose leaves the card and reads Not logged", async () => {
    api.medications = [med({ scheduledTimes: ["08:00"] })]; // four hours ago at noon
    await open();
    expect(await screen.findByText("Not logged")).toBeTruthy();
    expect(screen.queryByText("Earlier today")).toBeNull();
    expect(screen.queryByText("Due now")).toBeNull();
  });

  it("Skip records the skip at once, with no reason, in one request", async () => {
    api.medications = [med()];
    await open();
    await userEvent.click(within(dueCard()).getByRole("button", { name: "Skip" }));
    await vi.waitFor(() => expect(logPosts()).toHaveLength(1));
    const [, body] = logPosts()[0];
    expect(body).toMatchObject({ medicationId: 10, scheduledTime: "11:30", status: "skipped" });
    expect(body.skipReason).toBeUndefined();
    // no sheet asks why; the row just says so, and offers a reason for later
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByRole("button", { name: "Gabapentin 300 mg, 11:30 AM, skipped. Add a reason" })).toBeTruthy();
  });
});

describe("Medications: a skipped dose", () => {
  async function skipFirst() {
    api.medications = [med()];
    await open();
    await userEvent.click(within(dueCard()).getByRole("button", { name: "Skip" }));
    return screen.findByRole("button", { name: "Gabapentin 300 mg, 11:30 AM, skipped. Add a reason" });
  }
  const reasonPuts = () => axios.put.mock.calls.filter(([url]) => url.includes("/api/medications/logs/"));

  it("a reason can be added afterwards, then changed, then cleared", async () => {
    await userEvent.click(await skipFirst());
    let sheet = screen.getByRole("dialog", { name: "Skipped dose" });
    expect(within(sheet).getByRole("group", { name: "Reason (optional)" })).toBeTruthy();
    await userEvent.click(within(sheet).getByRole("radio", { name: "Forgot" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(reasonPuts()).toHaveLength(1));
    expect(reasonPuts()[0][1]).toEqual({ skipReason: "Forgot" });

    // the row names the reason, and the sheet opens on it
    await userEvent.click(await screen.findByRole("button", { name: "Gabapentin 300 mg, 11:30 AM, skipped, forgot. Change" }));
    sheet = screen.getByRole("dialog", { name: "Skipped dose" });
    expect(within(sheet).getByRole("radio", { name: "Forgot" }).checked).toBe(true);
    await userEvent.click(within(sheet).getByRole("radio", { name: "Side effects" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(reasonPuts()).toHaveLength(2));
    expect(reasonPuts()[1][1]).toEqual({ skipReason: "Side effects" });

    // choosing the chosen reason again clears it
    await userEvent.click(await screen.findByRole("button", { name: "Gabapentin 300 mg, 11:30 AM, skipped, side effects. Change" }));
    sheet = screen.getByRole("dialog", { name: "Skipped dose" });
    await userEvent.click(within(sheet).getByRole("radio", { name: "Side effects" }));
    await userEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(reasonPuts()).toHaveLength(3));
    expect(reasonPuts()[2][1]).toEqual({ skipReason: null });
    expect(await screen.findByRole("button", { name: "Gabapentin 300 mg, 11:30 AM, skipped. Add a reason" })).toBeTruthy();
  });

  it("Undo skip confirms, then removes the skip", async () => {
    await userEvent.click(await skipFirst());
    const sheet = screen.getByRole("dialog", { name: "Skipped dose" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Undo skip" }));
    // the same confirm a taken dose's undo uses; nothing is removed until it is answered
    const confirm = await screen.findByRole("alertdialog", { name: "Undo this dose?" });
    expect(axios.delete).not.toHaveBeenCalled();
    await userEvent.click(within(confirm).getByRole("button", { name: "Undo" }));
    await vi.waitFor(() => expect(axios.delete).toHaveBeenCalledTimes(1));
    expect(axios.delete.mock.calls[0][0]).toMatch(/\/api\/medications\/logs\/100$/);
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: /skipped/ })).toBeNull());
  });
});

describe("Medications: the Today list", () => {
  it("a dose past its time with nothing logged reads Not logged, in ink2 — no warning colour", async () => {
    api.medications = [med({ scheduledTimes: ["08:00", "16:00"] })];
    await open();
    const notLogged = screen.getByText("Not logged");
    expect(notLogged.style.color).toBe("var(--c-ink2)");
    expect(screen.getByRole("button", { name: "Gabapentin 300 mg, 8:00 AM, not logged" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Gabapentin 300 mg, 4:00 PM, later" })).toBeTruthy();
  });

  it("a taken dose names its time, and tapping it offers Undo", async () => {
    api.medications = [med({ scheduledTimes: ["08:00"] })];
    api.logs = [{ id: 1, medicationId: 10, date: TODAY, scheduledTime: "08:00", status: "taken", takenAt: "2026-10-09T08:04:00" }];
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Gabapentin 300 mg, 8:00 AM, taken at 8:04 AM" }));
    const confirm = screen.getByRole("alertdialog", { name: "Undo this dose?" });
    await userEvent.click(within(confirm).getByRole("button", { name: "Undo" }));
    await vi.waitFor(() => expect(axios.delete).toHaveBeenCalledWith("http://api.test/api/medications/logs/1", expect.anything()));
  });
});

describe("Medications: your medications", () => {
  it("a low-supply sublabel uses caution; an ordinary one uses ink2", async () => {
    api.medications = [
      med({ id: 10, supply: { remaining: 4, daysLeft: 2, low: true } }),
      med({ id: 11, name: "Vitamin D", dosage: null, supply: { remaining: 60, daysLeft: 30, low: false } }),
    ];
    await open();
    expect(screen.getByText(/Running low · 4 left/).style.color).toBe("var(--c-caution)");
    expect(screen.getByText(/60 left · about 30 days/).style.color).toBe("var(--c-ink2)");
  });

  it("a row opens the medication's detail: Edit, History, Pause, and Refill only with supply tracked", async () => {
    api.medications = [med({ id: 10 }), med({ id: 11, name: "Vitamin D", dosage: null, supply: { remaining: 60, daysLeft: 30, low: false } })];
    const { container } = await open();
    const cabinet = container.querySelector('[data-tip="meds.cabinet"]');

    await userEvent.click(within(cabinet).getByRole("button", { name: /^Gabapentin 300 mg/ }));
    let sheet = screen.getByRole("dialog", { name: "Gabapentin" });
    for (const name of ["Edit", "History", "Pause"]) expect(within(sheet).getByRole("button", { name })).toBeTruthy();
    expect(within(sheet).queryByRole("button", { name: "Refill" })).toBeNull();
    expect(within(sheet).getByRole("img", { name: /^Last 7 days: taken \d+, skipped \d+, not logged \d+$/ })).toBeTruthy();
    await userEvent.click(within(sheet).getByRole("button", { name: "Close" }));

    await userEvent.click(within(cabinet).getByRole("button", { name: /^Vitamin D/ }));
    sheet = screen.getByRole("dialog", { name: "Vitamin D" });
    expect(within(sheet).getByRole("button", { name: "Refill" })).toBeTruthy();
  });
});

describe("Medications: the add sheet", () => {
  it("As needed hides Schedule and Times and explains itself", async () => {
    api.medications = [med()];
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Add a medication" }));
    const sheet = screen.getByRole("dialog", { name: "Add medication" });
    expect(within(sheet).getByRole("group", { name: "Schedule" })).toBeTruthy();
    expect(within(sheet).getByText("Times")).toBeTruthy();
    await userEvent.click(within(sheet).getByRole("button", { name: "As needed" }));
    expect(within(sheet).queryByRole("group", { name: "Schedule" })).toBeNull();
    expect(within(sheet).queryByText("Times")).toBeNull();
    expect(within(sheet).getByText(/^No schedule and no reminders\./)).toBeTruthy();
  });

  it("the refill reminder saves its days, and null when it is switched off", async () => {
    api.medications = [med()];
    await open();
    const medPosts = () => axios.post.mock.calls.filter(([url]) => url.endsWith("/api/medications"));

    const fill = async (sheet) => {
      await userEvent.type(within(sheet).getByLabelText("Name"), "Baclofen");
      await userEvent.click(within(sheet).getByRole("switch", { name: "Track supply" }));
      await userEvent.type(within(sheet).getByLabelText(/^How many on hand/), "30");
    };

    await userEvent.click(screen.getByRole("button", { name: "Add a medication" }));
    let sheet = screen.getByRole("dialog", { name: "Add medication" });
    await fill(sheet);
    const remind = within(sheet).getByRole("switch", { name: "Remind me before I run out" });
    expect(remind.checked).toBe(true);
    expect(within(sheet).getByLabelText("Days left before reminding").value).toBe("7");
    await userEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(medPosts()).toHaveLength(1));
    expect(medPosts()[0][1].refillReminderDays).toBe(7);

    await userEvent.click(screen.getByRole("button", { name: "Add a medication" }));
    sheet = screen.getByRole("dialog", { name: "Add medication" });
    await fill(sheet);
    await userEvent.click(within(sheet).getByRole("switch", { name: "Remind me before I run out" }));
    expect(within(sheet).queryByLabelText("Days left before reminding")).toBeNull();
    await userEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(medPosts()).toHaveLength(2));
    expect(medPosts()[1][1].refillReminderDays).toBeNull();
  });

  it("a failed save shows in the sheet and keeps it open", async () => {
    api.medications = [med()];
    api.failSave = true;
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Add a medication" }));
    const sheet = screen.getByRole("dialog", { name: "Add medication" });
    await userEvent.type(within(sheet).getByLabelText("Name"), "Baclofen");
    await userEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    expect(await within(sheet).findByRole("alert")).toBeTruthy();
    expect(within(sheet).getByRole("alert").textContent).toBe("Something about that didn't save.");
    expect(screen.getByRole("dialog", { name: "Add medication" })).toBeTruthy();
  });
});

describe("Medications: loading", () => {
  it("a failed load offers Try again and shows no lists", async () => {
    api.failLoad = true;
    await open();
    expect(await screen.findByText("We couldn't load your medications. Check your connection and try again.")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Today" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Your medications" })).toBeNull();
    api.failLoad = false;
    api.medications = [med()];
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Your medications" })).toBeTruthy();
  });
});
