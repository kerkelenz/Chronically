import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, within, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import axios from "axios";
import ProfilePage from "./ProfilePage";
import { setTipsToken } from "../lib/tipsStore";

const api = vi.hoisted(() => ({ tipsSeen: null, failDelete: false }));
const auth = vi.hoisted(() => ({ user: null, token: "t", logout: null, updateUser: null }));

vi.mock("axios", () => ({
  default: {
    get: vi.fn(async (url) => (url.endsWith("/api/users/tips") ? { data: { tipsSeen: api.tipsSeen } } : { data: {} })),
    put: vi.fn(async () => ({ data: {} })),
    post: vi.fn(async () => ({ data: {} })),
    delete: vi.fn(async (url) => {
      if (url.endsWith("/api/users/tips") && api.failDelete) throw new Error("network down");
      return { data: { tipsSeen: {} } };
    }),
  },
}));
vi.mock("../hooks/useAuth", () => ({
  useAuth: () => auth,
}));
vi.mock("../lib/analytics", () => ({ track: vi.fn() }));

async function open(tipsSeen) {
  api.tipsSeen = tipsSeen;
  await act(async () => { setTipsToken("t"); });
  render(<MemoryRouter><ProfilePage /></MemoryRouter>);
}

beforeEach(() => {
  api.failDelete = false;
  for (const m of ["put", "post", "delete"]) axios[m].mockClear();
  auth.user = { id: 1, username: "Megan", email: "m@x.test", celebratedMilestones: [], trackingMode: "both" };
  auth.logout = vi.fn();
  auth.updateUser = vi.fn();
});
afterEach(() => setTipsToken(null));

describe("Profile: tips row", () => {
  it("reads Show tips for an account never enrolled", async () => {
    await open(null);
    expect(screen.getByRole("button", { name: "Show tips" })).toBeTruthy();
  });

  it("reads Show tips again once any screen has been seen", async () => {
    await open({ dashboard: true });
    expect(screen.getByRole("button", { name: "Show tips again" })).toBeTruthy();
  });

  it("a tap resets tips and says when they'll appear", async () => {
    await open({ dashboard: true, trends: true });
    await userEvent.click(screen.getByRole("button", { name: "Show tips again" }));
    expect(axios.delete).toHaveBeenCalledWith(expect.stringMatching(/\/api\/users\/tips$/), expect.anything());
    expect(await screen.findByText("Tips will appear again as you meet each part of the app.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Show tips" })).toBeTruthy();
  });

  it("a failed reset says so, gently", async () => {
    api.failDelete = true;
    await open(null);
    await userEvent.click(screen.getByRole("button", { name: "Show tips" }));
    expect(await screen.findByText("Couldn't do that just now. Please try again.")).toBeTruthy();
  });

  it("Replay the welcome opens it again, without re-enrolling anything", async () => {
    await open({ dashboard: true });
    await userEvent.click(screen.getByRole("button", { name: /Replay the welcome/ }));
    expect(screen.getByRole("dialog", { name: "Welcome to Chronically" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Welcome to Chronically" })).toBeNull();
    expect(axios.put).not.toHaveBeenCalledWith(expect.stringMatching(/\/api\/users\/welcome$/), expect.anything(), expect.anything());
  });
});

const button = (name) => screen.getByRole("button", { name });
const press = (name) => userEvent.click(button(name));
const sw = (name) => screen.getByRole("switch", { name });
const fail = (error) => Object.assign(new Error("no"), error ? { response: { data: { error } } } : null);
const path = (p) => expect.stringMatching(new RegExp(`${p}$`));

describe("Profile: who, and the account", () => {
  it("Save changes waits for a change, and a failed save shows the message", async () => {
    await open(null);
    expect(button("Save changes").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "taken@x.test" } });
    expect(button("Save changes").disabled).toBe(false);
    axios.put.mockRejectedValueOnce(fail("That email is already in use"));
    await press("Save changes");
    expect((await screen.findByRole("alert")).textContent).toBe("That email is already in use");
    axios.put.mockRejectedValueOnce(fail());
    await press("Save changes");
    expect((await screen.findByRole("alert")).textContent).toBe("Something went wrong");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("the browser still checks the email, and Enter saves", async () => {
    await open(null);
    const email = screen.getByLabelText("Email");
    await userEvent.clear(email);
    await userEvent.type(email, "not an email{enter}");
    expect(axios.put).not.toHaveBeenCalled();
    axios.put.mockResolvedValueOnce({ data: { user: { email: "new@x.test" }, message: "Profile updated" } });
    await userEvent.clear(email);
    await userEvent.type(email, "new@x.test{enter}");
    expect(await screen.findByText("Profile updated")).toBeTruthy();
    expect(axios.put).toHaveBeenCalledTimes(1);
  });

  it("a photo that can't be removed says so on the card", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    auth.user = { ...auth.user, avatar: "data:image/jpeg;base64,x" };
    await open(null);
    axios.delete.mockRejectedValueOnce(fail());
    await press("Remove");
    expect((await screen.findByRole("alert")).textContent).toBe("Failed to remove photo. Please try again.");
    console.error.mockRestore();
  });

  it("a file that isn't a picture is refused, and says why", async () => {
    await open(null);
    fireEvent.change(screen.getByLabelText("Choose a photo"), { target: { files: [new File(["x"], "a.txt", { type: "text/plain" })] } });
    const dialog = within(await screen.findByRole("dialog", { name: "Photo error" }));
    expect(dialog.getByText("Please select an image file.")).toBeTruthy();
    await userEvent.click(dialog.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("achievements show in order, and not at all before the first", async () => {
    auth.user = { ...auth.user, celebratedMilestones: [3, 7] };
    await open(null);
    expect(screen.getByText("2 of 9 earned")).toBeTruthy();
    expect(screen.getAllByText(/^\d+ days$/).map((n) => n.textContent)).toEqual(["3 days", "7 days", "14 days", "30 days", "60 days", "90 days"]);
  });

  it("the delete dialog keeps its words; a failure shows in it and nobody is signed out", async () => {
    await open(null);
    expect(screen.queryByText("Achievements")).toBeNull();
    await press("Delete account");
    const dialog = within(screen.getByRole("alertdialog", { name: "Delete your account?" }));
    expect(dialog.getByText("This will permanently delete your account and all your check-in data. This cannot be undone.")).toBeTruthy();
    axios.delete.mockRejectedValueOnce(fail());
    await userEvent.click(dialog.getByRole("button", { name: "Delete account" }));
    expect((await dialog.findByRole("alert")).textContent).toBe("Something went wrong. Please try again.");
    expect(auth.logout).not.toHaveBeenCalled();
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await press("Sign Out");
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });
});

describe("Profile: notifications", () => {
  it("a choice that can't be saved goes back, and says so", async () => {
    await open(null);
    let reject;
    axios.put.mockImplementationOnce(() => new Promise((_, no) => { reject = no; }));
    await userEvent.click(sw("Refill reminders"));
    expect(sw("Refill reminders").checked).toBe(false);
    expect(sw("Refill reminders").getAttribute("aria-disabled")).toBe("true"); // while it saves
    await act(async () => reject(fail()));
    expect(sw("Refill reminders").checked).toBe(true);
    expect(screen.getByRole("alert").textContent).toBe("Couldn't save that. Please try again.");
  });

  it("the master switch hides the choices, which keep their order", async () => {
    await open(null);
    expect(screen.getAllByRole("switch").map((n) => n.getAttribute("aria-label"))).toEqual([
      "Notifications", "Medication reminders", "Check-in nudge", "Refill reminders", "As-needed follow-up", "Appointment reminders", "After-visit check-in",
    ]);
    axios.put.mockResolvedValueOnce({ data: { notificationPrefs: { enabled: false } } });
    await userEvent.click(sw("Notifications"));
    expect(axios.put).toHaveBeenCalledWith(path("/api/users/notification-prefs"), { enabled: false }, expect.anything());
    await waitFor(() => expect(screen.getAllByRole("switch")).toHaveLength(1));
  });
});

describe("Profile: sheets", () => {
  it("tracking focus: arrows only look, a click saves, a failure stays in the sheet", async () => {
    await open(null);
    await press("Tracking focus, Both");
    const both = screen.getByRole("radio", { name: /^Both\./ });
    expect(both.checked).toBe(true);
    vi.stubGlobal("CSS", { escape: (v) => v }); // jsdom has none; the arrow keys need it
    act(() => both.focus());
    await userEvent.keyboard("{ArrowUp}");
    vi.unstubAllGlobals();
    expect(axios.put).not.toHaveBeenCalled();
    axios.put.mockRejectedValueOnce(fail());
    await userEvent.click(screen.getByRole("radio", { name: /^My mind\. Mood and mind symptoms lead/ }));
    expect((await screen.findByRole("alert")).textContent).toBe("Couldn't save that. Please try again.");
    axios.put.mockResolvedValueOnce({ data: { trackingMode: "mental" } });
    await userEvent.click(screen.getByRole("radio", { name: /^My mind\./ }));
    expect(await screen.findByRole("button", { name: "Tracking focus, My mind" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("weather: search, choose a place, and remove it again", async () => {
    await open(null);
    await press("Weather location, not set");
    axios.post.mockResolvedValueOnce({ data: { results: [] } });
    await userEvent.type(screen.getByLabelText("City or postal code"), "Nowhere{enter}");
    expect(await screen.findByText("No places matched that. Try a nearby larger town.")).toBeTruthy();
    axios.post.mockRejectedValueOnce(fail());
    await press("Search");
    expect(await screen.findByText("Couldn't search right now. Please try again.")).toBeTruthy();
    axios.post.mockResolvedValueOnce({ data: { results: [{ name: "Torrance", admin1: "California", latitude: 1, longitude: 2 }] } });
    await press("Search");
    axios.post.mockResolvedValueOnce({ data: { weatherLocation: "Torrance, California" } });
    await userEvent.click(await screen.findByRole("button", { name: "Use Torrance, California" }));
    await userEvent.click(await screen.findByRole("button", { name: "Weather location, Torrance, California" }));
    await press("Remove weather location");
    expect(await screen.findByRole("button", { name: "Weather location, not set" })).toBeTruthy();
  });

  it("feedback: needs words, keeps them on a failure, then thanks", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await open(null);
    await press("Send feedback");
    await press("Send");
    expect(screen.getByRole("alert").textContent).toBe("Please describe the problem.");
    await press("Suggestion");
    await userEvent.type(screen.getByLabelText("Describe what happened"), "A dark mode");
    axios.post.mockRejectedValueOnce(fail());
    await press("Send");
    expect(await screen.findByText("Couldn't send just now — please try again.")).toBeTruthy();
    await press("Send");
    expect(await screen.findByText("Thank you — we've got it")).toBeTruthy();
    expect(axios.post).toHaveBeenLastCalledWith(path("/api/feedback"), { message: "A dark mode", category: "Suggestion", platform: "web" }, expect.anything());
    await press("Close");
    expect(screen.queryByRole("dialog")).toBeNull();
    console.error.mockRestore();
  });
});

it("What's new opens its page", async () => {
  api.tipsSeen = null;
  await act(async () => { setTipsToken("t"); });
  render(
    <MemoryRouter initialEntries={["/profile"]}>
      <Routes>
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/whats-new" element={<p>the page</p>} />
      </Routes>
    </MemoryRouter>,
  );
  await press("What's new");
  expect(screen.getByText("the page")).toBeTruthy();
});

it("the four profile tips have something to point at", async () => {
  await open(null);
  for (const id of ["notifications", "tracking", "chronicle", "tips"]) {
    expect(document.querySelectorAll(`[data-tip="profile.${id}"]`)).toHaveLength(1);
  }
});
