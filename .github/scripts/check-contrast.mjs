#!/usr/bin/env node
/**
 * Keeps the in-app colours readable in both schemes.
 *
 * Computes the WCAG contrast of every pair in contrastPairs
 * (client/src/theme/tokens.js, whose mobile copy is byte-identical), light and
 * dark, prints the table, and fails when one is below its minimum. The fix is
 * always the token, in both files, never the component.
 *
 *   node .github/scripts/check-contrast.mjs
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const source = readFileSync(resolve(REPO, "client/src/theme/tokens.js"), "utf8");
// as text, so it loads as a module whatever the folder's package.json says
const { colors, metricColors, wash, contrastPairs } =
  await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const s = parseInt(hex.slice(i, i + 2), 16) / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const SCHEMES = ["light", "dark"];
const value = (scheme, name) => {
  const hex = {
    ...colors[scheme], ...metricColors[scheme], washTop: wash.sample[scheme].top, washMid: wash.sample[scheme].mid,
  }[name];
  if (!/^#[0-9A-F]{6}$/i.test(hex ?? "")) throw new Error(`${scheme}: no hex value for "${name}"`);
  return hex;
};

const failures = [];
console.log(`${"pair".padEnd(30)}${"needs".padStart(6)}${"light".padStart(8)}${"dark".padStart(8)}`);
for (const [fg, bg, min] of contrastPairs) {
  const cells = SCHEMES.map((scheme) => {
    const ratio = contrast(value(scheme, fg), value(scheme, bg));
    if (ratio < min) failures.push(`${scheme}: ${fg} on ${bg} is ${ratio.toFixed(2)}, needs ${min}`);
    return ratio.toFixed(2).padStart(8);
  });
  console.log(`${`${fg} on ${bg}`.padEnd(30)}${min.toFixed(1).padStart(6)}${cells.join("")}`);
}

if (failures.length) {
  console.error(`\n${failures.length} below the minimum:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log(`\nAll ${contrastPairs.length} pairs hold in both schemes.`);
