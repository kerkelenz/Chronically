import { render, screen, fireEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import WhatsNewScreen from "../app/whats-new";
import MilestoneCelebration from "../components/MilestoneCelebration";
import api from "../lib/api";
import { MILESTONE_COPY } from "../lib/milestones";

jest.mock("../lib/api", () => ({ __esModule: true, default: { get: jest.fn() } }));
jest.mock("react-native-confetti-cannon", () => {
  const { Text } = require("react-native");
  return function Confetti() {
    return <Text>confetti</Text>;
  };
});
const T = { timeout: 10000 };
const HIDDEN = { includeHiddenElements: true }; // it falls behind the card, outside the modal
const EMPTY = "No updates yet. When something in the app changes, it's noted here.";

describe("What's new", () => {
  test("with no updates, the empty sentence", async () => {
    api.get.mockResolvedValueOnce({ data: { announcements: [] } });
    render(<WhatsNewScreen />);
    expect(await screen.findByText(EMPTY, {}, T)).toBeTruthy();
    expect(screen.getByRole("header", { name: "What's new" })).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith("/api/announcements/history");
  });

  test("a failed load says so rather than claiming there is nothing, and can be tried again", async () => {
    api.get.mockRejectedValueOnce(new Error("offline"));
    render(<WhatsNewScreen />);
    expect(await screen.findByText("We couldn't load updates. Check your connection and try again.", {}, T)).toBeTruthy();
    expect(screen.queryByText(EMPTY)).toBeNull();
    api.get.mockResolvedValueOnce({ data: { announcements: [{ id: 1, title: "A calmer look", body: "Redrawn.", publishedAt: "2026-09-12T19:00:00Z" }] } });
    fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("A calmer look", {}, T)).toBeTruthy();
    expect(screen.getByText("12 September 2026")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});

describe("a milestone", () => {
  afterEach(() => jest.restoreAllMocks());

  test("the badge's name, its line, and confetti", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
    const onDismiss = jest.fn();
    render(<MilestoneCelebration milestone={3} onDismiss={onDismiss} />);
    expect(await screen.findByText("confetti", HIDDEN, T)).toBeTruthy();
    expect(screen.getByRole("header", { name: "First Steps" })).toBeTruthy();
    expect(screen.getByText(MILESTONE_COPY[3])).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Thank you" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  test("no confetti when motion is reduced", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    render(<MilestoneCelebration milestone={3} onDismiss={jest.fn()} />);
    expect(await screen.findByText("First Steps", {}, T)).toBeTruthy();
    expect(screen.queryByText("confetti", HIDDEN)).toBeNull();
  });
});
