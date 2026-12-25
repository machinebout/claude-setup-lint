#!/usr/bin/env node
"use strict";
// claude-setup-lint: checks the Claude Code config files of a project. No dependencies.
var fs = require("fs");
var path = require("path");
var mcp = require("../lib/mcp.js");
var agent = require("../lib/agent.js");
var skill = require("../lib/skill.js");
var perms = require("../lib/permissions.js");
var claudemd = require("../lib/claudemd.js");

var HELP = [
  "Usage: claude-setup-lint [folder] [--strict] [--json] [--quiet]",
  "",
  "Checks, inside the folder (default: the current one):",
  "  .mcp.json                      project MCP servers",
  "  .claude/settings.json          permission rules (also settings.local.json)",
  "  .claude/agents/**/*.md         project subagents",
  "  .claude/skills/**/SKILL.md     project skills",
  "  CLAUDE.md, CLAUDE.local.md, AGENTS.md, .claude/CLAUDE.md   @imports and length",
  "  agents/**/*.md, skills/**/SKILL.md   of a plugin (only when .claude-plugin/plugin.json exists)",
  "",
  "  --strict   exit with code 1 on CHECK findings too, not only on ERROR",
  "  --json     print the findings as JSON",
  "  --quiet    print only files that have a finding",
  "",
  "Exit code: 0 no errors, 1 errors found, 2 the folder does not exist."
].join("\n");

function walk(dir, out) {
  var names;
  try { names = fs.readdirSync(dir, {withFileTypes: true}); } catch (e) { return out; }
  names.forEach(function (d) {
    var p = path.join(dir, d.name);
    if (d.isDirectory()) walk(p, out);
    else if (d.isFile() && /\.md$/i.test(d.name)) out.push(p);
  });
  return out;
}

function isSkill(f) { return path.basename(f) === "SKILL.md"; }

// Imports under ~/ point at personal files that are not in the repo (and not on a CI runner), so they are not
// reported as missing.
function mdCheck(text, file) {
  var found = claudemd.check(text, file, fs.existsSync).filter(function (x) { return !(x.code === "import-missing" && x.text.indexOf("@~/") === 0); });
  if (!found.some(function (x) { return x.level === "warn" || x.level === "bad"; })) found.push({level: "ok", code: "clean", text: "No problems found by these checks."});
  return found;
}

function run(argv) {
  var flags = argv.filter(function (a) { return a.indexOf("--") === 0; });
  var rest = argv.filter(function (a) { return a.indexOf("--") !== 0; });
  if (flags.indexOf("--help") >= 0) return {code: 0, text: HELP};
  var unknown = flags.filter(function (f) { return ["--strict", "--json", "--quiet"].indexOf(f) < 0; });
  if (unknown.length) return {code: 2, text: "Unknown option: " + unknown.join(", ") + "\n\n" + HELP};
  var root = path.resolve(rest[0] || ".");
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) return {code: 2, text: "Not a folder: " + root};
  var files = [];
  var mcpFile = path.join(root, ".mcp.json");
  if (fs.existsSync(mcpFile)) files.push({file: mcpFile, kind: "mcp"});
  ["settings.json", "settings.local.json"].forEach(function (s) { var f = path.join(root, ".claude", s); if (fs.existsSync(f)) files.push({file: f, kind: "settings"}); });
  walk(path.join(root, ".claude", "agents"), []).forEach(function (f) { files.push({file: f, kind: "agent"}); });
  walk(path.join(root, ".claude", "skills"), []).filter(isSkill).forEach(function (f) { files.push({file: f, kind: "skill"}); });
  ["CLAUDE.md", "CLAUDE.local.md", "AGENTS.md", path.join(".claude", "CLAUDE.md")].forEach(function (s) { var f = path.join(root, s); if (fs.existsSync(f)) files.push({file: f, kind: "claudemd"}); });
  if (fs.existsSync(path.join(root, ".claude-plugin", "plugin.json"))) {
    walk(path.join(root, "agents"), []).forEach(function (f) { files.push({file: f, kind: "plugin-agent"}); });
    walk(path.join(root, "skills"), []).filter(isSkill).forEach(function (f) { files.push({file: f, kind: "skill"}); });
  }
  var results = files.map(function (f) {
    var text = fs.readFileSync(f.file, "utf8");
    var found = f.kind === "claudemd" ? mdCheck(text, f.file) : f.kind === "mcp" ? mcp.check(text) : f.kind === "settings" ? perms.check(text, "project") : f.kind === "skill" ? skill.check(text) : agent.check(text, {plugin: f.kind === "plugin-agent"});
    return {file: path.relative(root, f.file).split(path.sep).join("/"), kind: f.kind, findings: found};
  });
  var errors = 0, warns = 0;
  results.forEach(function (r) { r.findings.forEach(function (x) { if (x.level === "bad") errors++; if (x.level === "warn") warns++; }); });
  var code = errors || (flags.indexOf("--strict") >= 0 && warns) ? 1 : 0;
  if (flags.indexOf("--json") >= 0) return {code: code, text: JSON.stringify({errors: errors, checks: warns, files: results}, null, 2)};
  var label = {bad: "ERROR", warn: "CHECK", info: "INFO ", ok: "OK   "}, out = [];
  var quiet = flags.indexOf("--quiet") >= 0;
  results.forEach(function (r) {
    var show = r.findings.filter(function (x) { return !quiet || x.level !== "ok"; });
    if (!show.length) return;
    out.push(r.file);
    show.forEach(function (x) { out.push("  " + label[x.level] + "  " + (x.line && x.level !== "ok" ? "line " + x.line + ": " : "") + x.text + "  [" + x.code + "]"); });
    out.push("");
  });
  if (!files.length) out.push("Nothing to check: no .mcp.json, settings, subagent or skill files in " + root);
  else out.push(files.length + (files.length === 1 ? " file" : " files") + " checked: " + errors + (errors === 1 ? " error, " : " errors, ") + warns + (warns === 1 ? " check." : " checks."));
  return {code: code, text: out.join("\n")};
}

if (require.main === module) {
  var r = run(process.argv.slice(2));
  console.log(r.text);
  process.exitCode = r.code;
}
module.exports = { run: run };
