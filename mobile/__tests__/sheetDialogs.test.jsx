import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { TrueSheet } from "@lodev09/react-native-true-sheet";
import DoctorsSheet from "../components/DoctorsSheet";
import FlaresSheet from "../components/FlaresSheet";
import AppointmentsScreen from "../app/(tabs)/appointments";

// iOS presents one thing per screen: a dialog rendered beside an open sheet
// never appears. Each of these has to be raised from inside its sheet.
const APPT = { id: 2, doctorName: "Dr. Lee", status: "upcoming", date: "2099-10-12T10:30:00.000Z" };
jest.mock("../lib/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(async (url) => ({ data: url === "/api/appointments" ? { appointments: [mockAppt()] } : {} })),
    put: jest.fn(async () => ({ data: {} })),
    post: jest.fn(async () => ({ data: {} })),
    delete: jest.fn(async () => ({ data: {} })),
  },
}));
const mockAppt = () => APPT;
jest.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: { id: 1, username: "Megan" } }) }));
jest.mock("../lib/analytics", () => ({ track: jest.fn() }));
jest.mock("../lib/exportReport", () => ({ prepareDoctorReport: jest.fn(), exportDoctorReport: jest.fn() }));

const insideASheet = (text) =>
  screen.UNSAFE_getAllByType(TrueSheet).some((s) => within(s).queryByText(text) !== null);

it("removing a doctor", async () => {
  render(<DoctorsSheet visible onClose={() => {}} onChanged={() => {}} doctors={[{ id: 1, name: "Dr. Lee", saved: true }]} />);
  fireEvent.press(await screen.findByLabelText("Remove Dr. Lee"));
  expect(insideASheet("Remove Dr. Lee?")).toBe(true);
});

it("removing a flare", async () => {
  const flares = [{ id: 5, startDate: "2026-10-01", endDate: "2026-10-03", note: null }];
  render(<FlaresSheet visible mode="list" onClose={() => {}} onChanged={() => {}} flares={flares} />);
  fireEvent.press(await screen.findByLabelText(/^Remove flare/));
  expect(insideASheet("Remove this flare?")).toBe(true);
});

it("deleting an appointment from its edit sheet, once and only there", async () => {
  render(<AppointmentsScreen />);
  fireEvent.press(await screen.findByLabelText(/^Edit/));
  fireEvent.press(await screen.findByLabelText("Delete appointment"));
  expect(insideASheet("Delete appointment?")).toBe(true);
  expect(screen.getAllByText("Delete appointment?")).toHaveLength(1);
});
