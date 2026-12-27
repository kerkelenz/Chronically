import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import Badge from "./Badge";
import { MILESTONES, MILESTONE_META } from "../utils/milestones";
import { badge } from "../theme/tokens";

// every colour a drawing uses, with the custom properties looked up as light
const coloursOf = (container) => new Set(
  [...container.querySelectorAll("*")]
    .flatMap((el) => ["fill", "stroke", "stop-color"].map((a) => el.getAttribute(a)))
    .filter((v) => v && v !== "none" && !v.startsWith("url("))
    .map((v) => badge.light[v.match(/^var\(--b-(\w+)\)$/)?.[1]] ?? `not a token: ${v}`),
);

describe("Badge reads its colours from the badge tokens", () => {
  for (const days of MILESTONES) {
    it(`${days} days, earned: its tier's colours and the shine`, () => {
      const { container } = render(<Badge days={days} earned />);
      const { tier } = MILESTONE_META[days];
      const mine = ["Ring", "Glow", "Light", "Glyph"].map((s) => badge.light[`tier${tier}${s}`]);
      expect(coloursOf(container)).toEqual(new Set([...mine, badge.light.shine]));
    });
  }
  it("unearned: the greys and the lock, no tier colour", () => {
    const { container } = render(<Badge days={30} earned={false} />);
    const { unearnedLight, unearnedDark, unearnedRing, lock } = badge.light;
    expect(coloursOf(container)).toEqual(new Set([unearnedLight, unearnedDark, unearnedRing, lock]));
  });
});
