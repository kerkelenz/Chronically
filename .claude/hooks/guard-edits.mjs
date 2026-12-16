#!/usr/bin/env node
/**
 * PreToolUse guard for file edits (Edit, Write, MultiEdit, NotebookEdit).
 *
 * - A migration that already exists on origin/develop or origin/main has run
 *   beyond this machine (staging applies it at boot), so it must never change:
 *   write a new migration instead (CLAUDE.md, Layout). Brand-new files pass.
 * - .env files hold secrets and this is a public repo. .env.example is the
 *   committed template and stays editable.
 *
 * Exit 2 blocks the edit and shows stderr to Claude. Anything this script
 * can't determine (no git, no remote ref) is allowed, never blocked.
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve, relative, basename } from "node:path";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

let raw = "";
for await (const chunk of process.stdin) raw += chunk;
let target = "";
try {
  const input = JSON.parse(raw.replace(/^﻿/, ""))?.tool_input ?? {}; // PowerShell 5.1 pipes add a BOM
  target = input.file_path ?? input.notebook_path ?? "";
} catch {
  process.exit(0);
}
if (!target || typeof target !== "string") process.exit(0);

// Git Bash style /c/Projects/... → C:/Projects/... so path maths works on Windows
if (process.platform === "win32") target = target.replace(/^\/([a-zA-Z])\//, "$1:/");
const rel = relative(REPO, resolve(REPO, target)).replace(/\\/g, "/");

const block = (reason) => {
  process.stderr.write(`Blocked: ${reason}\n`);
  process.exit(2);
};

const name = basename(rel);
if (/^\.env(\..*)?$/i.test(name) && name.toLowerCase() !== ".env.example") {
  block("No secrets in files — this is a public repo. Edit .env.example instead, and ask Kevin to set real values himself.");
}

if (/^server\/migrations\//i.test(rel)) {
  const shipped = ["origin/develop", "origin/main"].some((ref) => {
    try {
      execFileSync("git", ["cat-file", "-e", `${ref}:${rel}`], { cwd: REPO, stdio: "ignore", timeout: 3000 });
      return true;
    } catch {
      return false; // not on that ref, or the lookup failed: allow
    }
  });
  if (shipped) block(`${rel}: This migration has already run beyond your machine — write a new migration instead (CLAUDE.md, Layout).`);
}

process.exit(0);
