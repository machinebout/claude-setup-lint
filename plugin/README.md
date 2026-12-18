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

Node.js 18 or later. The server is started with `npx` from a fixed version of this repository, has no
dependencies and makes no network requests of its own.

## What was tested

The plugin passes `claude plugin validate --strict`. The server passes 26 protocol checks over stdio and was
checked with the official MCP Inspector client. The plugin was not run inside a Claude Code session by us.

What the checks cover, and their limits, are in the [main README](https://github.com/machinebout/claude-setup-lint).

MIT licence. Made by Machine Bout. An independent tool, not affiliated with or endorsed by Anthropic.
