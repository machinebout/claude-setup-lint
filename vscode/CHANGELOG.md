# Changelog

## 0.15.1

README links the free settings.json validator page (same permission and hook rules, in the browser). No change to the checks.

## 0.15.0

New hook checks from the hooks reference (common fields, command and http hook fields, exec form note): `if-wrong-event` (an `if` on an event other than PreToolUse, PostToolUse, PostToolUseFailure, PermissionRequest, PermissionDenied or PreSkillShellCommand: the hook does not run), `if-combined` (`&&` or `||` between rules), `once-ignored` (`once` is honored only in skill frontmatter), `exec-command-space` (with `args`, `command` must be the executable only), `handler-missing` (command hook without `command`, http hook without `url`). Same rules as the command line tool 0.5.2 (parity test). Verified in VS Code 1.151.1.

## 0.14.0

New warnings `timeout-ms` (a hook `timeout` of 1000 or more: the field is in seconds, so 5000 is about 83 minutes) and `matcher-ignored` (a `matcher` on an event without matcher support, such as `Stop` or `UserPromptSubmit`, is silently ignored and the hook runs on every occurrence). Source: hooks reference, matcher table and common fields. Verified in VS Code 1.151.1.

## 0.13.0

New error `hook-bare-handler`: a hook handler (`{"type": "command", "command": ...}`) placed straight under its event instead of inside a matcher group's `"hooks"` array, so it defines nothing to run (hooks reference, "Configuration": three levels of nesting). Quick fix "Wrap it in a matcher group" turns it into `{"hooks": [ ... ]}`, which runs on every occurrence of the event. New error `hook-no-handlers` for a matcher group without a `"hooks"` array. Verified in VS Code 1.151.1: the error on the right line, the quick fix offered and applied, no hook error after it.

## 0.12.0

New command "Claude Setup Lint: Team guardrails pack (paid hooks and presets)", a second button on the result of "Check this workspace" and a fifth walkthrough step, all opening the page of the US$19 Team Guardrails pack (hooks, presets, CI check). No change to the checks.

## 0.11.2

New warning `claude-json-settings`: `permissions`, `hooks` or `env` at the top of `~/.claude.json`, which holds app state; Claude Code reads them from `~/.claude/settings.json` (Debug your configuration docs). Unit tested outside the editor only (the test would have to write a real `~/.claude.json`).

## 0.11.1

- New error `mcp-in-dot-claude`: a `.mcp.json` inside `.claude/`, where Claude Code never loads it (Debug your configuration docs). Verified inside VS Code 1.151.
- README links the common config mistakes guide; 27 free guides.

## 0.11.0

New checks in settings files, from the Claude Code docs page Debug your configuration (read 19 Dec 2026):
- `matcher-array` (error): a hook `matcher` that is an array instead of one string. Under PreToolUse, PermissionRequest or PreSkillShellCommand none of the file's other hooks load either.
- `matcher-case` (warning): a matcher such as `"bash"`; matching is case sensitive, tool names are capitalized.
- `settings-mcpservers` (warning): `mcpServers` in settings.json, which does not read that key.
Verified inside VS Code 1.151 (all three on the right lines).

## 0.10.0

- New warning `statusline-backslash`: a `statusLine` command in settings with a Windows path written with backslashes. Per the Claude Code status line docs, on Windows the command runs through Git Bash when it is installed, which reads backslashes as escape characters, so it fails without a visible error. Verified inside VS Code 1.151 (warning on the command line).
- README links the status line guide; 26 free guides.

## 0.9.2

README links the new CLAUDE.md best practices guide; 25 free guides. No change to the checks.

## 0.9.1

README and walkthrough: links to two new free guides (CLAUDE.md @import not working, AGENTS.md not read), 24 guides in total. No change to the checks.

## 0.9.0

- New: checks for `CLAUDE.md`, `CLAUDE.local.md` and `AGENTS.md` (from the Claude Code memory docs, read
  19 Dec 2026): `@path` imports of a missing file (`import-missing`), imports with backslashes (`import-backslash`)
  or in quotes (`import-quoted`), and an information note for a CLAUDE.md over 200 lines (`claudemd-size`). Code
  spans and fenced blocks are skipped. Only tokens that clearly name a file are checked, so `@scope/package`
  names and `@mentions` are left alone.
- Verified inside VS Code 1.151: a CLAUDE.md with one existing and one missing import shows exactly one warning,
  on the line of the missing import.

## 0.8.3

New "Get started" walkthrough (Welcome page): open a config file, check the workspace, the free guides, the
setup audit. Verified inside VS Code 1.151: the walkthrough is registered and opens. No change to the checks.

## 0.8.2

Store listing only: description now mentions hooks, more search keywords, README links the Claude Code
troubleshooting hub (22 free guides). No change to the checks.

## 0.8.1

README only: corrected. Claude Code does report an unknown hook event name as a Settings Warning when a session
starts (and in `claude doctor`); the earlier text said it gave no message. Links to seven free troubleshooting guides.

## 0.8.0

- New error `hook-event`: a hook listed under an event name Claude Code does not know (for example `PreToolUSE`
  or `SesionStart`) never runs. The error names the closest documented event.
- New quick fix: rename that event to the documented one. Verified inside VS Code 1.151 (Windows): after the fix
  the file has `PreToolUse` and no hook warning is left.
- README: screenshots taken in VS Code 1.151 with the extension running.

## 0.7.2

README only: a second test inside VS Code 1.151 confirmed the settings schema (hover help, hook event completion
and the warning for a misspelled event such as `PreToolUSE`). The first run had checked before VS Code's JSON
support had started.

## 0.7.1

- Permission rule problems now sit on the line of the rule, not on the first line.
- First automated test inside a real VS Code (1.151, Windows): live checks, line placement and the
  `"servers"` quick fix pass. The bundled schemas' warnings did not show in that run (see Limits in the README).

## 0.7.0

Hooks in settings files: completion and hover help for all 35 hook events documented for Claude Code (December
2026), what each matcher filters on, and every hook field (`timeout` is in seconds). Warnings for a misspelled
event name such as `PreToolUSE` (Claude Code skips it without a message), an unknown hook `type`, and a hook
without `type`.

## 0.6.0

- Your user settings file `~/.claude/settings.json` is now checked with the rules for user settings (there a
  single leading slash in a path rule points into `~/.claude`, not into your project).
- The extension also starts when you open any JSON file, so a settings file opened on its own is checked too.

## 0.5.0

Two more quick fixes in `.mcp.json`: add `"type": "http"` to a server that has a `url` but no type (Claude Code
would read it as a local server and fail), and remove a trailing comma that makes the whole file unreadable.

## 0.4.0

Completion and hover help for permission rules in `.claude/settings.json` and `.claude/settings.local.json`
(bundled schema, no download): what allow, ask and deny do, the order Claude Code applies them, and example
rules in the form Claude Code actually matches. Every example passes the linter's own rules.

## 0.3.0

- Completion and hover help in `.mcp.json` (bundled schema, no download): every server field explained, plus
  ready snippets for a local server and a remote http server.
- `.mcp.json` problems now sit on the line of the server they are about, not on the first line.

## 0.2.0

Quick fixes (light bulb, or Ctrl+.): rename `"servers"` to `"mcpServers"` in `.mcp.json`, and change
`Write(...)`, `MultiEdit(...)`, `NotebookEdit(...)` rules to `Edit(...)` and `Grep(...)`, `Glob(...)` rules to
`Read(...)` in settings files, where Claude Code would otherwise skip the rule.

## 0.1.0

First release: live checks for `.mcp.json`, `.claude/settings.json`, `.claude/settings.local.json`,
subagent files and `SKILL.md` files, plus the command "Check this workspace".
