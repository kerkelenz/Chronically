// The phone's doctor report, as the HTML that gets printed.
import { computeReportData } from "../lib/reportData";
import { buildReportHtml } from "../lib/reportHtml";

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
const html = (options) => buildReportHtml(computeReportData(checkIns, [], [], [], [], options), "Megan", null, null, options);
const svgOf = (page) => page.match(/<svg[\s\S]*?<\/svg>/)[0];

describe("the trend chart", () => {
  const page = html({ flares: FLARES });
  const svg = svgOf(page);

  test("only black and the two greys; the old colours and the legend are gone", () => {
    expect([...new Set(svg.match(/#[0-9a-f]{3,8}\b/gi))].sort()).toEqual(["#000000", "#555555", "#BBBBBB"]);
    expect(svg).not.toMatch(OLD);
    expect(svg).not.toMatch(/>(Good|Mid|Bad)</);
  });

  test("a panel for each metric answered, with its own words and average", () => {
    const words = [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map((m) => m[1]);
    for (const w of ["Mood", "Great", "Very Low", "Energy", "Anxiety", "Appetite", "Sleep", "avg 5.0 · 15 days"]) expect(words).toContain(w);
    expect(words).not.toContain("Pain");
    expect(words.join()).not.toMatch(/NaN|undefined/);
  });

  test("the lines around it say how to read it", () => {
    const above = page.indexOf("Higher is better, for every measure.");
    const below = page.indexOf("Each panel shows one measure. A break in a line means no answer that day.");
    expect(above).toBeGreaterThan(-1);
    expect(above).toBeLessThan(page.indexOf("<svg"));
    expect(below).toBeGreaterThan(page.indexOf("</svg>"));
  });

  test("a flare is marked only when flares were fetched", () => {
    expect(svg).toContain(">Flare<");
    expect(svgOf(html({}))).not.toContain(">Flare<");
    expect(svgOf(html({ flares: [] }))).not.toContain(">Flare<");
  });
});

test("nothing in the report prints smaller than 7pt or in the old muted grey", () => {
  const page = html({ flares: FLARES });
  const sizes = [...page.matchAll(/font-size:\s*([\d.]+)pt/g)].map((m) => Number(m[1]));
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(7);
  expect(page).not.toMatch(/#6B5F7A|(?<!background: )#7C6BAE/i);
});
