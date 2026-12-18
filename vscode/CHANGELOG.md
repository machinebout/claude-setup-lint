# Changelog

## 0.2.0

Quick fixes (light bulb, or Ctrl+.): rename `"servers"` to `"mcpServers"` in `.mcp.json`, and change
`Write(...)`, `MultiEdit(...)`, `NotebookEdit(...)` rules to `Edit(...)` and `Grep(...)`, `Glob(...)` rules to
`Read(...)` in settings files, where Claude Code would otherwise skip the rule.

## 0.1.0

First release: live checks for `.mcp.json`, `.claude/settings.json`, `.claude/settings.local.json`,
subagent files and `SKILL.md` files, plus the command "Check this workspace".
