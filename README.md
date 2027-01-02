# claude-setup-lint

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-machinebout-claude-setup-lint-8a25093f/badge.svg)](https://www.tensorblock.co/mcp/servers/github-machinebout-claude-setup-lint-8a25093f)

A small command line tool that checks the Claude Code config files of a project for the mistakes that fail
quietly: a server that never loads, a subagent file Claude Code skips, a secret committed to git.

No dependencies. Three ways to run it: a command, a GitHub Action, and an MCP server that lets Claude Code
check its own setup.

[![GitHub Marketplace](https://img.shields.io/badge/GitHub%20Marketplace-Claude%20Setup%20Lint-2ea44f?logo=github)](https://github.com/marketplace/actions/claude-setup-lint) [![Listed in ToolIndex](https://toolindex.org/badges/toolindex.svg)](https://toolindex.org/)

On GitHub, two lines in a workflow ([Use it in CI](#use-it-in-ci)) check every push and pull request: each finding
shows as an annotation on its file and line, and the run gets a summary like this one (a real run of this repo's own
self-test on GitHub Actions):

![Job summary of a Claude Setup Lint run on GitHub Actions](https://raw.githubusercontent.com/machinebout/claude-setup-lint/main/images/action-summary.png)

```
$ claude-setup-lint --quiet
.mcp.json
  ERROR  "api": has a "url" but no "type". Claude Code reads an entry with no type as a stdio server, so this is a configuration error. Add "type": "http".  [url-no-type]
  CHECK  "api": looks like a secret typed straight into the file. A project .mcp.json is shared through version control: reference a variable such as ${API_KEY} instead.  [secret-literal]

.claude/agents/team/reviewer.md
  ERROR  line 2: The name contains a colon. Colons are reserved for plugin agents, and Claude Code skips the file.  [name-colon]

2 files checked: 2 errors, 1 check.
```

## Run it

You need Node.js 18 or later.

```
npx https://github.com/machinebout/claude-setup-lint/archive/refs/tags/v0.5.4.tar.gz
```

Or download this repository and run `node bin/cli.js path/to/project`.

## In your editor (VS Code, Cursor, VSCodium)

The same checks as you type, as errors and warnings in the editor and the Problems panel. Source in
[`vscode/`](vscode/). Install: download `claude-setup-lint-0.15.1.vsix` from the
[editor release](https://github.com/machinebout/claude-setup-lint/releases/tag/vscode-v0.15.1), then in the
editor open the Extensions view, click the `...` menu, choose "Install from VSIX..." and pick the file.
Command palette: "Claude Setup Lint: Check this workspace". Quick fixes for the common silent failures.
Verified by an automated test inside VS Code 1.151 (Windows): live checks, line placement and the
`"servers"` to `"mcpServers"` quick fix, and in settings files the hover help, hook event completion and the
warning for a misspelled hook event.

The address names a version on purpose: npx keeps a copy of what it downloaded from an address, so a fixed
version gives the same result every time. Newer versions are listed under Tags.

```
claude-setup-lint [folder] [--strict] [--json] [--quiet]

  --strict   exit with code 1 on CHECK findings too, not only on ERROR
  --json     print the findings as JSON
  --quiet    print only files that have a finding
```

Exit code: `0` no errors, `1` errors found, `2` the folder does not exist.

## What it reads

| File | What |
| :- | :- |
| `.mcp.json` | project MCP servers |
| `.claude/settings.json`, `.claude/settings.local.json` | the `permissions` rules (allow, ask, deny) and the `hooks` block |
| `.claude/agents/**/*.md` | project subagents |
| `.claude/skills/**/SKILL.md` | project skills |
| `CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md`, `.claude/CLAUDE.md` | `@` imports and length (since v0.5.4) |
| `agents/**/*.md`, `skills/**/SKILL.md` | the subagents and skills of a plugin, only when `.claude-plugin/plugin.json` exists |

## What it catches

**CLAUDE.md, CLAUDE.local.md, AGENTS.md** (from code.claude.com/docs/en/memory)
- CHECK `import-missing`: an `@path` import that points at no file, so nothing is imported. Relative paths start from the folder of the file, not the working directory. Imports under `~/` are personal files and are not checked.
- CHECK `import-quoted`: a path wrapped in quotes is not imported at all.
- CHECK `import-backslash`: on Windows, import paths need forward slashes.
- INFO `claudemd-size`: more than 200 lines; the docs advise under 200 per CLAUDE.md.
- Code spans, fenced code and package names such as `@scope/package` are left alone.

**.mcp.json**

- a `url` without a `type`, which Claude Code reads as a local (stdio) server
- a missing `command` or `url`, an unknown `type`, the deprecated `sse` transport
- reserved server names (`workspace`, `claude-in-chrome`, `computer-use`, `Claude Preview`, `Claude Browser`)
- credential variables such as `${ANTHROPIC_API_KEY}` in a remote server's url or headers, which are read as empty
- `$VAR` written without braces, and `${CLAUDE_PROJECT_DIR}` without the `:-.` default
- a secret typed straight into a file that is shared through git
- a `timeout` below 1000 ms, `oauth.scopes` written as a list, an `authServerMetadataUrl` without https
- values that start or end with whitespace or hide an invisible character
- invalid JSON, with a hint for trailing commas and comments

**Subagent files**

- no frontmatter block, or one that is never closed
- a name that makes Claude Code skip the file (a colon, a leading hyphen, more than 256 characters)
- a missing name or description
- a field written in the wrong case or style (`Tools`, `permission_mode`, `max-turns`), which is ignored without an error
- tools that are removed from every subagent even when listed
- a tool listed under both `tools` and `disallowedTools`
- `permissionMode`, `hooks` or `mcpServers` in a plugin subagent, where they are ignored
- an empty system prompt

**Permission rules in settings.json**

- rules that silently do nothing: a path on `Write`, `Grep` or `Glob`, a `command:` or `file_path:` prefix
- allow rules Claude Code skips: a wildcard in the tool name, an `mcp__` rule with brackets
- `:*` used anywhere but the very end of a Bash rule
- allow rules that are wider than they look (`Bash(git *)`, a runner such as `npx *`, a missing space before `*`)
- one leading slash mistaken for an absolute path, and Windows paths
- `WebFetch` rules without the `domain:` prefix, or with a protocol or path

**Hooks in settings.json** (since 0.5)

- a hook event Claude Code does not know (`PreToolUSE`), with the closest real name
- a hook handler put straight under its event instead of inside a matcher group's `hooks` list, and a matcher group with no `hooks` list: nothing runs
- a `matcher` written as an array, or with a lower case tool name (`bash`)
- a hook `timeout` written in milliseconds (the field is in seconds), and a `matcher` on an event that has no matcher support (silently ignored)
- an `if` on an event that does not evaluate it (the hook never runs), or rules joined with `&&` / `||` in `if`; `once` in a settings file (ignored there)
- a handler with no or an unknown `type`, a command hook without `command`, an http hook without `url`, and a `command` that is more than the executable name while `args` is set
- `mcpServers` in settings.json, which never reads it

**Skill files**

- a name Claude Code refuses (`<` or `>`, hidden characters, doubled or leading spaces)
- a missing description
- `description` plus `when_to_use` longer than the 1,536 characters shown in the skill listing
- `when_to_use` together with `disable-model-invocation: true`, where it has no effect
- an `agent` field without `context: fork`
- a named argument that never appears in the instructions, or an argument hint with no `$ARGUMENTS`
- a dollar amount such as `$5.00` in the instructions, which is read as argument 5
- a `` !`command` `` glued to the character before it, which never runs
- a file longer than 500 lines
- a field written in another style (`allowed_tools`, `whenToUse`)

## Use it as an MCP server

The same checks as two read-only tools, so Claude Code can check a config file before it saves it and check the
whole project after a change:

| Tool | What it does |
| :- | :- |
| `check_project` | checks every config file of a project folder (default: the folder the server runs in) |
| `check_text` | checks the text of one file: `mcp`, `settings`, `agent`, `plugin-agent` or `skill` |

Add it to a project:

```
claude mcp add --transport stdio setup-lint -- npx -y --package=https://github.com/machinebout/claude-setup-lint/archive/refs/tags/v0.5.4.tar.gz claude-setup-lint-mcp
```

Or as an entry in `.mcp.json`:

```json
{
  "mcpServers": {
    "setup-lint": {
      "command": "npx",
      "args": ["-y", "--package=https://github.com/machinebout/claude-setup-lint/archive/refs/tags/v0.5.4.tar.gz", "claude-setup-lint-mcp"]
    }
  }
}
```

The server speaks MCP over stdio, has no dependencies and makes no network requests. An MCP bundle
(`claude-setup-lint.mcpb`) is attached to each release, and the server is listed in the MCP registry as
`io.github.machinebout/claude-setup-lint`.

## Use it as a Claude Code plugin

The plugin in the `plugin` folder adds the same MCP server plus a skill, `/setup-lint:check-setup`, that runs the
check, lists the findings and proposes the smallest fix for each error:

```
/plugin marketplace add machinebout/claude-setup-lint
/plugin install setup-lint@machinebout-tools
```

The plugin and the marketplace file pass `claude plugin validate --strict` (Claude Code 2.1.337). The server ships
inside the plugin and is started with `node`, so nothing is downloaded at start. Tested in a live headless session
on Windows on 18 December 2026: the skill called `check_project` and reported both planted mistakes. The two
`/plugin` lines above were not run in that test; details are in the [plugin README](plugin/README.md).

## Use it in CI

```yaml
# .github/workflows/claude-config.yml
name: Claude Code config
on: [push, pull_request]
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: machinebout/claude-setup-lint@v0.5.4
```

Inputs, all optional: `folder` (default `.`), `strict` (`true` fails on CHECK findings too), `quiet` (`false` also
prints files with no finding). The action runs the copy of the tool at that tag with the Node.js that is already on
the runner, and downloads nothing else.

Since v0.5.3 every ERROR and CHECK also shows as an inline annotation on the file and line in the pull request diff,
and the run gets a job summary with a table of the findings.

## Limits, said plainly

- The hook checks cover the shape of the `hooks` block, event names and matchers. They do not run your hook scripts.
- The MCP server was tested over stdio with 26 protocol checks (`node test/mcp-server-test.js`) and with the
  official MCP Inspector client (tool list and a tool call). It was not run inside a Claude Code session by us.
- The GitHub Action is written for Linux runners. It runs on GitHub Actions in this repo on every push (`.github/workflows/action-selftest.yml`): a clean folder must pass, a broken one must fail, and its findings must show as annotations.
- The frontmatter reader is small on purpose. It reads `key: value` lines, quoted strings, block scalars and simple
  lists. What it cannot read it lists as "not read" and leaves unchecked; it does not guess.
- The rules come from the Claude Code documentation at code.claude.com/docs, read on 18 December 2026. If Claude
  Code changes a format, the documentation wins.
- Tested with `node test/test.js`: 173 checks, among them the same 67 `.mcp.json` cases the web checker is tested
  with (the `.mcp.json` and permission rules are built from the same code as the web pages).

## The same checks in a browser

Free, nothing is uploaded:

- [.mcp.json checker and builder](https://machinebout.github.io/claude-code-mcp-json/)
- [Command guard tester](https://machinebout.github.io/claude-code-command-guard-tester/) and the hook behind it,
  [pretooluse-shell-guard](https://github.com/machinebout/pretooluse-shell-guard) (blocks dangerous shell commands, MIT)
- [Subagent generator](https://machinebout.github.io/claude-code-subagent-generator/)
- [SKILL.md generator](https://machinebout.github.io/skill-md-generator/)
- [Hooks generator](https://machinebout.github.io/claude-code-hooks/)
- [Permissions builder](https://machinebout.github.io/claude-code-permissions/)
- [CLAUDE.md generator](https://machinebout.github.io/claude-md-generator/)

Ready-made, tested files to start from (6 skills, 4 subagents, two safety hooks, a settings example): the
[Claude Code Starter Kit](https://machinebout.gumroad.com/l/claude-code-starter-kit), pay what you want from $2.

For teams: [Claude Code Team Guardrails](https://machinebout.github.io/claude-code-team-guardrails/), guard hooks that catch
what permission rules miss, settings presets, managed settings templates and a policy template (US$19).

Done for you: the [Claude Code Setup Audit](https://machinebout.gumroad.com/l/claude-code-setup-audit). Send a
repository and get a pull request back within 3 days: every config file checked and corrected, permission rules for
your stack, guard hooks with their tests, a CLAUDE.md written from the repository, and AUDIT.md with every finding
(US$49 per repository, full refund if it is late or not as described). A real sample of the delivery:
[claude-code-setup-audit-sample, pull request 1](https://github.com/machinebout/claude-code-setup-audit-sample/pull/1).

## Glama listing

[![machinebout/claude-setup-lint MCP server](https://glama.ai/mcp/servers/machinebout/claude-setup-lint/badges/score.svg)](https://glama.ai/mcp/servers/machinebout/claude-setup-lint)
[![Listed in Awesome MCP Servers](https://sagargupta.online/awesome-mcp-servers/badge.svg)](https://github.com/Sagargupta16/awesome-mcp-servers)

The MCP server is listed on Glama: https://glama.ai/mcp/servers/machinebout/claude-setup-lint . There you can browse
the server's tools and check its quality score, and test the server online with
[MCP Inspector](https://glama.ai/mcp/inspector) before installing it.

MIT licence. Made by Machine Bout. An independent tool, not affiliated with or endorsed by Anthropic.
