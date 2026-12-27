import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import AppointmentsPage from "./AppointmentsPage";
import { exportDoctorReport } from "../utils/exportReport";

// ── a fake API that keeps what is saved, like the server does ──────────────
const api = vi.hoisted(() => ({ appointments: [], doctors: [], puts: [], posts: [], deletes: [] }));

vi.mock("axios", () => ({
  default: {
    get: vi.fn(async (url) => {
      if (url.endsWith("/api/appointments")) return { data: { appointments: api.appointments } };
      if (url.endsWith("/api/doctors")) return { data: { doctors: api.doctors } };
      return { data: {} };
    }),
    put: vi.fn(async (url, body) => {
      api.puts.push([url, body]);
      const id = Number(url.split("/").at(-1));
      api.appointments = api.appointments.map((a) => (a.id === id ? { ...a, ...body, id } : a));
      return { data: {} };
    }),
    post: vi.fn(async (url, body) => {
      api.posts.push([url, body]);
      if (url.endsWith("/api/doctors")) api.doctors = [...api.doctors, { id: 90 + api.doctors.length, saved: true, ...body }];
      if (url.endsWith("/api/appointments")) api.appointments = [...api.appointments, { id: 50 + api.appointments.length, ...body }];
      return { data: {} };
    }),
    delete: vi.fn(async (url) => {
      api.deletes.push(url);
      const id = Number(url.split("/").at(-1));
      if (url.includes("/api/appointments/")) api.appointments = api.appointments.filter((a) => a.id !== id);
      else api.doctors = api.doctors.filter((d) => d.id !== id);
      return { data: {} };
    }),
  },
}));
vi.mock("../hooks/useAuth", () => ({
  useAuth: () => ({ token: "t", user: { id: 1, username: "Megan" }, logout: vi.fn() }),
}));
vi.mock("../utils/exportReport", () => ({ exportDoctorReport: vi.fn(async () => {}) }));

const NOW = new Date("2026-10-09T12:00:00"); // local time, in the pinned zone
const at = (s) => new Date(s).toISOString(); // local wall time → instant

const LEE_PAST = { id: 1, doctorName: "Dr. Lee", specialty: "Rheumatology", status: "completed", date: at("2026-08-30T10:00:00"), notesAfter: "Start the anti-inflammatory." };
const LEE_NEXT = { id: 2, doctorName: "dr.  LEE", specialty: "Rheumatology", status: "upcoming", date: at("2026-10-12T10:30:00"), notesBefore: "Ask about stiffness" };
const PATEL = { id: 3, doctorName: "Dr. Patel", specialty: "Primary Care", status: "upcoming", date: at("2026-10-20T09:00:00") };
const REYES = { id: 4, doctorName: "Dr. Reyes", status: "cancelled", date: at("2026-09-20T09:00:00") };

const show = () => render(<MemoryRouter><AppointmentsPage /></MemoryRouter>);
async function open() {
  show();
  await screen.findByRole("heading", { name: "More" });
}
const button = (name) => screen.getByRole("button", { name });
const press = (name) => userEvent.click(button(name));
const dialog = () => within(screen.getAllByRole("dialog").at(-1));
const lastOptions = () => exportDoctorReport.mock.calls.at(-1)[0].options;
const postsTo = (path) => api.posts.filter(([url]) => url.endsWith(path));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  api.appointments = [LEE_PAST, LEE_NEXT, PATEL, REYES];
  api.doctors = [];
  api.puts = [];
  api.posts = [];
  api.deletes = [];
  exportDoctorReport.mockClear();
  localStorage.clear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); console.error.mockRestore(); });

describe("Visit summary", () => {
  it("since the last visit with the same doctor, through today", async () => {
    await open();
    await press("Visit summary for dr. LEE");
    expect(lastOptions()).toEqual({
      from: "2026-08-30", to: "2026-10-09", heading: "Since your visit with dr.  LEE on Aug 30, 2026",
    });
  });

  it("a doctor never seen before: the last 90 days", async () => {
    await open();
    await press(/Dr\. Patel/);
    await userEvent.click(dialog().getByRole("button", { name: /^Visit summary/ }));
    expect(lastOptions()).toEqual({
      from: "2026-07-12", to: "2026-10-09", heading: "Last 90 days · for your visit with Dr. Patel",
    });
  });

  it("a completed visit ends on its own day; a cancelled one has no summary", async () => {
    await open();
    await press(/Dr\. Lee, Start the/);
    await userEvent.click(dialog().getByRole("button", { name: /^Visit summary/ }));
    expect(lastOptions()).toEqual({
      from: "2026-06-02", to: "2026-08-30", heading: "Last 90 days · for your visit with Dr. Lee",
    });
    await userEvent.click(dialog().getByRole("button", { name: "Close" }));
    await press(/Dr\. Reyes/);
    expect(dialog().getByText("Cancelled")).toBeTruthy();
    expect(dialog().queryByRole("button", { name: /^Visit summary/ })).toBeNull();
  });

  it("the plain report is unchanged: the remembered choice, no heading, once", async () => {
    await open();
    await press(/^Doctor report/);
    await press("Create report");
    expect(exportDoctorReport).toHaveBeenCalledTimes(1);
    expect(lastOptions()).toEqual({ from: "2026-09-09", to: "2026-10-09", sections: undefined });
  });

  it("a failed summary is said on the card it was asked from", async () => {
    exportDoctorReport.mockRejectedValueOnce(new Error("offline"));
    await open();
    await press("Visit summary for dr. LEE");
    expect((await screen.findByRole("alert")).textContent).toBe("Failed to prepare report. Please try again.");
  });
});

describe("saving how an appointment went", () => {
  it("a completed one keeps its status and gets no 'marks as done' line", async () => {
    api.appointments = [{ ...PATEL, status: "completed", notesAfter: null }];
    await open();
    await press("Add what happened with Dr. Patel");
    expect(screen.queryByText("Saving marks this appointment as done.")).toBeNull(); // already completed
    await press("Save");
    expect(api.puts.at(-1)[1].status).toBe("completed");
  });

  it("the outcome's first line replaces Add what happened", async () => {
    api.appointments = [{ ...PATEL, date: at("2026-10-02T09:00:00") }];
    await open();
    await press("Add what happened with Dr. Patel");
    expect(screen.getByText("Saving marks this appointment as done.")).toBeTruthy();
    await userEvent.type(screen.getByLabelText("How it went"), "Bloods look fine.{enter}Back in spring.");
    await press("Save");
    expect(await screen.findByText("Bloods look fine.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Add what happened/ })).toBeNull();
    expect(api.puts.at(-1)[1]).toMatchObject({ status: "completed", notesAfter: "Bloods look fine.\nBack in spring.", followUpDate: null });
  });

  it("a failed save stays in the sheet, with what was typed", async () => {
    await open();
    await press("Edit notes for dr. LEE");
    axios.put.mockRejectedValueOnce(new Error("offline"));
    await userEvent.type(screen.getByLabelText("What you want to bring up"), " and sleep");
    await press("Save");
    expect(await dialog().findByText("Couldn't save that. Please try again.")).toBeTruthy();
    expect(screen.getByLabelText("What you want to bring up").value).toBe("Ask about stiffness and sleep");
  });
});

describe("the page", () => {
  it("the next card is the soonest upcoming one; Prepare or Edit notes by its notes", async () => {
    await open();
    expect(button("Edit notes for dr. LEE")).toBeTruthy();
    expect(screen.getByText("Ask about stiffness")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /(Prepare|Edit notes) for Dr\. Patel/ })).toBeNull();
  });

  it("without notes the card says Prepare", async () => {
    api.appointments = [PATEL];
    await open();
    expect(button("Prepare for Dr. Patel")).toBeTruthy();
  });

  it("a cancelled row says so in words", async () => {
    await open();
    expect(within(button(/Dr\. Reyes/)).getByText("Cancelled")).toBeTruthy();
  });

  it("all five tip anchors are on the page", async () => {
    api.appointments = [LEE_NEXT, { ...LEE_PAST, notesAfter: null }];
    await open();
    for (const id of ["add", "prep", "afterVisit", "doctors", "report"]) {
      expect(document.querySelectorAll(`[data-tip="appts.${id}"]`)).toHaveLength(1);
    }
  });

  it("nothing yet: one card that adds, and More still shows", async () => {
    api.appointments = [];
    await open();
    expect(screen.getByText("No appointments yet")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Add an appointment" })).toHaveLength(2);
    expect(button(/^My doctors/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Calendar/ })).toBeNull();
  });

  it("a failed load offers Try again, and never claims there is nothing", async () => {
    axios.get.mockRejectedValueOnce(new Error("offline"));
    await open();
    expect(screen.getByText("We couldn't load your appointments. Check your connection and try again.")).toBeTruthy();
    expect(screen.queryByText("No appointments yet")).toBeNull();
    await press("Try again");
    expect(await screen.findByRole("button", { name: "Edit notes for dr. LEE" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("the calendar opens on request, names its days, and opens or adds from one", async () => {
    await open();
    expect(screen.queryByRole("button", { name: "Monday, October 12, 1 appointment" })).toBeNull();
    expect(button(/^Calendar/).getAttribute("aria-expanded")).toBe("false");
    await press(/^Calendar/);
    expect(button(/^Calendar/).getAttribute("aria-expanded")).toBe("true");
    await press("Monday, October 12, 1 appointment");
    expect(button("Tuesday, October 13, no appointments")).toBeTruthy();
    await press("Add an appointment on this day");
    expect(screen.getByLabelText("Date").value).toBe("2026-10-12");
  });
});

describe("one appointment", () => {
  it("cancel asks first, then the detail says Cancelled and offers Reopen", async () => {
    await open();
    await press(/Dr\. Patel/);
    await userEvent.click(dialog().getByRole("button", { name: "Cancel appointment" }));
    expect(screen.getByText("Mark this appointment as cancelled?")).toBeTruthy();
    expect(api.puts).toEqual([]);
    await press("Cancel it");
    await userEvent.click(await screen.findByRole("button", { name: "Reopen" }));
    await waitFor(() => expect(api.puts.map(([, b]) => b.status)).toEqual(["cancelled", "upcoming"]));
  });

  it("delete asks first; a failure keeps the sheet and says so", async () => {
    await open();
    await press(/Dr\. Patel/);
    axios.delete.mockRejectedValueOnce(new Error("offline"));
    await press("Delete this appointment");
    await press("Delete");
    expect(await screen.findByText("Couldn't delete that. Please try again.")).toBeTruthy();
    await press("Delete this appointment");
    await press("Delete");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.deletes).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Dr\. Patel/ })).toBeNull();
  });
});

describe("adding an appointment", () => {
  const SAVED = { id: 7, saved: true, name: "Dr. Okafor", specialty: "Neurology", location: "Main St Clinic" };
  const when = () => {
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-11-03" } });
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "14:30" } });
  };

  it("a saved doctor fills name, specialty and location, and isn't saved again", async () => {
    api.doctors = [SAVED];
    await open();
    await press("Add an appointment");
    await userEvent.click(screen.getByRole("radio", { name: "Dr. Okafor" }));
    when();
    await press("Save");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(postsTo("/api/appointments")[0][1]).toMatchObject({
      doctorName: "Dr. Okafor", specialty: "Neurology", location: "Main St Clinic", date: at("2026-11-03T14:30:00"), status: "upcoming",
    });
    expect(postsTo("/api/doctors")).toEqual([]);
  });

  it("someone else, with Save this doctor on, creates the doctor once", async () => {
    api.doctors = [SAVED];
    await open();
    await press("Add an appointment");
    await userEvent.click(screen.getByRole("radio", { name: "Someone else" }));
    await userEvent.type(screen.getByLabelText("Doctor name"), "Dr. Novak");
    await userEvent.type(screen.getByLabelText("Specialty"), "Cardiology");
    expect(screen.getByRole("switch", { name: "Save this doctor" }).checked).toBe(true);
    when();
    await press("Save");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(postsTo("/api/appointments")).toHaveLength(1);
    expect(postsTo("/api/doctors").map(([, b]) => b)).toEqual([{ name: "Dr. Novak", specialty: "Cardiology", location: "" }]);
    expect(button(/^My doctors/).textContent).toContain("2 saved");
  });

  it("a doctor that couldn't be saved never loses the appointment", async () => {
    await open();
    await press("Add an appointment");
    await userEvent.type(screen.getByLabelText("Doctor name"), "Dr. Novak");
    when();
    axios.post.mockImplementationOnce(axios.post.getMockImplementation()).mockRejectedValueOnce(new Error("offline"));
    await press("Save");
    expect(await screen.findByText(/^Your appointment is saved\. We couldn't add Dr\. Novak/)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(postsTo("/api/appointments")).toHaveLength(1);
  });
});

describe("My doctors", () => {
  it("lists the saved ones, edits one, and removes one after asking", async () => {
    api.doctors = [{ id: 7, saved: true, name: "Dr. Okafor", specialty: "Neurology" }, { saved: false, name: "Dr. Lee" }];
    await open();
    await press(/^My doctors/);
    expect(dialog().queryByRole("button", { name: /Dr\. Lee/ })).toBeNull();
    await userEvent.click(dialog().getByRole("button", { name: /Dr\. Okafor/ }));
    await userEvent.type(screen.getByLabelText("Specialty"), " (adult)");
    await press("Save");
    await waitFor(() => expect(api.puts).toHaveLength(1));
    expect(api.puts[0][1]).toEqual({ name: "Dr. Okafor", specialty: "Neurology (adult)", location: "" });

    await userEvent.click(await dialog().findByRole("button", { name: /Dr\. Okafor/ }));
    await press("Remove this doctor");
    expect(api.deletes).toEqual([]);
    await press("Remove");
    await waitFor(() => expect(api.deletes).toHaveLength(1));
  });
});
