#!/usr/bin/env node
"use strict";
// claude-setup-lint as an MCP server (stdio). No dependencies.
// Messages are JSON-RPC 2.0, one per line, as the MCP stdio transport describes.
var path = require("path");
var cli = require("./cli.js");
var mcp = require("../lib/mcp.js");
var agent = require("../lib/agent.js");
var skill = require("../lib/skill.js");
var perms = require("../lib/permissions.js");
var VERSION = require("../package.json").version;

var PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
var KINDS = ["mcp", "settings", "agent", "plugin-agent", "skill"];

var TOOLS = [
  {
    name: "check_project",
    title: "Check a project's Claude Code setup",
    description: "Reads the Claude Code config files of a project folder (.mcp.json, the permission rules in .claude/settings.json and settings.local.json, subagent files in .claude/agents, SKILL.md files in .claude/skills, and a plugin's agents and skills) and reports the mistakes that fail quietly. Read only: it changes nothing.",
    inputSchema: {
      type: "object",
      properties: {
        folder: {type: "string", description: "Path of the project folder. Default: the folder the server was started in."},
        strict: {type: "boolean", description: "Count CHECK findings as failures too. Default false."}
      },
      additionalProperties: false
    },
    annotations: {readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false}
  },
  {
    name: "check_text",
    title: "Check one config text",
    description: "Checks the text of one Claude Code config file before it is saved. kind: mcp (a .mcp.json), settings (a settings.json, permission rules only), agent (a subagent file), plugin-agent (a subagent file inside a plugin), skill (a SKILL.md).",
    inputSchema: {
      type: "object",
      properties: {
        kind: {type: "string", enum: KINDS, description: "Which kind of file the text is."},
        text: {type: "string", description: "The full text of the file."}
      },
      required: ["kind", "text"],
      additionalProperties: false
    },
    annotations: {readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false}
  }
];

function findingsText(found) {
  var label = {bad: "ERROR", warn: "CHECK", ok: "OK   "};
  var errors = 0, warns = 0;
  var lines = found.map(function (x) {
    if (x.level === "bad") errors++;
    if (x.level === "warn") warns++;
    return label[x.level] + "  " + (x.line && x.level !== "ok" ? "line " + x.line + ": " : "") + x.text + "  [" + x.code + "]";
  });
  lines.push("");
  lines.push(errors + (errors === 1 ? " error, " : " errors, ") + warns + (warns === 1 ? " check." : " checks."));
  return {text: lines.join("\n"), errors: errors, warns: warns};
}

function callTool(name, args) {
  args = args || {};
  if (name === "check_project") {
    if (args.folder !== undefined && typeof args.folder !== "string") return {isError: true, text: "folder must be a string."};
    var argv = [path.resolve(args.folder || ".")];
    if (args.strict === true) argv.push("--strict");
    var r = cli.run(argv);
    if (r.code === 2) return {isError: true, text: r.text};
    return {isError: false, text: r.text};
  }
  if (name === "check_text") {
    if (KINDS.indexOf(args.kind) < 0) return {isError: true, text: "kind must be one of: " + KINDS.join(", ") + "."};
    if (typeof args.text !== "string") return {isError: true, text: "text must be a string."};
    var found = args.kind === "mcp" ? mcp.check(args.text)
      : args.kind === "settings" ? perms.check(args.text, "project")
      : args.kind === "skill" ? skill.check(args.text)
      : agent.check(args.text, {plugin: args.kind === "plugin-agent"});
    return {isError: false, text: findingsText(found).text};
  }
  return null;
}

function handle(msg) {
  if (!msg || typeof msg !== "object" || Array.isArray(msg) || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    if (msg && typeof msg === "object" && !Array.isArray(msg) && msg.method === undefined && (msg.result !== undefined || msg.error !== undefined)) return null; // a response: nothing to do
    return {jsonrpc: "2.0", id: msg && msg.id !== undefined ? msg.id : null, error: {code: -32600, message: "Invalid Request"}};
  }
  var hasId = msg.id !== undefined && msg.id !== null;
  if (!hasId) return null; // a notification: never answered
  function ok(result) { return {jsonrpc: "2.0", id: msg.id, result: result}; }
  function fail(code, message) { return {jsonrpc: "2.0", id: msg.id, error: {code: code, message: message}}; }
  var p = msg.params || {};
  if (msg.method === "initialize") {
    var asked = p.protocolVersion;
    return ok({
      protocolVersion: PROTOCOLS.indexOf(asked) >= 0 ? asked : PROTOCOLS[0],
      capabilities: {tools: {}},
      serverInfo: {name: "claude-setup-lint", title: "Claude Setup Lint", version: VERSION},
      instructions: "Use check_project after changing .mcp.json, .claude/settings.json, a subagent file or a SKILL.md, and check_text before saving one. Both are read only."
    });
  }
  if (msg.method === "ping") return ok({});
  if (msg.method === "tools/list") return ok({tools: TOOLS});
  if (msg.method === "tools/call") {
    if (typeof p.name !== "string") return fail(-32602, "Missing tool name");
    var out;
    try { out = callTool(p.name, p.arguments); }
    catch (e) { out = {isError: true, text: "The check failed: " + (e && e.message ? e.message : String(e))}; }
    if (out === null) return fail(-32602, "Unknown tool: " + p.name);
    return ok({content: [{type: "text", text: out.text}], isError: out.isError});
  }
  return fail(-32601, "Method not found: " + msg.method);
}

function send(obj) { process.stdout.write(JSON.stringify(obj) + "\n"); }

function start() {
  var buf = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", function (chunk) {
    buf += chunk;
    var i;
    while ((i = buf.indexOf("\n")) >= 0) {
      var line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      var msg, reply;
      try { msg = JSON.parse(line); }
      catch (e) { send({jsonrpc: "2.0", id: null, error: {code: -32700, message: "Parse error"}}); continue; }
      reply = handle(msg);
      if (reply) send(reply);
    }
  });
  process.stdin.on("end", function () { process.exit(0); });
}

if (require.main === module) start();
module.exports = {handle: handle, TOOLS: TOOLS};
