#!/usr/bin/env node
/**
 * Keeps the original style from coming back inside the app.
 *
 * In-app colours and type come only from theme/tokens.js, through the kits in
 * client/src/ui/ and mobile/components/ui/ (docs/DESIGN.md). So a hex colour,
 * rgba(), a font family, or one of the old style's own classes in an in-app
 * screen or component is a bug, and this fails on it.
 *
 * ALLOWED is the front door: the auth screens, the public web pages, and what
 * they are built from. They keep the original brand permanently. It is a list
 * of files, not of folders, so a new screen is checked unless someone decides
 * otherwise here.
 *
 * It also keeps NativeWind out of the phone app. NativeWind replaces Pressable
 * and drops a `style` given as a function, which is how every pressable in the
 * kit is styled, so on a device buttons lose their fill and height. Jest never
 * loads it, so no test can see that.
 *
 * And it keeps the dark purple panels off the signed-out screens: content there
 * sits directly on the gradient. That one holds for every file, allowed or not.
 *
 *   node .github/scripts/check-in-app-style.mjs
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

const FOLDERS = ["mobile/app", "mobile/components", "client/src/pages", "client/src/components", "client/src/ui"];

const ALLOWED = [
  "mobile/app/(auth)/landing.jsx",
  "mobile/app/(auth)/login.jsx",
  "mobile/app/(auth)/register.jsx",
  "mobile/app/(auth)/forgot-password.jsx",
  "mobile/components/AuthError.jsx",
  "mobile/components/AuthField.jsx",
  "mobile/components/ScreenBackground.jsx",
  "mobile/components/FloatingPetals.jsx",
  "mobile/components/BrandWordmark.jsx",
  "mobile/components/ResendVerification.jsx",
  "client/src/pages/LandingPage.jsx",
  "client/src/pages/LoginPage.jsx",
  "client/src/pages/RegisterPage.jsx",
  "client/src/pages/ForgotPasswordPage.jsx",
  "client/src/pages/ResetPasswordPage.jsx",
  "client/src/pages/VerifyEmailPage.jsx",
  "client/src/pages/PrivacyPolicyPage.jsx",
  "client/src/pages/TermsPage.jsx",
  "client/src/pages/DeleteAccountPage.jsx",
  "client/src/components/AuthError.jsx",
  "client/src/components/BrandWordmark.jsx",
  "client/src/components/PublicDocument.jsx",
  "client/src/components/ResendVerification.jsx",
];

const RULES = [
  ["hex colour", /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/i],
  ["rgb() or rgba()", /\brgba?\(/i],
  ["fontFamily", /fontFamily|font-family/],
  // the CSS function; mobile's expo-linear-gradient package draws the wash
  ["linear-gradient", /(?<!expo-)linear-gradient/],
  ["text-white", /text-white/],
];

// the old frosted panel, by colour, constant and class
const PANEL = /rgba\(\s*52\s*,\s*38\s*,\s*86|PANEL_BG|surface-panel/;
const PANEL_FOLDERS = ["mobile/app", "mobile/components", "mobile/context", "mobile/lib", "mobile/theme", "mobile/__tests__", "client/src"];

const filesIn = (folders) => folders.flatMap((folder) =>
  readdirSync(resolve(REPO, folder), { recursive: true })
    .map((f) => `${folder}/${String(f).replaceAll("\\", "/")}`)
    .filter((f) => /\.(jsx?|tsx?|css)$/.test(f))).sort();
const files = filesIn(FOLDERS);

const found = [];
for (const file of files) {
  if (ALLOWED.includes(file)) continue;
  readFileSync(resolve(REPO, file), "utf8").split("\n").forEach((line, i) => {
    for (const [name, pattern] of RULES) {
      if (pattern.test(line)) found.push(`${file}:${i + 1}  ${name}  ${line.trim().slice(0, 90)}`);
    }
  });
}
for (const file of filesIn(PANEL_FOLDERS)) {
  readFileSync(resolve(REPO, file), "utf8").split("\n").forEach((line, i) => {
    if (PANEL.test(line)) found.push(`${file}:${i + 1}  dark panel  ${line.trim().slice(0, 90)}`);
  });
}
// the config that would load NativeWind, and the prop only it reads (on every
// phone file: the auth screens are not excused from this one)
for (const file of ["mobile/babel.config.js", "mobile/metro.config.js"]) {
  readFileSync(resolve(REPO, file), "utf8").split("\n").forEach((line, i) => {
    if (/nativewind/i.test(line)) found.push(`${file}:${i + 1}  nativewind  ${line.trim().slice(0, 90)}`);
  });
}
for (const file of files.filter((f) => f.startsWith("mobile/"))) {
  readFileSync(resolve(REPO, file), "utf8").split("\n").forEach((line, i) => {
    if (/\bclassName\s*=/.test(line)) found.push(`${file}:${i + 1}  className  ${line.trim().slice(0, 90)}`);
  });
}
// an entry for a file that is gone would quietly excuse the next one of that name
const stale = ALLOWED.filter((f) => !files.includes(f));

console.log(`  ${files.length} files checked, ${ALLOWED.length} allowed to keep the original brand`);
for (const f of found) console.log(`  FAIL  ${f}`);
for (const f of stale) console.log(`  FAIL  ${f} is on the allow-list but does not exist`);
if (found.length || stale.length) {
  console.log("\n  use the tokens in theme/tokens.js and the ui/ kits, and plain style objects on the phone (docs/DESIGN.md)");
  process.exit(1);
}
console.log("  no in-app file sets its own colours or fonts, no file has the old dark panel, and the phone app has no NativeWind");
