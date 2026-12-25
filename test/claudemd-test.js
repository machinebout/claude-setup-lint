"use strict";
// CLAUDE.md / AGENTS.md checks through the CLI (lib/claudemd.js is the same file the editor extension uses).
var fs = require("fs"), os = require("os"), path = require("path");
var cli = require("../bin/cli.js");
var dir = fs.mkdtempSync(path.join(os.tmpdir(), "csl-md-"));
fs.mkdirSync(path.join(dir, "docs"));
fs.writeFileSync(path.join(dir, "docs", "style.md"), "x");
fs.writeFileSync(path.join(dir, "CLAUDE.md"), "# P\nSee @docs/style.md and @docs/missing.md\nAlso @\"docs/style.md\"\nWin @docs\\style.md\nPersonal @~/.claude/me.md\nPackage @tanstack/react-query\n`@docs/nope.md`\n```\n@docs/fenced.md\n```\n");
fs.writeFileSync(path.join(dir, "AGENTS.md"), "Use @docs/style.md\n");
var long = []; for (var i = 0; i < 230; i++) long.push("line " + i);
fs.mkdirSync(path.join(dir, ".claude"));
fs.writeFileSync(path.join(dir, ".claude", "CLAUDE.md"), long.join("\n"));
var r = JSON.parse(cli.run([dir, "--json"]).text);
var by = {}; r.files.forEach(function (f) { by[f.file] = f.findings.map(function (x) { return x.code + (x.line ? "@" + x.line : ""); }); });
var fails = 0;
function eq(name, got, want) { var ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) { fails++; console.log("FAIL " + name + ": " + JSON.stringify(got)); } }
eq("CLAUDE.md", by["CLAUDE.md"], ["import-missing@2", "import-quoted@3", "import-backslash@4"]);
eq("AGENTS.md", by["AGENTS.md"], ["clean"]);
eq(".claude/CLAUDE.md", by[".claude/CLAUDE.md"], ["claudemd-size@201", "clean"]);
eq("no errors", r.errors, 0);
eq("checks", r.checks, 3);
eq("exit code", cli.run([dir]).code, 0);
eq("strict exit code", cli.run([dir, "--strict"]).code, 1);
fs.rmSync(dir, {recursive: true, force: true});
console.log(fails ? "CLAUDE.md checks: " + fails + " FAILED" : "CLAUDE.md checks: 7 checks, ALL PASS");
process.exitCode = fails ? 1 : 0;