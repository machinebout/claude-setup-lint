---
name: check-setup
description: Checks this project's Claude Code config files for mistakes that fail quietly. Use after editing .mcp.json, .claude/settings.json, a subagent file or a SKILL.md, or when an MCP server, subagent or skill does not load.
---

Check the Claude Code setup of this project and report what needs fixing.

1. Call the `check_project` tool of the `setup-lint` MCP server with no arguments. It reads the project's
   `.mcp.json`, the permission rules in `.claude/settings.json` and `.claude/settings.local.json`, the subagent files
   in `.claude/agents` and the `SKILL.md` files in `.claude/skills`. It is read only.
2. If the tool is not available, say so and stop. Do not guess the findings.
3. List every ERROR first, then every CHECK, each with its file, its line when one is given, and the code in
   square brackets. Quote the tool's wording; do not soften it.
4. For each ERROR, propose the smallest edit that fixes it and show it as a diff. Do not edit any file until the
   user agrees.
5. After an agreed edit, check the new text of that one file with the `check_text` tool before saving it, then run
   `check_project` again and report the new totals.

If the tool reports no files, say that this project has no Claude Code config files yet.
