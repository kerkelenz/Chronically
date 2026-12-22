import { Platform } from "react-native";
import { act, renderHook } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import { redirectSystemPath } from "../app/+native-intent";
import { tapChoice, tapSaved } from "../lib/haptics";
import { clearShortcut, resolveShortcut, shortcutFromUrl, usePendingShortcut } from "../lib/shortcuts";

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

  it("a cold start begins at home; a running app is left where it is", () => {
    const { result } = renderHook(() => usePendingShortcut());
    let to;
    act(() => { to = redirectSystemPath({ path: "chronically://quick/checkin", initial: true }); });
    expect(to).toBe("/");
    expect(result.current).toBe("checkin");
    act(() => { to = redirectSystemPath({ path: "chronically://quick/dose", initial: false }); });
    expect(to).toBeNull();
    expect(result.current).toBe("dose");
  });

  it("other links pass through untouched", () => {
    const path = "chronically://support";
    expect(redirectSystemPath({ path, initial: true })).toBe(path);
  });
});

describe("resolveShortcut", () => {
  const ready = { loading: false, signedIn: true, segment: "(tabs)", overlays: 0 };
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
