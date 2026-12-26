import { StyleSheet } from "react-native";
import { render, screen } from "@testing-library/react-native";
import TabLayout from "../app/(tabs)/_layout";
import { colors } from "../theme/tokens";

// The real navigator needs a running app; stand in a Tabs that draws one
// label per screen with a tab button, as the bar would, and keeps the screen
// options so the label renderer can be checked.
const mockSeen = { screenOptions: null };
jest.mock("expo-router", () => {
  const { Text, View } = require("react-native");
  function Tabs({ children, screenOptions }) {
    mockSeen.screenOptions = screenOptions;
    return <View>{children}</View>;
  }
  Tabs.Screen = function TabsScreen({ name, options }) {
    return options?.href === null ? null : <Text accessibilityRole="tab" accessibilityHint={name}>{options.title}</Text>;
  };
  return { Tabs };
});

describe("the tab bar", () => {
  test("exactly five tabs: Today, Trends, Meds, Spoons, Visits — in that order", () => {
    render(<TabLayout />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.props.children)).toEqual(["Today", "Trends", "Meds", "Spoons", "Visits"]);
    // route names are unchanged; only labels and order moved
    expect(tabs.map((t) => t.props.accessibilityHint)).toEqual(["index", "trends", "medications", "spoons", "appointments"]);
    expect(screen.queryByText("Profile")).toBeNull(); // still a route, but no tab
  });

  test("colours come from the theme: accent active, ink2 inactive, card bar with a line on top", () => {
    render(<TabLayout />);
    const o = mockSeen.screenOptions;
    expect(o.tabBarActiveTintColor).toBe(colors.light.accent);
    expect(o.tabBarInactiveTintColor).toBe(colors.light.ink2);
    expect(o.tabBarStyle).toMatchObject({ backgroundColor: colors.light.card, borderTopWidth: 1, borderTopColor: colors.light.line });
  });

  test("labels use the tab type style, 700 when focused, with no font family", () => {
    render(<TabLayout />);
    const label = (focused) =>
      StyleSheet.flatten(mockSeen.screenOptions.tabBarLabel({ focused, color: "x", children: "Today" }).props.style);
    expect(label(true)).toMatchObject({ fontSize: 11, lineHeight: 13, fontWeight: "700" });
    expect(label(false)).toMatchObject({ fontSize: 11, fontWeight: "500" });
    expect(label(true).fontFamily).toBeUndefined();
  });
});
