# Claude Code Setup Lint

Claude Code often ignores a broken config file without telling you. Your MCP server never starts, a
permission rule does nothing, or a subagent never shows up. This extension shows those mistakes as
errors and warnings while you type, in these files:

| File | Examples of what it catches |
| --- | --- |
| `.mcp.json` | `servers` instead of `mcpServers`, trailing commas and comments, a server without `command` or `url`, an unknown `type`, a secret typed straight into the file |
| `.claude/settings.json`, `.claude/settings.local.json` | permission rules Claude Code skips or never matches, such as `Write(src/**)` (use `Edit`), `:*` in the middle of a rule, Windows paths, wildcards in an allow rule's tool name |
| `.claude/agents/**/*.md` (and `agents/` of a plugin) | missing or unclosed frontmatter, empty name or description, invalid names such as `team:reviewer` |
| `skills/**/SKILL.md` | unclosed frontmatter, an empty or too long description, declared arguments that are never used |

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
  warning for a misspelled event name such as `PreToolUSE`, which Claude Code skips without telling you.
- Quick fixes (light bulb or Ctrl+.) for the most common silent failures: `"servers"` renamed to
  `"mcpServers"`; `"type": "http"` added to a server that has a `url` but no type; a trailing comma removed; and a
  `Write(path)` or `Grep(path)` permission rule changed to the `Edit(path)` or `Read(path)` rule that Claude Code
  actually matches.
- Each problem has a rule code (for example `no-mcpservers`) that links to the rule list.

## Privacy

Everything runs locally inside the editor. The extension sends nothing anywhere and has no dependencies.

## Limits

- "Check this workspace" scans the open workspace. Your user level `~/.claude/settings.json` is checked (with the
  rules for user settings) when you open it in the editor. `~/.claude.json` is not checked.
- Verified by an automated test inside VS Code 1.151 (Windows): the live checks on `.mcp.json`, settings and
  subagent files, each problem on the right line, and the `"servers"` to `"mcpServers"` quick fix (0 errors after
  it). The other quick fixes are tested outside the editor only. NOT yet seen working in that test: completion,
  hover help and warnings from the bundled schemas (`.mcp.json`, settings, hooks). The schemas pass a JSON Schema
  validator, but in the test run VS Code did not show their warnings. Please open an issue if you see the same.
- It knows the config format of Claude Code as documented in December 2026. A new Claude Code release
  may add keys it does not know yet; those are reported as checks, not errors.

## Want it fixed for you?

**Claude Code Setup Audit, US$49 per repository:** you send the repository, and within 3 days you get
a pull request back: fixed config, permission rules for your stack, a tested guard hook against
dangerous commands, a CLAUDE.md written from your real code, and a report of every finding. Late or
not as described: full refund. [See a real sample and order](https://machinebout.github.io/claude-code-setup-audit/).

Not affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic.

## License

MIT
