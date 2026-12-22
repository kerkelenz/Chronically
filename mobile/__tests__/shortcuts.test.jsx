import { Platform } from "react-native";
import { act, renderHook } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import * as Notifications from "expo-notifications";
import { redirectSystemPath } from "../app/+native-intent";
import { whenQuiet } from "../lib/useTabsSettled";
import { notificationTarget, takeNotificationTarget, targetToPath } from "../lib/notificationRoute";
import { tapChoice, tapSaved } from "../lib/haptics";
import { clearShortcut, resolveShortcut, shortcutFromUrl, usePendingShortcut } from "../lib/shortcuts";

jest.mock("expo-notifications", () => ({ getLastNotificationResponse: jest.fn(() => null) }));

afterEach(() => act(() => clearShortcut()));

describe("widget links", () => {
  it("knows its own links and no others", () => {
    expect(shortcutFromUrl("chronically://quick/checkin")).toBe("checkin");
    expect(shortcutFromUrl("chronically://quick/dose/")).toBe("dose");
    expect(shortcutFromUrl("/quick/dose?x=1")).toBe("dose");
    expect(shortcutFromUrl("chronically://quick/delete")).toBeNull();
    expect(shortcutFromUrl("chronically://medications")).toBeNull();
    expect(shortcutFromUrl("https://example.com/quick/checkin")).toBeNull();
    expect(shortcutFromUrl(null)).toBeNull();
  });

  it("a cold start begins on the right screen, with nothing left waiting", () => {
    const { result } = renderHook(() => usePendingShortcut());
    expect(redirectSystemPath({ path: "chronically://quick/checkin", initial: true })).toBe("/?quick=checkin");
    expect(redirectSystemPath({ path: "chronically://quick/dose", initial: true })).toBe("/medications");
    expect(result.current).toBeNull();
  });

  it("a running app is left where it is, with the shortcut noted", () => {
    const { result } = renderHook(() => usePendingShortcut());
    let to;
    act(() => { to = redirectSystemPath({ path: "chronically://quick/dose", initial: false }); });
    expect(to).toBeNull();
    expect(result.current).toBe("dose");
  });

  it("a reminder that launched the app opens its screen, and only once", () => {
    const tap = {
      notification: { request: { identifier: "n1", content: { data: { kind: "refill", medicationId: 7 } } } },
    };
    const last = jest.spyOn(Notifications, "getLastNotificationResponse").mockReturnValue(tap);
    expect(redirectSystemPath({ path: "/", initial: true })).toBe("/medications?medId=7");
    expect(takeNotificationTarget(tap)).toBeNull();
    expect(redirectSystemPath({ path: "/", initial: true })).toBe("/");
    last.mockRestore();
  });

  it("sends each kind of reminder where it always went", () => {
    const at = (data) => { const t = notificationTarget(data); return t && targetToPath(t); };
    expect(at({ kind: "prn_followup", logId: 3 })).toBe("/medications?helpedLogId=3");
    expect(at({ kind: "appt_reminder", appointmentId: 4 })).toBe("/appointments?prepApptId=4");
    expect(at({ kind: "appt_followup", appointmentId: 4 })).toBe("/appointments?outcomeApptId=4");
    expect(at({ kind: "dose" })).toBeNull();
    expect(at(undefined)).toBeNull();
  });

  it("other links pass through untouched", () => {
    const path = "chronically://support";
    expect(redirectSystemPath({ path, initial: true })).toBe(path);
  });
});

describe("resolveShortcut", () => {
  const ready = { loading: false, signedIn: true, segment: "(tabs)", overlays: 0, settled: true };
  it("opens the right place", () => {
    expect(resolveShortcut("checkin", ready)).toEqual({ pathname: "/(tabs)", params: { quick: "checkin" } });
    expect(resolveShortcut("dose", ready)).toEqual({ pathname: "/(tabs)/medications" });
  });
  it("waits for the session, and for leaving the sign-in screens", () => {
    expect(resolveShortcut("dose", { ...ready, loading: true })).toBe("wait");
    expect(resolveShortcut("dose", { ...ready, segment: "(auth)" })).toBe("wait");
  });
  it("is forgotten when nobody is signed in", () => {
    expect(resolveShortcut("dose", { ...ready, signedIn: false })).toBe("drop");
  });
  it("never throws away something half-finished", () => {
    expect(resolveShortcut("dose", { ...ready, segment: "checkin" })).toBe("wait");
    expect(resolveShortcut("checkin", { ...ready, segment: "checkin" })).toBe("drop");
    expect(resolveShortcut("checkin", { ...ready, overlays: 1 })).toBe("wait");
  });
  it("waits for the tab bar to settle, or Android switches straight back", () => {
    expect(resolveShortcut("dose", { ...ready, settled: false })).toBe("wait");
  });
});

describe("whenQuiet", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  it("waits out a busy start, then goes", () => {
    const fn = jest.fn();
    let clock = 0;
    whenQuiet(fn, () => clock);
    const tick = (ms) => { clock += ms; jest.advanceTimersByTime(100); };
    for (let i = 0; i < 6; i++) tick(100);
    tick(900); // the app was busy: start counting again
    for (let i = 0; i < 6; i++) tick(100);
    expect(fn).not.toHaveBeenCalled();
    tick(100);
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it("gives up waiting after ten seconds", () => {
    const fn = jest.fn();
    let clock = 0;
    whenQuiet(fn, () => clock);
    for (let i = 0; i < 20; i++) { clock += 500; jest.advanceTimersByTime(100); }
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("haptics", () => {
  const os = Platform.OS;
  afterEach(() => { Platform.OS = os; jest.clearAllMocks(); });
  it("uses each platform's own", () => {
    Platform.OS = "ios";
    tapChoice();
    tapSaved();
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenCalledWith("light");
    Platform.OS = "android";
    tapChoice();
    tapSaved();
    expect(Haptics.performAndroidHapticsAsync.mock.calls.flat()).toEqual(["clock-tick", "confirm"]);
  });
  it("a phone without them is not an error", async () => {
    Platform.OS = "ios";
    Haptics.selectionAsync.mockImplementationOnce(() => { throw new Error("no motor"); });
    Haptics.impactAsync.mockImplementationOnce(() => Promise.reject(new Error("no motor")));
    expect(() => { tapChoice(); tapSaved(); }).not.toThrow();
  });
});
