import { render, screen, fireEvent, waitFor, within } from "@testing-library/react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import AppointmentsScreen from "../app/(tabs)/appointments";
import api from "../lib/api";

// ── a fake API that keeps what is saved, like the server does ──────────────
const mockApi = { appointments: [], doctors: [], puts: [], posts: [], deletes: [] };

jest.mock("@react-native-community/datetimepicker", () => ({ __esModule: true, default: jest.fn(() => null) }));
jest.mock("../lib/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(async (url) => {
      if (url === "/api/appointments") return { data: { appointments: mockApi.appointments } };
      if (url === "/api/doctors") return { data: { doctors: mockApi.doctors } };
      return { data: {} };
    }),
    put: jest.fn(async (url, body) => {
      mockApi.puts.push([url, body]);
      const id = Number(url.split("/").at(-1));
      mockApi.appointments = mockApi.appointments.map((a) => (a.id === id ? { ...a, ...body, id } : a));
      return { data: {} };
    }),
    post: jest.fn(async (url, body) => {
      mockApi.posts.push([url, body]);
      if (url === "/api/doctors") mockApi.doctors = [...mockApi.doctors, { id: 90, saved: true, ...body }];
      if (url === "/api/appointments") mockApi.appointments = [...mockApi.appointments, { id: 50, ...body }];
      return { data: {} };
    }),
    delete: jest.fn(async (url) => {
      mockApi.deletes.push(url);
      const id = Number(url.split("/").at(-1));
      if (url.startsWith("/api/doctors")) mockApi.doctors = mockApi.doctors.filter((d) => d.id !== id);
      else mockApi.appointments = mockApi.appointments.filter((a) => a.id !== id);
      return { data: {} };
    }),
  },
}));
jest.mock("../lib/exportReport", () => ({
  prepareDoctorReport: jest.fn(async () => ({ shareUri: "file:///report.pdf" })),
}));
jest.mock("expo-sharing", () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => {}) }));
jest.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: { id: 1, username: "Megan" } }) }));
jest.mock("../lib/analytics", () => ({ track: jest.fn() }));

const { prepareDoctorReport } = require("../lib/exportReport");

const T = { timeout: 10000 };
const NOW = new Date("2026-10-09T12:00:00"); // local time, in the pinned zone
const at = (s) => new Date(s).toISOString();

const LEE_PAST = { id: 1, doctorName: "Dr. Lee", specialty: "Rheumatology", status: "completed", date: at("2026-08-30T10:00:00"), notesAfter: "Start the anti-inflammatory." };
const LEE_NEXT = { id: 2, doctorName: "Dr. Lee", specialty: "Rheumatology", status: "upcoming", date: at("2026-10-12T10:30:00"), notesBefore: "Ask about stiffness" };
const PATEL = { id: 3, doctorName: "Dr. Patel", specialty: "Primary Care", status: "upcoming", date: at("2026-10-20T09:00:00") };
const REYES = { id: 4, doctorName: "Dr. Reyes", status: "cancelled", date: at("2026-09-20T09:00:00") };
const OKAFOR = { id: 7, saved: true, name: "Dr. Okafor", specialty: "Neurology", location: "Main St Clinic" };

beforeEach(() => {
  // fake only the clock; everything that schedules work stays real
  jest.useFakeTimers({
    doNotFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "setImmediate",
      "clearImmediate", "nextTick", "queueMicrotask", "requestAnimationFrame",
      "cancelAnimationFrame", "hrtime", "performance"],
  });
  jest.setSystemTime(NOW);
  Object.assign(mockApi, { appointments: [PATEL, LEE_PAST, LEE_NEXT, REYES], doctors: [], puts: [], posts: [], deletes: [] });
  prepareDoctorReport.mockClear();
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { console.error.mockRestore(); jest.useRealTimers(); });

async function open() {
  render(<AppointmentsScreen />);
  await screen.findByRole("button", { name: /^My doctors/ }, T);
}
const button = (name) => screen.getByRole("button", { name });
const press = (name) => fireEvent.press(button(name));
const pressText = async (text) => fireEvent.press(await screen.findByText(text, {}, T));
const gone = (text) => waitFor(() => expect(screen.queryByText(text)).toBeNull(), T);
const postsTo = (path) => mockApi.posts.filter(([url]) => url === path).map(([, body]) => body);

/** Opens a date or time row and picks from its (mocked) wheel. */
async function pick(row, value) {
  fireEvent.press(await screen.findByRole("button", { name: row }, T));
  const wheel = screen.UNSAFE_getByType(DateTimePicker);
  fireEvent(wheel, "change", { type: "set" }, new Date(value));
}

describe("the screen", () => {
  test("the next card is the soonest upcoming one, with its notes and Edit notes", async () => {
    await open();
    expect(button("Edit notes for Dr. Lee")).toBeTruthy();
    expect(screen.getByText("Ask about stiffness")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /(Prepare|Edit notes) for Dr\. Patel/ })).toBeNull();
  });

  test("without notes the card says Prepare", async () => {
    mockApi.appointments = [PATEL];
    await open();
    expect(button("Prepare for Dr. Patel")).toBeTruthy();
  });

  test("a cancelled row says so in words", async () => {
    await open();
    expect(within(button(/Dr\. Reyes/)).getByText("Cancelled")).toBeTruthy();
  });

  test("nothing yet: one card that adds, and More still shows", async () => {
    mockApi.appointments = [];
    render(<AppointmentsScreen />);
    expect(await screen.findByText("No appointments yet", {}, T)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Add an appointment" })).toHaveLength(2);
    expect(button(/^My doctors/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Calendar/ })).toBeNull();
  });

  test("a failed load offers Try again, and never claims there is nothing", async () => {
    api.get.mockRejectedValueOnce(new Error("offline"));
    await open();
    expect(screen.getByText("We couldn't load your appointments. Check your connection and try again.")).toBeTruthy();
    expect(screen.queryByText("No appointments yet")).toBeNull();
    press("Try again");
    expect(await screen.findByRole("button", { name: "Edit notes for Dr. Lee" }, T)).toBeTruthy();
    await gone("Try again");
  });

  test("the calendar opens on request, names its days, and adds on one", async () => {
    await open();
    expect(screen.queryByRole("button", { name: "Monday, October 12, 1 appointment" })).toBeNull();
    press(/^Calendar/);
    expect(button(/^Calendar/).props.accessibilityState.expanded).toBe(true);
    press("Monday, October 12, 1 appointment");
    expect(button("Tuesday, October 13, no appointments")).toBeTruthy();
    await pressText("Add an appointment on this day");
    expect(await screen.findByRole("button", { name: /^Date, .*Oct 12, 2026/ }, T)).toBeTruthy();
  });
});

describe("saving", () => {
  test("the outcome's first line replaces Add what happened", async () => {
    mockApi.appointments = [{ ...PATEL, date: at("2026-10-02T09:00:00") }];
    await open();
    press("Add what happened with Dr. Patel");
    fireEvent.changeText(await screen.findByLabelText("How it went", {}, T), "Bloods look fine.\nBack in spring.");
    await pressText("Save");
    expect(await screen.findByText("Bloods look fine.", {}, T)).toBeTruthy();
    expect(screen.queryByText("Add what happened")).toBeNull();
    expect(mockApi.puts[0][1]).toMatchObject({ status: "completed", notesAfter: "Bloods look fine.\nBack in spring.", followUpDate: null });
  });

  test("a failed save stays in the sheet, with what was typed", async () => {
    await open();
    press("Edit notes for Dr. Lee");
    api.put.mockRejectedValueOnce(new Error("offline"));
    fireEvent.changeText(await screen.findByLabelText("What you want to bring up", {}, T), "Sleep too");
    await pressText("Save");
    expect(await screen.findByText("Couldn't save that. Please try again.", {}, T)).toBeTruthy();
    expect(screen.getByDisplayValue("Sleep too")).toBeTruthy();
  });

  test("cancel asks first, then the detail offers Reopen", async () => {
    await open();
    press(/Dr\. Patel/);
    await pressText("Cancel appointment");
    expect(await screen.findByText("Mark this appointment as cancelled?", {}, T)).toBeTruthy();
    expect(mockApi.puts).toEqual([]);
    await pressText("Cancel it");
    await pressText("Reopen");
    await waitFor(() => expect(mockApi.puts.map(([, b]) => b.status)).toEqual(["cancelled", "upcoming"]), T);
  });

  test("delete asks first; a failure keeps the sheet and says so", async () => {
    await open();
    press(/Dr\. Patel/);
    api.delete.mockRejectedValueOnce(new Error("offline"));
    await pressText("Delete this appointment");
    await pressText("Delete");
    expect(await screen.findByText("Couldn't delete that. Please try again.", {}, T)).toBeTruthy();
    await pressText("Delete this appointment");
    await pressText("Delete");
    await gone("Delete this appointment");
    expect(mockApi.deletes).toEqual(["/api/appointments/3"]);
  });

  test("a failed Visit summary is said on the card it was asked from", async () => {
    prepareDoctorReport.mockRejectedValueOnce(new Error("offline"));
    await open();
    press("Visit summary for Dr. Lee");
    expect(await screen.findByText("Failed to prepare report. Please try again.", {}, T)).toBeTruthy();
  });
});

describe("adding an appointment", () => {
  const when = async () => {
    await pick(/^Date, not set/, "2026-11-03T12:00:00");
    await pick(/^Time, not set/, "2026-11-03T14:30:00");
  };

  test("a saved doctor fills name, specialty and location, and isn't saved again", async () => {
    mockApi.doctors = [OKAFOR];
    await open();
    press("Add an appointment");
    fireEvent.press(await screen.findByRole("radio", { name: "Dr. Okafor" }, T));
    await when();
    await pressText("Save");
    await waitFor(() => expect(postsTo("/api/appointments")).toHaveLength(1), T);
    expect(postsTo("/api/appointments")[0]).toMatchObject({
      doctorName: "Dr. Okafor", specialty: "Neurology", location: "Main St Clinic", date: at("2026-11-03T14:30:00"), status: "upcoming",
    });
    await gone("Save");
    expect(postsTo("/api/doctors")).toEqual([]);
  });

  test("someone else, with Save this doctor on, creates the doctor once", async () => {
    mockApi.doctors = [OKAFOR];
    await open();
    press("Add an appointment");
    fireEvent.press(await screen.findByRole("radio", { name: "Someone else" }, T));
    fireEvent.changeText(await screen.findByLabelText("Doctor name", {}, T), "Dr. Novak");
    fireEvent.changeText(screen.getByLabelText("Specialty"), "Cardiology");
    expect(screen.getByRole("switch", { name: "Save this doctor" }).props.value).toBe(true);
    await when();
    await pressText("Save");
    expect(await screen.findByText("2 saved", {}, T)).toBeTruthy();
    await gone("Save");
    expect(postsTo("/api/appointments")).toHaveLength(1);
    expect(postsTo("/api/doctors")).toEqual([{ name: "Dr. Novak", specialty: "Cardiology", location: "" }]);
  });

  test("a doctor that couldn't be saved never loses the appointment", async () => {
    await open();
    press("Add an appointment");
    fireEvent.changeText(await screen.findByLabelText("Doctor name", {}, T), "Dr. Novak");
    await when();
    api.post.mockImplementationOnce(api.post.getMockImplementation()).mockRejectedValueOnce(new Error("offline"));
    await pressText("Save");
    expect(await screen.findByText(/^Your appointment is saved\. We couldn't add Dr\. Novak/, {}, T)).toBeTruthy();
    expect(postsTo("/api/appointments")).toHaveLength(1);
  });
});

describe("My doctors", () => {
  test("lists the saved ones, edits one, and removes one after asking", async () => {
    mockApi.doctors = [OKAFOR, { saved: false, name: "Dr. Adler" }];
    await open();
    press(/^My doctors/);
    fireEvent.press(await screen.findByRole("button", { name: /Dr\. Okafor/ }, T));
    expect(screen.queryByText("Dr. Adler")).toBeNull();
    fireEvent.changeText(await screen.findByLabelText("Specialty", {}, T), "Neurology (adult)");
    await pressText("Save");
    await waitFor(() => expect(mockApi.puts).toHaveLength(1), T);
    expect(mockApi.puts[0]).toEqual(["/api/doctors/7", { name: "Dr. Okafor", specialty: "Neurology (adult)", location: "Main St Clinic" }]);

    fireEvent.press(await screen.findByRole("button", { name: /Dr\. Okafor/ }, T));
    await pressText("Remove this doctor");
    expect(mockApi.deletes).toEqual([]);
    await pressText("Remove");
    await waitFor(() => expect(mockApi.deletes).toEqual(["/api/doctors/7"]), T);
  });
});
