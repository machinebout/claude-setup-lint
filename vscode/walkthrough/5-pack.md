# Rather set it up yourself?

**Claude Code Team Guardrails, US$19 one time.** Plain text files you copy into your repositories:

- Four PreToolUse hooks with their tests: dangerous shell commands (recursive deletes of root, home or project,
  force pushes, download piped into a shell and more), secret files such as `.env` and keys, protected paths, and
  an audit log. They read through the forms a `Bash(...)` permission rule misses, such as `bash -c '...'`, a path in
  front of the program, `sudo` or `env`.
- `.claude/settings.json` presets for 6 stacks, a review only preset and a CI preset.
- Managed settings templates, a GitHub Actions check, review checklists and a policy template.

The hooks need Node.js 18 or later. Nothing phones home.
