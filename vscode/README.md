# Claude Code Setup Lint

Claude Code often ignores a broken config file without telling you. Your MCP server never starts, a
permission rule does nothing, or a subagent never shows up. This extension shows those mistakes as
errors and warnings while you type, in these files:

![An .mcp.json that uses "servers": the extension marks it as an error and offers the quick fix "Rename servers to mcpServers"](https://raw.githubusercontent.com/machinebout/claude-setup-lint/main/vscode/images/2-quick-fix.png)

| File | Examples of what it catches |
| --- | --- |
| `.mcp.json` | a `.mcp.json` inside `.claude/` (never loaded), `servers` instead of `mcpServers`, trailing commas and comments, a server without `command` or `url`, an unknown `type`, a secret typed straight into the file |
| `.claude/settings.json`, `.claude/settings.local.json` | permission rules Claude Code skips or never matches, such as `Write(src/**)` (use `Edit`), `:*` in the middle of a rule, Windows paths, wildcards in an allow rule's tool name; a misspelled hook event; a hook `matcher` written as an array or in lower case (`"bash"`); a hook handler put straight under its event without the `"hooks": [ ]` wrapper (one click quick fix); a hook `timeout` written in milliseconds (it is in seconds); a `matcher` on an event that has no matcher support, such as `Stop`, where it is silently ignored; an `if` on an event that does not evaluate it (the hook never runs) or combining rules with `&&`; `once` in a settings file (ignored there); a command hook with `args` whose `command` is more than the executable name (cannot be spawned); a command or http hook without its `command` or `url`; `mcpServers` put in settings.json, which never reads it; a `statusLine` command with a backslashed Windows path (fails without a visible error under Git Bash) |
| `.claude/agents/**/*.md` (and `agents/` of a plugin) | missing or unclosed frontmatter, empty name or description, invalid names such as `team:reviewer` |
| `skills/**/SKILL.md` | unclosed frontmatter, an empty or too long description, declared arguments that are never used |
| `CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md` | `@path` imports of a file that does not exist (relative paths start from the file's own folder), imports written with backslashes or in quotes (Claude Code does not load those), a CLAUDE.md over the 200 lines the docs advise (shown as information). Paths inside backticks and code blocks are skipped, as Claude Code skips them. New in 0.9.0, editor only for now. |

The rules are the same as in the free command line tool, MCP server and GitHub Action
[claude-setup-lint](https://github.com/machinebout/claude-setup-lint).

## Use

- Open a project that has any of the files above. Problems show in the editor and in the Problems panel.
- Command palette: **Claude Setup Lint: Check this workspace** checks every matching file at once.
- Completion and hover help in `.mcp.json`: every server field explained, and snippets for a local server and a
  remote http server (the schema ships inside the extension, nothing is downloaded).
- Completion and hover help for permission rules in `.claude/settings.json`: example allow, ask and deny rules
  written in the form Claude Code actually matches.
- Hooks: completion for all 35 documented hook events, what each matcher filters on, every hook field, and a
  warning for a misspelled event name such as `PreToolUSE`, which Claude Code skips (it only shows a Settings Warning when a session starts).
- Quick fixes (light bulb or Ctrl+.) for the most common silent failures: `"servers"` renamed to
  `"mcpServers"`; a misspelled hook event renamed to the documented one (`PreToolUSE` to `PreToolUse`,
  `SesionStart` to `SessionStart`); `"type": "http"` added to a server that has a `url` but no type; a trailing comma removed; and a
  `Write(path)` or `Grep(path)` permission rule changed to the `Edit(path)` or `Read(path)` rule that Claude Code
  actually matches.
- Each problem has a rule code (for example `no-mcpservers`) that links to the rule list.

## Screenshots

All taken in VS Code 1.151 on Windows with this extension running (December 2026).

A misspelled hook event (`PreToolUSE`) in `.claude/settings.json`, which Claude Code skips (only a Settings Warning at session start tells you), with
the one click fix, and a `Write(...)` deny rule that never matches:

![Error on PreToolUSE with the quick fix "Rename PreToolUSE to PreToolUse" and the list of valid hook events](https://raw.githubusercontent.com/machinebout/claude-setup-lint/main/vscode/images/3-hook-typo.png)

A subagent named `team:reviewer`, which Claude Code skips because colons are reserved for plugin agents:

![Error on a subagent name that contains a colon](https://raw.githubusercontent.com/machinebout/claude-setup-lint/main/vscode/images/4-subagent-name.png)

The `.mcp.json` error with its hover help:

![Error on "servers" in .mcp.json with the hover text and the Quick Fix link](https://raw.githubusercontent.com/machinebout/claude-setup-lint/main/vscode/images/1-mcp-error.png)

## Troubleshooting guides

Checking a teammate's file without the editor? Paste it into the free
[settings.json validator](https://machinebout.github.io/claude-code-settings-json-validator/): the same permission
and hook rules, run in your browser.

Free guides for the problems this extension catches, each checked against the official Claude Code docs:
[hook not running](https://machinebout.github.io/claude-code-hook-not-running/),
[MCP server not connecting](https://machinebout.github.io/claude-code-mcp-server-not-connecting/),
[permission rule not working](https://machinebout.github.io/claude-code-permission-rule-not-working/),
[subagent not showing up](https://machinebout.github.io/claude-code-subagent-not-showing-up/),
[skill not loading](https://machinebout.github.io/claude-code-skill-not-loading/),
[CLAUDE.md not followed](https://machinebout.github.io/claude-md-not-working/),
[CLAUDE.md @import not working](https://machinebout.github.io/claude-md-import-not-working/),
[AGENTS.md not read](https://machinebout.github.io/claude-code-agents-md-not-read/),
[CLAUDE.md best practices](https://machinebout.github.io/claude-md-best-practices/),
[status line not working](https://machinebout.github.io/claude-code-statusline-not-working/),
[16 common config mistakes](https://machinebout.github.io/claude-code-config-common-mistakes/),
[settings.json not applied](https://machinebout.github.io/claude-code-settings-not-applied/) and
[plugin not loading](https://machinebout.github.io/claude-code-plugin-not-loading/).
All of them, plus install, login, API error and MCP output limit guides, on one page:
[Claude Code troubleshooting](https://machinebout.github.io/claude-code-troubleshooting/).

## Privacy

Everything runs locally inside the editor. The extension sends nothing anywhere and has no dependencies.

## Limits

- "Check this workspace" scans the open workspace. Your user level `~/.claude/settings.json` is checked (with the
  rules for user settings) when you open it in the editor. In `~/.claude.json` (app state) it only flags `permissions`, `hooks` or `env` put there by mistake; Claude Code reads those from `~/.claude/settings.json`. That check is tested outside the editor only.
- Verified by an automated test inside VS Code 1.151 (Windows): the live checks on `.mcp.json`, settings and
  subagent files, each problem on the right line, the `"servers"` to `"mcpServers"` quick fix (0 errors after
  it), the hook event rename (`PreToolUSE` to `PreToolUse`, no hook warning after it), and in settings files the hover help, the completion of hook event names and the warning for `PreToolUSE`.
  The other quick fixes and the `.mcp.json` completion are tested outside the editor only. Please open an issue
  if something looks wrong.
- It knows the config format of Claude Code as documented in December 2026. A new Claude Code release
  may add keys it does not know yet; those are reported as checks, not errors.

## Want it fixed for you?

**Claude Code Setup Audit, US$49 per repository:** you send the repository, and within 3 days you get
a pull request back: fixed config, permission rules for your stack, a tested guard hook against
dangerous commands, a CLAUDE.md written from your real code, and a report of every finding. Late or
not as described: full refund. [See a real sample and order](https://machinebout.github.io/claude-code-setup-audit/).

## Rather set it up yourself?

**Claude Code Team Guardrails, US$19 one time:** four PreToolUse hooks with their tests (dangerous shell
commands, secret files such as `.env` and keys, protected paths, an audit log) that read through the forms a
`Bash(...)` permission rule misses, `.claude/settings.json` presets for 6 stacks, managed settings templates, a
GitHub Actions check, review checklists and a policy template. Plain text, Node.js 18 or later, nothing phones
home. [See what is inside](https://machinebout.github.io/claude-code-team-guardrails/). The command
"Claude Setup Lint: Team guardrails pack" opens the same page.

Not affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic.

## License

MIT
