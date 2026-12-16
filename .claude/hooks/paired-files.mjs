#!/usr/bin/env node
/**
 * Paired-file check, run while Claude works rather than only in CI.
 *
 * - PostToolUse (Edit/Write/MultiEdit): if the edited file is one side of a
 *   pair, run .github/scripts/check-paired-files.mjs. On drift, exit 2 so its
 *   output reaches Claude straight away and the other side gets fixed.
 * - Stop: run the same check, so a session can't end with the apps out of
 *   sync. When stop_hook_active is true Claude is already continuing because
 *   of this hook, so exit 0 rather than loop.
 *
 * The pair list is read out of the CI script, never copied here: every quoted
 * mobile/... or client/... path in it is one side of a pair (including the
 * partial METRIC_LABELS pair).
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve, relative } from "node:path";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CHECK = resolve(REPO, ".github", "scripts", "check-paired-files.mjs");

let raw = "";
for await (const chunk of process.stdin) raw += chunk;
let input;
try {
  input = JSON.parse(raw.replace(/^﻿/, "")); // PowerShell 5.1 pipes add a BOM
} catch {
  process.exit(0);
}

const runCheck = () => {
  try {
    execFileSync(process.execPath, [CHECK], { cwd: REPO, encoding: "utf8", timeout: 5000 });
    return null;
  } catch (e) {
    return (e.stdout || e.message || "").trim();
  }
};

if (input.hook_event_name === "Stop") {
  if (input.stop_hook_active) process.exit(0);
  const drift = runCheck();
  if (drift) {
    process.stderr.write(`Paired files are out of sync — make both sides byte-identical before finishing (CLAUDE.md, Invariants):\n${drift}\n`);
    process.exit(2);
  }
  process.exit(0);
}

// PostToolUse: only when one side of a pair was touched
let target = input.tool_input?.file_path ?? "";
if (!target || typeof target !== "string") process.exit(0);
if (process.platform === "win32") target = target.replace(/^\/([a-zA-Z])\//, "$1:/");
const rel = relative(REPO, resolve(REPO, target)).replace(/\\/g, "/");

let paired;
try {
  paired = new Set(readFileSync(CHECK, "utf8").match(/(?<=")(?:mobile|client)\/[^"]+(?=")/g) ?? []);
} catch {
  process.exit(0);
}
const isPaired = [...paired].some((p) => p.toLowerCase() === rel.toLowerCase());
if (!isPaired) process.exit(0);

const drift = runCheck();
if (drift) {
  process.stderr.write(`${rel} is one side of a pair and the pair now differs — copy the change to the other side (CLAUDE.md, Invariants):\n${drift}\n`);
  process.exit(2);
}
process.exit(0);
