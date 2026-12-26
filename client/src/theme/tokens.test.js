import { describe, it, expect } from "vitest";
import { colors, metricColors, contrastPairs, type, space, wash } from "./tokens";

// WCAG 2 relative luminance and contrast ratio, from #RRGGBB.
function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("the palette stays honest (docs/DESIGN.md, Measured contrast)", () => {
  for (const scheme of ["light", "dark"]) {
    describe(scheme, () => {
      for (const [fg, bg, min] of contrastPairs[scheme]) {
        it(`${fg} on ${bg} is at least ${min}:1`, () => {
          const samples = { washTop: wash.sample[scheme].top, washMid: wash.sample[scheme].mid };
          const f = colors[scheme][fg] ?? metricColors[scheme][fg];
          const b = colors[scheme][bg] ?? samples[bg];
          expect(f, `no token ${fg}`).toMatch(/^#[0-9A-F]{6}$/i);
          expect(b, `no token ${bg}`).toMatch(/^#[0-9A-F]{6}$/i);
          expect(contrast(f, b)).toBeGreaterThanOrEqual(min);
        });
      }
    });
  }

  it("the contrast function gives the known extremes", () => {
    expect(contrast("#FFFFFF", "#000000")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#777777")).toBeCloseTo(1, 5);
  });

  it("light and dark define the same tokens", () => {
    expect(Object.keys(colors.dark).sort()).toEqual(Object.keys(colors.light).sort());
    expect(Object.keys(metricColors.dark).sort()).toEqual(Object.keys(metricColors.light).sort());
  });

  it("nothing informational is below 13, except tab labels at 11", () => {
    for (const [name, t] of Object.entries(type)) {
      expect(t.size, name).toBeGreaterThanOrEqual(name === "tab" ? 11 : 13);
    }
  });

  it("the spacing scale and its names", () => {
    expect([...space]).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 20, 28]);
    expect([space.screen, space.gap, space.titleTop]).toEqual([16, 14, 28]);
  });
});

describe("the wash samples are what the tokens blend to", () => {
  // bg over stops[0] at the veil's alpha, per channel, rounded
  const blend = (fgHex, bgHex, alpha) => "#" + [0, 2, 4].map((i) => {
    const f = parseInt(fgHex.slice(1 + i, 3 + i), 16);
    const b = parseInt(bgHex.slice(1 + i, 3 + i), 16);
    return Math.round(alpha * b + (1 - alpha) * f).toString(16).padStart(2, "0");
  }).join("").toUpperCase();
  for (const scheme of ["light", "dark"]) {
    it(scheme, () => {
      const [top, mid] = wash.veil[scheme];
      expect(blend(wash.stops[0], colors[scheme].bg, top.alpha)).toBe(wash.sample[scheme].top);
      expect(blend(wash.stops[0], colors[scheme].bg, mid.alpha)).toBe(wash.sample[scheme].mid);
    });
  }
});
