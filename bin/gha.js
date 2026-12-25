#!/usr/bin/env node
// GitHub Action runner: prints the normal report, adds inline annotations on the
// files and lines with findings, and writes a job summary. Same rules as cli.js.
"use strict";
var fs = require("fs");
var path = require("path");
var cli = require("./cli.js");

function esc(s) { return String(s).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A"); }
function escProp(s) { return esc(s).replace(/:/g, "%3A").replace(/,/g, "%2C"); }
function cell(s) { return String(s).replace(/\|/g, "\\|").replace(/\r?\n/g, " "); }

function main(env) {
  var folder = env.CSL_FOLDER || ".";
  var flags = [];
  if (env.CSL_STRICT === "true") flags.push("--strict");
  if (env.CSL_QUIET !== "false") flags.push("--quiet");
  var text = cli.run([folder].concat(flags));
  console.log(text.text);

  var data = JSON.parse(cli.run([folder, "--json"].concat(flags.filter(function (f) { return f === "--strict"; }))).text);
  var ws = env.GITHUB_WORKSPACE || process.cwd();
  var root = path.resolve(folder);
  var rows = [];
  data.files.forEach(function (r) {
    var rel = path.relative(ws, path.join(root, r.file)).split(path.sep).join("/");
    r.findings.forEach(function (x) {
      if (x.level !== "bad" && x.level !== "warn") return;
      // Whole-file findings have no line; pin them to line 1 so GitHub does not show "L0".
      var props = "file=" + escProp(rel) + ",line=" + (x.line || 1) + ",title=" + escProp("claude-setup-lint " + x.code);
      console.log("::" + (x.level === "bad" ? "error" : "warning") + " " + props + "::" + esc(x.text));
      rows.push("| " + (x.level === "bad" ? "Error" : "Check") + " | `" + cell(rel) + "`" + (x.line ? " line " + x.line : "") + " | " + cell(x.text) + " | `" + cell(x.code) + "` |");
    });
  });

  if (env.GITHUB_STEP_SUMMARY) {
    var n = data.files.length;
    var md = ["## Claude Setup Lint", ""];
    if (!n) md.push("No Claude Code config files found in `" + cell(folder) + "` (.mcp.json, .claude/settings*.json, subagents, skills, CLAUDE.md, AGENTS.md).");
    else md.push(n + (n === 1 ? " file" : " files") + " checked: **" + data.errors + (data.errors === 1 ? " error" : " errors") + "**, " + data.checks + (data.checks === 1 ? " check" : " checks") + ".");
    if (rows.length) { md.push("", "| Level | Where | Finding | Rule |", "| --- | --- | --- | --- |"); md.push.apply(md, rows); }
    md.push("", "Why each rule exists, with the official docs line it comes from: https://machinebout.github.io/claude-code-troubleshooting/");
    md.push("", "Want a reviewed, ready to commit settings.json, hooks and CI setup for your team? See the Claude Code Team Guardrails pack: https://machinebout.github.io/claude-code-team-guardrails/");
    fs.appendFileSync(env.GITHUB_STEP_SUMMARY, md.join("\n") + "\n");
  }
  return text.code;
}

if (require.main === module) process.exitCode = main(process.env);
module.exports = { main: main };
