# Security

## What this project is

A read-only checker for Claude Code configuration files: a command line tool, an MCP server over stdio, a GitHub
Action and a Claude Code plugin. JavaScript with no dependencies. It reads the files you point it at (`.mcp.json`,
`settings.json`, subagent files, `SKILL.md` files) and prints findings. It makes no network calls, starts no other
programs, reads no credentials and writes no files.

It reports what it recognises. A file with no findings is not proof that a setup is safe.

## Reporting a problem

A config mistake the tool should have reported and did not is a bug: open a normal issue. A way to make the tool read
outside the folder it was given, write a file, start a program or reach the network is a security report.

- If the repository's Security tab shows "Report a vulnerability", use it: the report stays private.
- Otherwise open an issue that says only that you have a security report, without the details, and wait for an
  answer in that issue.

Please include the input that triggers it, your operating system and your Node.js version.

## Supported versions

Only the latest tagged release and the latest commit on `main` are supported.
