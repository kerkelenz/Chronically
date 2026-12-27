#!/usr/bin/env node
/**
 * Keeps the in-app colours readable in both schemes.
 *
 * Computes the WCAG contrast of every pair in contrastPairs
 * (client/src/theme/tokens.js, whose mobile copy is byte-identical), light and
 * dark, prints the table, and fails when one is below its minimum. The fix is
 * always the token, in both files, never the component.
 *
 * Then the signed-out screens, where text sits directly on the brand gradient
 * and its background depends on its place. The colours and sizes are read from
 * mobile/theme/surfaces.js and client/src/index.css, the gradient from the
 * screens themselves.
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

// ── signed-out screens: text on the gradient ────────────────────────────────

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

const ios = (name) => ({ color: surfaces.frontText[name].color, size: surfaces.frontText[name].fontSize, bold: /Bold/.test(surfaces.frontText[name].fontFamily) });
// a rule with its own size, or the page's colour at the size the page gives it
const web = (selector, size) => {
  const rule = cssRule(selector);
  return { color: rule.color, size: size ?? parseFloat(rule["font-size"]), bold: Number(rule["font-weight"]) >= 700 };
};

// Where each text sits, as the part of the way along the gradient (0 top left,
// 1 bottom right) its first and last edge reach: over 320x568 and 440x956 on the
// phone, and 320x460 to 2560x1440 on the web, in every state a screen has. Move
// text on these screens and these need measuring again. The soft blobs drawn on
// the gradient are not counted: they take up to about 0.5 off a ratio near the
// top, which is why the tagline is ink and not large white.
const PLACES = [
  ["phone tagline", ios("tagline"), 0.14, 0.49],
  ["phone landing tagline", ios("body"), 0.36, 0.53],
  ["phone form title", ios("title"), 0.25, 0.47],
  ["phone helper text", ios("body"), 0.29, 0.52],
  ["phone confirmation title", ios("successTitle"), 0.26, 0.54],
  ["phone confirmation text", ios("successBody"), 0.34, 0.6],
  ["phone error", ios("error"), 0.49, 0.68],
  ["phone resend message", ios("body"), 0.43, 0.66],
  ["phone links", ios("link"), 0.43, 1],
  ["phone legal line", ios("legal"), 0.67, 1],
  ["web tagline", web(".front-tagline"), 0.17, 0.52],
  ["web landing tagline", web(".front", 14), 0.35, 0.54],
  ["web form title", web(".front-title"), 0.24, 0.56],
  ["web helper, confirmation", web(".front", 12), 0.35, 0.64],
  ["web error", web(".front", 12), 0.43, 0.73],
  ["web resend message", web(".front", 12), 0.43, 0.69],
  ["web links", web(".front", 12), 0.54, 0.86],
  ["web legal line", web(".front", 12), 0.56, 0.96],
];
console.log(`\n${"text on the gradient".padEnd(30)}${"needs".padStart(6)}${"first".padStart(8)}${"last".padStart(8)}`);
for (const [name, { color, size, bold }, from, to] of PLACES) {
  const min = size >= 24 || (size >= 18 && bold) ? 3 : 4.5;
  const ends = [from, to].map((t) => contrast(color, gradientAt(t)));
  if (Math.min(...ends) < min) failures.push(`${name}: ${color} at ${size}px is ${Math.min(...ends).toFixed(2)}, needs ${min}`);
  console.log(`${name.padEnd(30)}${min.toFixed(1).padStart(6)}${ends.map((r) => r.toFixed(2).padStart(8)).join("")}`);
}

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
console.log(`\nAll ${contrastPairs.length} pairs hold in both schemes, and ${PLACES.length + WHITE.length} on the signed-out screens.`);
