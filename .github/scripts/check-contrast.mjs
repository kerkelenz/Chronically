#!/usr/bin/env node
/**
 * Keeps the in-app colours readable in both schemes.
 *
 * Computes the WCAG contrast of every pair in contrastPairs
 * (client/src/theme/tokens.js, whose mobile copy is byte-identical), light and
 * dark, prints the table, and fails when one is below its minimum. The fix is
 * always the token, in both files, never the component.
 *
 * Then the signed-out screens, where white text sits directly on the brand
 * gradient by the owner's decision. That is an exception: those pairs do not
 * meet the thresholds, so each is held to the contrast it was measured at
 * instead. Styles are read from mobile/theme/surfaces.js and
 * client/src/index.css, the gradient from the screens themselves.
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

// ── signed-out screens: white on the gradient (brand exception) ─────────────

const read = (path) => readFileSync(resolve(REPO, path), "utf8");
const surfaces = await import(`data:text/javascript;base64,${Buffer.from(read("mobile/theme/surfaces.js")).toString("base64")}`);
const css = read("client/src/index.css");
function cssRule(selector) {
  const body = css.split(`\n${selector} {`)[1]?.split("}")[0];
  if (!body) throw new Error(`index.css has no rule for ${selector}`);
  return Object.fromEntries([...body.matchAll(/([a-z-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));
}

// every screen has to draw the same gradient, or one set of places can't hold
const WEB_PAGES = ["Landing", "Login", "Register", "ForgotPassword", "ResetPassword", "VerifyEmail"].map((n) => `client/src/pages/${n}Page.jsx`);
const background = read("mobile/components/ScreenBackground.jsx");
const mobileColors = background.match(/colors=\{\[([^\]]+)\]\}/)[1].match(/#\w{6}/g);
const mobileStops = background.match(/locations=\{\[([^\]]+)\]\}/)[1].split(",").map(Number);
const gradient = mobileStops.map((at, i) => [at, mobileColors[i]]);
const wanted = `linear-gradient(160deg, ${gradient.map(([at, hex]) => `${hex} ${Math.round(at * 100)}%`).join(", ")})`;
for (const page of WEB_PAGES) {
  if (!read(page).includes(wanted)) failures.push(`${page} does not draw ${wanted}`);
}

function gradientAt(t) {
  const at = Math.min(1, Math.max(0, t));
  const i = Math.max(1, gradient.findIndex(([stop]) => stop >= at));
  const [[t0, a], [t1, b]] = [gradient[i - 1], gradient[i]];
  const k = (at - t0) / (t1 - t0);
  const mix = [1, 3, 5].map((n) => {
    const [x, y] = [a, b].map((hex) => parseInt(hex.slice(n, n + 2), 16));
    return Math.round(x + (y - x) * k).toString(16).padStart(2, "0");
  });
  return `#${mix.join("")}`;
}

const WEIGHTS = { Regular: 400, Medium: 500, SemiBold: 600, Bold: 700 };
const phone = (name) => {
  const { color, fontSize, fontFamily } = surfaces.frontText[name];
  return { color, size: fontSize, weight: WEIGHTS[fontFamily.match(/[A-Z][A-Za-z]+$/)[0]] };
};
// what all of it shares, then what the one rule sets itself
const web = (selector) => {
  const rule = { ...cssRule(".front-text"), ...(selector && cssRule(selector)) };
  return { color: rule.color, size: parseFloat(rule["font-size"]), weight: Number(rule["font-weight"]) };
};

// White is hardest to read where the gradient is lightest, so each text is held
// to the furthest point it reaches along it (0 top left, 1 bottom right) in any
// state its screen has: on the smallest screen (320x568), and on the largest
// (440x956 on the phone, 2560x1440 on the web). The last number is the contrast
// measured when white was chosen; falling more than 0.05 below it fails. The
// places are measured by hand: move text on these screens, measure them again
// and write them here, and leave the last number as it is. The soft blobs on
// the gradient are not counted; near the top right they cost up to about 0.3.
const SLACK = 0.05;
const PLACES = [
  ["phone landing tagline", phone("tagline"), 0.477, 0.485, 3.09],
  ["phone landing legal line", phone("link"), 0.976, 0.945, 2.20],
  ["phone tagline", phone("tagline"), 0.455, 0.482, 3.12],
  ["phone form title", phone("title"), 0.457, 0.464, 3.17],
  ["phone helper text", phone("body"), 0.677, 0.594, 2.71],
  ["phone confirmation title", phone("successTitle"), 0.573, 0.542, 2.92],
  ["phone error", phone("body"), 0.864, 0.646, 2.38],
  ["phone resend line", phone("body"), 0.792, 0.634, 2.50],
  ["phone links", phone("link"), 0.960, 0.821, 2.22],
  ["phone legal line", phone("body"), 0.890, 0.796, 2.33],
  ["web landing tagline", web(".front-tagline"), 0.53, 0.51, 3.04],
  ["web landing legal line", web(), 0.96, 0.83, 2.22],
  ["web tagline", web(".front-tagline"), 0.52, 0.51, 3.06],
  ["web form title", web(".front-title"), 0.54, 0.51, 2.95],
  ["web helper text", web(), 0.60, 0.53, 2.81],
  ["web error", web(), 0.72, 0.56, 2.59],
  ["web resend line", web(), 0.60, 0.53, 2.77],
  ["web links", web(), 0.83, 0.61, 2.38],
  ["web legal line", web(), 0.92, 0.64, 2.29],
];
console.log("\nsigned-out screens: white on the gradient (brand exception)");
console.log(`${"text".padEnd(30)}${"size".padStart(6)}${"small".padStart(8)}${"large".padStart(8)}${"floor".padStart(8)}`);
for (const [name, { color, size, weight }, small, large, measured] of PLACES) {
  const floor = measured - SLACK;
  const ratios = [small, large].map((t) => contrast(color, gradientAt(t)));
  if (Math.min(...ratios) < floor) failures.push(`${name}: ${Math.min(...ratios).toFixed(2)} on the gradient, was ${measured.toFixed(2)} when white was chosen`);
  if (color !== "#FFFFFF" && color !== "#ffffff") failures.push(`${name}: ${color}, but text on the gradient is white`);
  if (!(size >= 15 && weight >= 600)) failures.push(`${name}: ${size}px at weight ${weight}, needs 15 and 600 or more`);
  console.log(`${name.padEnd(30)}${String(size).padStart(6)}${ratios.map((r) => r.toFixed(2).padStart(8)).join("")}${floor.toFixed(2).padStart(8)}`);
}

console.log("\nsigned-out screens: text on white");
// the same screens' text on white: the fields, and the long public pages
const WHITE = [
  ["phone field", surfaces.INK], ["phone placeholder", surfaces.PLACEHOLDER],
  ["web field", cssRule(".front-field").color], ["web placeholder", cssRule(".front-field::placeholder").color],
  ["public page text", cssRule(".front-document").color], ["public page link", cssRule(".front-document a").color],
];
for (const [name, color] of WHITE) {
  const ratio = contrast(color, "#FFFFFF");
  if (ratio < 4.5) failures.push(`${name}: ${color} on white is ${ratio.toFixed(2)}, needs 4.5`);
  console.log(`${`${name} on white`.padEnd(30)}${"4.5".padStart(6)}${ratio.toFixed(2).padStart(8)}`);
}

if (failures.length) {
  console.error(`\n${failures.length} below the minimum:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log(`\nAll ${contrastPairs.length} pairs hold in both schemes, and ${WHITE.length} on white on the signed-out screens. ${PLACES.length} white-on-gradient pairs are no worse than when they were accepted.`);
