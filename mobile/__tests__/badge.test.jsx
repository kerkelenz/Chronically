import { render } from "@testing-library/react-native";
import Badge from "../components/Badge";
import { MILESTONES, MILESTONE_META } from "../lib/milestones";
import { badge } from "../theme/tokens";

jest.mock("react-native-svg", () => require("./support/svgRecorder"));

const coloursOf = (root) => new Set(
  root.findAll((n) => typeof n.type === "string" && n.type.startsWith("svg-"))
    .flatMap((n) => [n.props.fill, n.props.stroke, n.props.stopColor])
    .filter((v) => v && v !== "none" && !v.startsWith("url(")),
);

describe("Badge reads its colours from the badge tokens", () => {
  test.each(MILESTONES)("%i days, earned: its tier's colours and the shine", (days) => {
    const { UNSAFE_root } = render(<Badge days={days} earned />);
    const { tier } = MILESTONE_META[days];
    const mine = ["Ring", "Glow", "Light", "Glyph"].map((s) => badge.light[`tier${tier}${s}`]);
    expect(coloursOf(UNSAFE_root)).toEqual(new Set([...mine, badge.light.shine]));
  });
  test("unearned: the greys and the lock, no tier colour", () => {
    const { UNSAFE_root } = render(<Badge days={30} earned={false} />);
    const { unearnedLight, unearnedDark, unearnedRing, lock } = badge.light;
    expect(coloursOf(UNSAFE_root)).toEqual(new Set([unearnedLight, unearnedDark, unearnedRing, lock]));
  });
});
