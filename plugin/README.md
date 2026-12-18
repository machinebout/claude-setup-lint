# Setup Lint (Claude Code plugin)

Checks the Claude Code config files of the project you are working in for the mistakes that fail quietly: an MCP
server that never loads, a subagent file Claude Code skips, a permission rule that does nothing, a secret typed
into a file that is shared through git.

## What it adds

- An MCP server named `setup-lint` with two read-only tools: `check_project` (the whole project) and `check_text`
  (the text of one file, before it is saved).
- A skill, `/setup-lint:check-setup`, that runs the check, lists the findings and proposes the smallest fix for
  each error. It edits nothing until you agree.

## Install

```
/plugin marketplace add machinebout/claude-setup-lint
/plugin install setup-lint@machinebout-tools
```

## What you need

Node.js 18 or later on your PATH. The server ships inside the plugin (`server/`, a copy of this repository's `bin`
and `lib`) and is started with `node`: nothing is downloaded at start, it has no dependencies and it makes no
network requests.

## What was tested

- The plugin passes `claude plugin validate --strict`.
- The server passes 26 protocol checks over stdio and was checked with the official MCP Inspector client.
- Live session, 18 December 2026: Claude Code 2.1.337 on Windows 10, headless (`claude -p`), plugin folder loaded
  with `--plugin-dir`, project folder with two planted mistakes. `/setup-lint:check-setup` called `check_project`,
  and both mistakes came back (`no-mcpservers`, `name-colon`). Nothing was edited.
- The same test is why the server is bundled: version 0.4.0 of the plugin started it with `npx` and a download, and
  on that machine it did not answer within Claude Code's 30 second connection limit.
- Not tested: the two `/plugin` install lines above, macOS and Linux, and the edit step of the skill (the headless
  run has nobody to agree to an edit).

What the checks cover, and their limits, are in the [main README](https://github.com/machinebout/claude-setup-lint).

Want the whole setup reviewed for you? The [Claude Code Setup Audit](https://machinebout.github.io/claude-code-setup-audit/) returns a pull request with the config corrected, permission rules, a guard hook and a report of every finding (US$49 per repository).

MIT licence. Made by Machine Bout. An independent tool, not affiliated with or endorsed by Anthropic.
