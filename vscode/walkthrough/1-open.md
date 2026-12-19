# Errors appear as you type

Open any of these files and mistakes are underlined at once:

- `.mcp.json` (for example `"servers"` instead of `"mcpServers"`, a URL server without `"type"`)
- `.claude/settings.json` and `settings.local.json` (permission rules that never match, misspelled hook events)
- `.claude/agents/*.md` (subagents without a valid `name`)
- `SKILL.md` files of skills
- `CLAUDE.md`, `CLAUDE.local.md` and `AGENTS.md` (`@path` imports that point to a missing file or will not load)

Hover an underline to read why it fails. Where a safe fix exists, the light bulb offers it.