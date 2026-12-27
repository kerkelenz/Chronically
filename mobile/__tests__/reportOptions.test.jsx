import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import AppointmentsScreen from "../app/(tabs)/appointments";
import { SECTION_KEYS } from "../theme/reportOptions";

jest.mock("../lib/api", () => ({
  __esModule: true,
  default: {
    get: jest.fn(async (url) => {
      if (url === "/api/appointments") return { data: { appointments: [] } };
      return { data: {} };
    }),
    put: jest.fn(async () => ({ data: {} })),
    post: jest.fn(async () => ({ data: {} })),
    delete: jest.fn(async () => ({ data: {} })),
  },
}));
// the fetch → compute → print pipeline is covered by its own pure parts; here
// we only care what the screen asks it for
jest.mock("../lib/exportReport", () => ({
  prepareDoctorReport: jest.fn(async () => ({ shareUri: "file:///report.pdf" })),
}));
jest.mock("expo-sharing", () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => {}),
}));
jest.mock("../context/AuthContext", () => ({ useAuth: () => ({ user: { id: 1, username: "Megan" } }) }));
jest.mock("../lib/analytics", () => ({ track: jest.fn() }));

const { prepareDoctorReport } = require("../lib/exportReport");

const T = { timeout: 10000 };
const NOW = new Date("2026-10-09T12:00:00"); // local time, in the pinned zone
const KEY = "report_prefs_v1";
const lastOptions = () => prepareDoctorReport.mock.calls.at(-1)[0].options;

beforeEach(() => {
  // fake only the clock; everything that schedules work stays real
  jest.useFakeTimers({
    doNotFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "setImmediate",
      "clearImmediate", "nextTick", "queueMicrotask", "requestAnimationFrame",
      "cancelAnimationFrame", "hrtime", "performance"],
  });
  jest.setSystemTime(NOW);
  prepareDoctorReport.mockClear();
});
afterEach(() => jest.useRealTimers());

/** Opens the Visits tab, then its Doctor report sheet. */
async function open() {
  render(<AppointmentsScreen />);
  fireEvent.press(await screen.findByRole("button", { name: /^Doctor report/ }, T));
  await screen.findByRole("radio", { name: "Last 30 days" }, T);
}
const exportBtn = () => screen.getByText("Create report");
const checked = (role, name) => {
  const { props } = screen.getByRole(role, { name });
  return role === "switch" ? props.value : props.accessibilityState.checked;
};
const flip = (el) => fireEvent(el, "valueChange", !el.props.value);

describe("doctor report: straight through", () => {
  test("nothing remembered → the default report", async () => {
    await open();
    fireEvent.press(exportBtn());
    await waitFor(() => expect(prepareDoctorReport).toHaveBeenCalledTimes(1));
    expect(prepareDoctorReport.mock.calls[0][0].username).toBe("Megan");
    expect(lastOptions()).toEqual({ from: "2026-09-09", to: "2026-10-09", sections: undefined });
  });

  test("the remembered choice, and the row says what it is", async () => {
    const sections = SECTION_KEYS.filter((k) => k !== "weather" && k !== "patterns");
    await AsyncStorage.setItem(KEY, JSON.stringify({ preset: "last90", sections }));
    render(<AppointmentsScreen />);
    expect(await screen.findByText("Last 90 days · 2 sections off", {}, T)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: /^Doctor report/ }));
    await screen.findByRole("radio", { name: "Last 90 days" }, T);
    fireEvent.press(exportBtn());
    await waitFor(() => expect(prepareDoctorReport).toHaveBeenCalledTimes(1));
    expect(lastOptions()).toEqual({ from: "2026-07-11", to: "2026-10-09", sections });
  });

  test("a failed export is said under the row it was started from", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    prepareDoctorReport.mockRejectedValueOnce(new Error("offline"));
    await open();
    fireEvent.press(exportBtn());
    expect(await screen.findByText("Failed to prepare report. Please try again.", {}, T)).toBeTruthy();
    console.error.mockRestore();
  });
});

describe("doctor report: the choices", () => {
  test("radio and switch choices reach the export, and are remembered", async () => {
    await open();
    expect(checked("radio", "Last 30 days")).toBe(true);
    expect(screen.getAllByRole("switch")).toHaveLength(17);

    fireEvent.press(screen.getByRole("radio", { name: "Last 90 days" }));
    expect(checked("radio", "Last 90 days")).toBe(true);
    expect(checked("radio", "Last 30 days")).toBe(false);
    flip(screen.getByRole("switch", { name: "Observed patterns" }));
    expect(checked("switch", "Observed patterns")).toBe(false);
    expect(screen.getByText("Jul 11 – Oct 9, 2026 · 91 days")).toBeTruthy();

    fireEvent.press(exportBtn());
    await waitFor(() => expect(prepareDoctorReport).toHaveBeenCalled());
    const sections = SECTION_KEYS.filter((k) => k !== "patterns");
    expect(lastOptions()).toEqual({ from: "2026-07-11", to: "2026-10-09", sections });
    expect(JSON.parse(await AsyncStorage.getItem(KEY))).toEqual({ preset: "last90", sections });
    expect(await screen.findByText("Last 90 days · 1 section off", {}, T)).toBeTruthy();
  });

  test("since a date needs its date before Create report works", async () => {
    await open();
    fireEvent.press(await screen.findByRole("radio", { name: "Since a date…" }, T));
    expect(screen.getByText("Choose a start date.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "From, not set" })).toBeTruthy();
    fireEvent.press(exportBtn());
    expect(prepareDoctorReport).not.toHaveBeenCalled();
  });

  test("weather and notes report disabled without the daily health log", async () => {
    await open();
    flip(await screen.findByRole("switch", { name: "Daily health log" }, T));
    const weather = screen.getByRole("switch", { name: "Weather in daily log" });
    expect(weather.props.value).toBe(true);
    expect(weather.props.disabled).toBe(true);
    expect(screen.getByRole("switch", { name: "Your notes" }).props.disabled).toBe(true);
    flip(weather);
    expect(checked("switch", "Weather in daily log")).toBe(true); // unchanged
  });
});
