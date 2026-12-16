#!/usr/bin/env node
/**
 * PreToolUse guard for shell commands (Bash and PowerShell tools).
 *
 * CLAUDE.md, Workflow: commit locally when asked, never push. Pushing, pull
 * requests and remotes are Kevin's call. This also keeps secrets out of the
 * index (public repo) and keeps commit hooks from being skipped.
 *
 * Exit 2 blocks the command and shows stderr to Claude; exit 0 lets it run.
 * Matching is done on parsed words, not substrings, so `git log --grep push`
 * and `git commit -m "push notifications"` pass while `git -C . push` doesn't.
 */
const PUSH_REASON = "Pushing and PRs are Kevin's call — commit locally and report.";
const SECRET_REASON = "Public repo, no secrets in files — never force-add, or add .env files or server/scripts/ (CLAUDE.md, Constraints).";
const VERIFY_REASON = "Don't skip commit hooks with --no-verify — fix what they flag instead.";

// git options that take a separate value before the subcommand
const GIT_OPTS_WITH_VALUE = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--exec-path", "--config-env"]);
// words that run the next word as the command
const WRAPPERS = new Set(["sudo", "env", "command", "exec", "time", "nohup", "xargs", "&", "call", "noglob"]);
// programs that run a quoted string as a script: `bash -c "git push"`
const SHELLS = new Set(["bash", "sh", "zsh", "dash", "powershell", "pwsh", "cmd", "eval", "iex", "invoke-expression"]);
const GH_REPO_WRITES =new Set(["create", "delete", "edit", "fork", "rename", "archive", "unarchive", "sync", "set-default"]);

/**
 * Split a command line into words and separators, honouring quotes. Each word
 * is { text, quoted }; separators (&& || ; | & newline, subshell brackets and
 * backticks) come back as { sep: true }.
 */
function tokenize(cmd) {
  const out = [];
  let word = "";
  let quoted = false;
  let started = false;
  const flush = () => {
    if (started) out.push({ text: word, quoted });
    word = ""; quoted = false; started = false;
  };
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (ch === "'" || ch === '"') {
      const end = cmd.indexOf(ch, i + 1);
      const stop = end === -1 ? cmd.length : end;
      word += cmd.slice(i + 1, stop);
      quoted = true; started = true;
      i = stop;
    } else if (/\s/.test(ch) && ch !== "\n") {
      flush();
    } else if ("\n;|&()`".includes(ch) || (ch === "$" && cmd[i + 1] === "(")) {
      flush();
      // a lone "&" is PowerShell's call operator or a background job: both separate commands
      out.push({ sep: true });
      if (ch === "$") i++;
    } else {
      word += ch; started = true;
    }
  }
  flush();
  return out;
}

const base = (w) => w.replace(/^.*[\\/]/, "").replace(/\.exe$/i, "").toLowerCase();
const isEnvFile = (w) => /(^|[\\/])\.env(\.[^\\/]*)?$/i.test(w) && !/(^|[\\/])\.env\.example$/i.test(w);

function checkGit(args) {
  let i = 0;
  while (i < args.length && args[i].startsWith("-")) {
    const opt = args[i].split("=")[0];
    i += GIT_OPTS_WITH_VALUE.has(opt) && !args[i].includes("=") ? 2 : 1;
  }
  const sub = args[i];
  const rest = args.slice(i + 1);
  if (sub === "push") return PUSH_REASON;
  if (sub === "remote" && ["add", "set-url", "remove", "rm", "rename"].includes(rest.find((a) => !a.startsWith("-")))) return PUSH_REASON;
  if (sub === "add") {
    if (rest.some((a) => a === "--force" || /^-[a-zA-Z]*f/.test(a) && !a.startsWith("--"))) return SECRET_REASON;
    if (rest.some((a) => isEnvFile(a) || /(^|[\\/])server[\\/]scripts([\\/]|$)/i.test(a))) return SECRET_REASON;
  }
  if (sub === "commit" && rest.some((a) => a === "--no-verify" || a === "-n")) return VERIFY_REASON;
  return null;
}

function checkGh(args) {
  const [group, action] = args.filter((a) => !a.startsWith("-"));
  if (group === "pr" && ["create", "merge"].includes(action)) return PUSH_REASON;
  if (group === "repo" && GH_REPO_WRITES.has(action)) return PUSH_REASON;
  return null;
}

/**
 * Heredoc bodies (`<<'EOF' … EOF`) and PowerShell here-strings (`@' … '@`)
 * are data written to a file or a pipe, not commands — prose that mentions
 * `git push` inside them must not count. The line that opens them still does.
 */
function stripDocuments(cmd) {
  const lines = cmd.split("\n");
  const kept = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const heredoc = line.match(/<<-?\s*(['"]?)([A-Za-z_]\w*)\1/);
    const hereString = /@(['"])\s*$/.test(line) ? line.match(/@(['"])\s*$/)[1] : null;
    // drop the here-string's opening quote too, or it would swallow the rest of the command
    kept.push(hereString ? line.replace(/@['"]\s*$/, "HERESTRING") : line);
    if (heredoc) {
      const end = heredoc[2];
      while (i + 1 < lines.length && lines[i + 1].replace(/^\t+/, "").trimEnd() !== end) i++;
      i++; // the terminator line itself
    } else if (hereString) {
      while (i + 1 < lines.length && !lines[i + 1].startsWith(hereString + "@")) i++;
      if (i + 1 < lines.length) kept.push(lines[++i].slice(2)); // whatever follows '@ on that line
    }
  }
  return kept.join("\n");
}

function check(cmd, depth = 0) {
  const tokens = tokenize(stripDocuments(cmd).replace(/[ \t\r]+/g, " ").trim());
  const segments = [[]];
  for (const t of tokens) t.sep ? segments.push([]) : segments.at(-1).push(t);
  for (const seg of segments) {
    let k = 0;
    while (k < seg.length && (WRAPPERS.has(seg[k].text) || /^[A-Za-z_]\w*=/.test(seg[k].text))) k++;
    const words = seg.slice(k).map((t) => t.text);
    if (!words.length) continue;
    const prog = base(words[0]);
    const reason = prog === "git" ? checkGit(words.slice(1)) : prog === "gh" ? checkGh(words.slice(1)) : null;
    if (reason) return reason;
    // `bash -c "git push"`, `powershell -Command "git push"`: look inside the quoted script.
    // Other quoted strings are data (an echo, a JSON fixture) and are left alone.
    if (SHELLS.has(prog) && depth < 3) {
      for (const t of seg) {
        if (t.quoted && /\b(git|gh)\b/.test(t.text)) {
          const inner = check(t.text, depth + 1);
          if (inner) return inner;
        }
      }
    }
  }
  return null;
}

let raw = "";
for await (const chunk of process.stdin) raw += chunk;
let command = "";
try {
  command = JSON.parse(raw.replace(/^﻿/, ""))?.tool_input?.command ?? ""; // PowerShell 5.1 pipes add a BOM
} catch {
  process.exit(0); // nothing we can read: let the permission rules decide
}
const reason = typeof command === "string" ? check(command) : null;
if (reason) {
  process.stderr.write(`Blocked: ${reason}\n`);
  process.exit(2);
}
process.exit(0);
