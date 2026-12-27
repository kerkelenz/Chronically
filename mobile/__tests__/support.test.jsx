import { render, screen, fireEvent } from "@testing-library/react-native";
import { Linking, Text } from "react-native";
import * as Sentry from "@sentry/react-native";
import SupportScreen from "../app/support";
import ErrorBoundary from "../components/ErrorBoundary";
import { SUPPORT_CLOSING, SUPPORT_INTRO, SUPPORT_RESOURCES, SUPPORT_TITLE } from "../theme/supportResources";

const mockOpenLink = jest.fn();
jest.mock("../lib/openLink", () => ({ openLink: (...a) => mockOpenLink(...a) }));
jest.mock("@sentry/react-native", () => ({ captureException: jest.fn() }));

describe("Support", () => {
  test("every resource, in order, named by what it does", () => {
    render(<SupportScreen />);
    for (const words of [SUPPORT_TITLE, SUPPORT_INTRO, SUPPORT_CLOSING]) expect(screen.getByText(words)).toBeTruthy();
    const names = screen.getAllByRole("button").map((b) => b.props.accessibilityLabel);
    expect(names).toEqual(["Go back", ...SUPPORT_RESOURCES.map((r) => r.a11y)]);
    for (const name of names.slice(1)) expect(name).toMatch(/^(Call|Text|Open) /);
    for (const r of SUPPORT_RESOURCES) expect(screen.getByText(r.name)).toBeTruthy();
  });

  test("each opens the same call, text or link as before", () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue();
    render(<SupportScreen />);
    for (const r of SUPPORT_RESOURCES) fireEvent.press(screen.getByRole("button", { name: r.a11y }));
    expect(openURL.mock.calls.map(([u]) => u)).toEqual(["tel:988", "sms:741741&body=HOME", "tel:911"]);
    expect(mockOpenLink.mock.calls).toEqual([["https://findahelpline.com"]]);
    openURL.mockRestore();
  });
});

describe("the error screen", () => {
  test("shows its card with nothing above it, reports once, and can try again", () => {
    const quiet = jest.spyOn(console, "error").mockImplementation(() => {});
    let broken = true;
    const Child = () => { if (broken) throw new Error("boom"); return <Text>Back again</Text>; };
    render(<ErrorBoundary><Child /></ErrorBoundary>);
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.getByText("The app hit an unexpected error — trying again usually fixes it.")).toBeTruthy();
    expect(Sentry.captureException).toHaveBeenCalledTimes(1);
    broken = false;
    fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByText("Back again")).toBeTruthy();
    quiet.mockRestore();
  });
});
