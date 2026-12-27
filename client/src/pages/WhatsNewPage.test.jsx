import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axios from "axios";
import App from "../App";

const api = vi.hoisted(() => ({ history: [], failHistory: false, admin: [] }));
vi.mock("axios", () => ({
  default: {
    get: vi.fn(async (url) => {
      if (url.endsWith("/api/announcements/history")) {
        if (api.failHistory) throw new Error("offline");
        return { data: { announcements: api.history } };
      }
      if (url.endsWith("/api/admin/announcements")) return { data: { announcements: api.admin } };
      return { data: {} };
    }),
    put: vi.fn(async () => ({ data: {} })),
    post: vi.fn(async () => ({ data: {} })),
    delete: vi.fn(async () => ({ data: {} })),
  },
}));
const auth = vi.hoisted(() => ({ token: "t", user: { id: 1, username: "Megan", isAdmin: true }, loading: false }));
vi.mock("../hooks/useAuth", () => ({ useAuth: () => auth }));
vi.mock("../lib/analytics", () => ({ track: vi.fn() }));

const EMPTY = "No updates yet. When something in the app changes, it's noted here.";
const visit = (path) => { window.history.pushState({}, "", path); render(<App />); };

beforeEach(() => {
  Object.assign(api, { history: [], failHistory: false, admin: [] });
  for (const m of ["put", "post", "delete"]) axios[m].mockClear();
});

describe("What's new", () => {
  it("/chronicle lands on /whats-new; with no updates, the empty sentence", async () => {
    visit("/chronicle");
    expect(await screen.findByText(EMPTY)).toBeTruthy();
    expect(window.location.pathname).toBe("/whats-new");
    expect(screen.getByRole("heading", { level: 1, name: "What's new" })).toBeTruthy();
  });

  it("a failed load says so rather than claiming there is nothing, and can be tried again", async () => {
    api.failHistory = true;
    visit("/whats-new");
    expect((await screen.findByRole("alert")).textContent).toBe("We couldn't load updates. Check your connection and try again.");
    expect(screen.queryByText(EMPTY)).toBeNull();
    Object.assign(api, { failHistory: false, history: [{ id: 1, title: "A calmer look", body: "Redrawn.", publishedAt: "2026-09-12T19:00:00Z" }] });
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "A calmer look" })).toBeTruthy();
    expect(screen.getByText("12 September 2026")).toBeTruthy();
  });
});

describe("Announcements (admin)", () => {
  const LIVE = { id: 1, title: "Live one", body: "Out now.", publishedAt: "2026-01-02T19:00:00Z", expiresAt: null, readCount: 4 };
  const DRAFT = { id: 2, title: "Draft one", body: "Not yet.", publishedAt: null, expiresAt: null, readCount: 0 };

  it("writes each status out, and publishing sends what it sent before", async () => {
    api.admin = [LIVE, DRAFT];
    visit("/admin/announcements");
    expect(within(await screen.findByRole("group", { name: "Live one" })).getByText("Live")).toBeTruthy();
    expect(within(screen.getByRole("group", { name: "Draft one" })).getByText("Draft")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Unpublish Live one" }));
    expect(axios.put).toHaveBeenLastCalledWith(expect.stringMatching(/announcements\/1$/), { title: "Live one", body: "Out now.", publishedAt: null }, expect.anything());
    await waitFor(() => expect(screen.getByRole("button", { name: "Publish Draft one" }).disabled).toBe(false));
    await userEvent.click(screen.getByRole("button", { name: "Publish Draft one" }));
    expect(axios.put.mock.lastCall[1].publishedAt).toEqual(expect.any(String));
  });

  it("a new one previews as the real card and saves as a draft unless told otherwise", async () => {
    visit("/admin/announcements");
    await userEvent.click(await screen.findByRole("button", { name: "New" }));
    const sheet = within(screen.getByRole("dialog", { name: "New announcement" }));
    expect(sheet.getByText("The update will appear here.")).toBeTruthy();
    expect(sheet.getByText("What's new")).toBeTruthy();
    expect(sheet.queryByRole("button", { name: "Dismiss" })).toBeNull();
    expect(sheet.getByRole("button", { name: "Save draft" }).disabled).toBe(true);
    await userEvent.type(sheet.getByLabelText("Title"), "Hello");
    await userEvent.type(sheet.getByLabelText("Body"), "Words");
    await userEvent.click(sheet.getByRole("button", { name: "Save draft" }));
    expect(axios.post).toHaveBeenCalledWith(expect.stringMatching(/\/api\/admin\/announcements$/), { title: "Hello", body: "Words", expiresAt: null }, expect.anything());
  });

  it("deleting asks first, and a failure is said in the dialog", async () => {
    api.admin = [LIVE];
    visit("/admin/announcements");
    await userEvent.click(await screen.findByRole("button", { name: "Delete Live one" }));
    const dialog = within(screen.getByRole("alertdialog", { name: "Delete this announcement?" }));
    expect(dialog.getByText(/its 4 dismissals will be removed/)).toBeTruthy();
    axios.delete.mockRejectedValueOnce(new Error("offline"));
    await userEvent.click(dialog.getByRole("button", { name: "Delete" }));
    expect((await dialog.findByRole("alert")).textContent).toBe("Could not delete.");
  });
});
