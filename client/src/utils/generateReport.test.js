// The web doctor report. jsdom has no canvas, so the chart's drawing calls are
// recorded instead; the PDF is real, with only the download held back.
import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { generateReport } from "./generateReport";

const pdf = vi.hoisted(() => ({ texts: [] }));
vi.mock("jspdf", async (load) => {
  const real = await load();
  class Recorded extends real.default {
    constructor(...a) {
      super(...a);
      const text = this.text.bind(this);
      this.text = (t, ...rest) => {
        pdf.texts.push({ text: [t].flat().join(" "), size: this.getFontSize(), color: this.getTextColor() });
        return text(t, ...rest);
      };
      this.save = vi.fn();
    }
  }
  return { ...real, default: Recorded, jsPDF: Recorded };
});

const ymd = (back) => {
  const d = new Date();
  d.setDate(d.getDate() - back);
  return d.toLocaleDateString("en-CA");
};
// 20 days: pain never answered, sleep skipped every fourth day
const checkIns = Array.from({ length: 20 }, (_, i) => ({
  id: i + 1, date: ymd(i), createdAt: `${ymd(i)}T17:00:00Z`, painLevel: null, moodLevel: 1 + (i % 5), energyLevel: 3,
  anxietyLevel: 4, appetiteLevel: 2, sleepLevel: i % 4 ? 5 : null, symptoms: ["Fatigue"], note: i ? null : "A slower day.",
}));
const FLARES = [{ id: 1, startDate: ymd(9), endDate: ymd(6), note: null }];
const OLD = /#?(7C6BAE|C4A8C0|8FAF9B|9BAFC4|C4A882|9AD0C8|EEEAF5|6B5F7A)/i;
const PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

let drawn; // { colours, words, size }
beforeEach(() => {
  pdf.texts = [];
  drawn = { colours: new Set(), words: [], size: null };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function getContext() {
    const note = {
      fillText: (t) => { drawn.colours.add(ctx.fillStyle); drawn.words.push(t); },
      fill: () => drawn.colours.add(ctx.fillStyle),
      fillRect: () => drawn.colours.add(ctx.fillStyle),
      stroke: () => drawn.colours.add(ctx.strokeStyle),
    };
    const ctx = new Proxy(note, { get: (t, k) => (k in t ? t[k] : () => {}) });
    return ctx;
  });
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(function toDataURL() {
    drawn.size = [this.width, this.height];
    return PIXEL;
  });
});
afterEach(() => vi.restoreAllMocks());

const report = (options) => generateReport(checkIns, "Megan", [], [], [], null, [], options);

describe("the trend chart", () => {
  test("only black and the two greys; the old colours and the legend are gone", () => {
    report({ flares: FLARES });
    expect([...drawn.colours].sort()).toEqual(["#000000", "#555555", "#BBBBBB"]);
    expect([...drawn.colours].join()).not.toMatch(OLD);
    expect(drawn.words).not.toEqual(expect.arrayContaining([expect.stringMatching(/^(Good|Mid|Bad)$/)]));
  });

  test("a panel for each metric answered, with its own words and average", () => {
    report({ flares: FLARES });
    for (const w of ["Mood", "Great", "Very Low", "Energy", "Anxiety", "Appetite", "Sleep", "avg 5.0 · 15 days"]) expect(drawn.words).toContain(w);
    expect(drawn.words).not.toContain("Pain");
    expect(drawn.words.join()).not.toMatch(/NaN|undefined/);
  });

  test("drawn at no less than twice the size it is placed at", () => {
    report({});
    // placed 190mm wide, at 72 to the inch
    expect(drawn.size[0]).toBeGreaterThanOrEqual(2 * (190 / 25.4) * 72);
  });

  test("the lines around it say how to read it", () => {
    report({});
    const said = pdf.texts.map((t) => t.text);
    expect(said).toContain("Higher is better, for every measure.");
    expect(said).toContain("Each panel shows one measure. A break in a line means no answer that day.");
  });

  test("a flare is marked only when flares were fetched", () => {
    report({ flares: FLARES });
    expect(drawn.words).toContain("Flare");
    for (const options of [{}, { flares: [] }]) {
      drawn.words = [];
      report(options);
      expect(drawn.words).toContain("Mood");
      expect(drawn.words).not.toContain("Flare");
    }
  });
});

test("nothing in the report prints smaller than 7pt or in the old greys", () => {
  report({ flares: FLARES });
  expect(pdf.texts.length).toBeGreaterThan(20);
  expect(Math.min(...pdf.texts.map((t) => t.size))).toBeGreaterThanOrEqual(7);
  expect(pdf.texts.map((t) => t.color).join()).not.toMatch(OLD);
});
