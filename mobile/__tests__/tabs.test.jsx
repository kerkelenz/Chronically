import { readdirSync } from "fs";
import { Text } from "react-native";
import { render, screen } from "@testing-library/react-native";
import lazyTab from "../components/lazyTab";
import TabLayout from "../app/(tabs)/_layout";

const mockTabs = [];
jest.mock("expo-router/unstable-native-tabs", () => {
  const NativeTabs = ({ children }) => children;
  NativeTabs.Trigger = function Trigger({ name }) { mockTabs.push(name); return null; };
  return { NativeTabs, Icon: () => null, Label: () => null, VectorIcon: () => null };
});

it("has a tab for every screen in (tabs), and never more than Android's five", () => {
  render(<TabLayout />);
  const screens = readdirSync("app/(tabs)")
    .filter((f) => f !== "_layout.jsx").map((f) => f.replace(".jsx", ""));
  expect([...mockTabs].sort()).toEqual(screens.sort());
  expect(mockTabs.length).toBeLessThanOrEqual(5);
});

it("a tab that hasn't been visited doesn't mount its screen", () => {
  const focus = jest.spyOn(jest.requireMock("expo-router"), "useFocusEffect").mockImplementation(() => {});
  const mounted = jest.fn();
  const Tab = lazyTab(function Screen() { mounted(); return <Text>loaded</Text>; });
  const view = render(<Tab />);
  expect(mounted).not.toHaveBeenCalled();
  focus.mockRestore();
  view.unmount();
  render(<Tab />);
  screen.getByText("loaded");
});
