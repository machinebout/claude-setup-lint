"use strict";
// Tests the MCP server over real stdio: starts bin/mcp-server.js as a child process and talks JSON-RPC to it.
var cp = require("child_process");
var fs = require("fs");
var os = require("os");
var path = require("path");

var server = path.join(__dirname, "..", "bin", "mcp-server.js");
var tmp = fs.mkdtempSync(path.join(os.tmpdir(), "csl-mcp-"));
fs.writeFileSync(path.join(tmp, ".mcp.json"), JSON.stringify({mcpServers: {api: {url: "https://example.com/mcp"}}}));
fs.mkdirSync(path.join(tmp, ".claude", "agents"), {recursive: true});
fs.writeFileSync(path.join(tmp, ".claude", "agents", "ok.md"), "---\nname: reviewer\ndescription: Reviews a diff. Use after code changes.\n---\nYou review diffs.\n");
var clean = fs.mkdtempSync(path.join(os.tmpdir(), "csl-mcp-clean-"));

var child = cp.spawn(process.execPath, [server], {cwd: tmp, stdio: ["pipe", "pipe", "pipe"]});
var out = "", err = "", waiting = [], lines = [];
child.stdout.setEncoding("utf8");
child.stdout.on("data", function (d) {
  out += d;
  var i;
  while ((i = out.indexOf("\n")) >= 0) {
    var line = out.slice(0, i); out = out.slice(i + 1);
    lines.push(line);
    var w = waiting.shift();
    if (w) w(line);
  }
});
child.stderr.on("data", function (d) { err += d; });

function rpc(obj) {
  return new Promise(function (resolve, reject) {
    var t = setTimeout(function () { reject(new Error("no answer to " + JSON.stringify(obj))); }, 5000);
    waiting.push(function (line) { clearTimeout(t); resolve(JSON.parse(line)); });
    child.stdin.write((typeof obj === "string" ? obj : JSON.stringify(obj)) + "\n");
  });
}
function note(obj) { child.stdin.write(JSON.stringify(obj) + "\n"); }

var n = 0, failed = 0;
function ok(cond, name) { n++; if (!cond) { failed++; console.log("FAIL " + name); } }
function text(r) { return r.result && r.result.content && r.result.content[0] && r.result.content[0].text; }

(async function () {
  var r = await rpc({jsonrpc: "2.0", id: 1, method: "initialize", params: {protocolVersion: "2025-06-18", capabilities: {}, clientInfo: {name: "t", version: "0"}}});
  ok(r.id === 1 && r.result.protocolVersion === "2025-06-18", "initialize echoes a known version");
  ok(r.result.serverInfo.name === "claude-setup-lint" && r.result.serverInfo.version === require("../package.json").version, "serverInfo");
  ok(r.result.capabilities && r.result.capabilities.tools, "tools capability");
  note({jsonrpc: "2.0", method: "notifications/initialized"});

  r = await rpc({jsonrpc: "2.0", id: 2, method: "initialize", params: {protocolVersion: "1999-01-01", capabilities: {}, clientInfo: {name: "t", version: "0"}}});
  ok(r.result.protocolVersion === "2025-11-25", "unknown version answered with the newest supported");

  r = await rpc({jsonrpc: "2.0", id: "a", method: "ping"});
  ok(r.id === "a" && JSON.stringify(r.result) === "{}", "ping, string id kept");

  r = await rpc({jsonrpc: "2.0", id: 3, method: "tools/list"});
  var names = r.result.tools.map(function (t) { return t.name; });
  ok(names.join() === "check_project,check_text", "two tools listed");
  ok(r.result.tools.every(function (t) { return t.description && t.inputSchema && t.inputSchema.type === "object"; }), "every tool has a description and an object schema");

  r = await rpc({jsonrpc: "2.0", id: 4, method: "tools/call", params: {name: "check_project", arguments: {}}});
  ok(r.result.isError === false, "check_project default folder is not a tool error");
  ok(/\[url-no-type\]/.test(text(r)), "check_project finds url-no-type in the start folder");
  ok(/2 files checked: 1 error, /.test(text(r)), "check_project summary line");

  r = await rpc({jsonrpc: "2.0", id: 5, method: "tools/call", params: {name: "check_project", arguments: {folder: clean}}});
  ok(/^Nothing to check/.test(text(r)) && r.result.isError === false, "empty folder");

  r = await rpc({jsonrpc: "2.0", id: 6, method: "tools/call", params: {name: "check_project", arguments: {folder: path.join(tmp, "missing")}}});
  ok(r.result.isError === true && /Not a folder/.test(text(r)), "missing folder is a tool error, not a protocol error");

  r = await rpc({jsonrpc: "2.0", id: 7, method: "tools/call", params: {name: "check_text", arguments: {kind: "mcp", text: "{\"mcpServers\":{\"a\":{\"command\":\"npx\",\"args\":[\"-y\",\"pkg\"]}}}"}}});
  ok(r.result.isError === false && /0 errors, 0 checks\./.test(text(r)), "check_text mcp, clean entry");

  r = await rpc({jsonrpc: "2.0", id: 8, method: "tools/call", params: {name: "check_text", arguments: {kind: "agent", text: "---\nname: a:b\ndescription: x\n---\nbody\n"}}});
  ok(/\[name-colon\]/.test(text(r)) && /1 error/.test(text(r)), "check_text agent, colon in name");

  r = await rpc({jsonrpc: "2.0", id: 9, method: "tools/call", params: {name: "check_text", arguments: {kind: "skill", text: "---\nname: demo\n---\nDo it.\n"}}});
  ok(r.result.isError === false && /ERROR|CHECK/.test(text(r)), "check_text skill, missing description is reported");

  r = await rpc({jsonrpc: "2.0", id: 10, method: "tools/call", params: {name: "check_text", arguments: {kind: "settings", text: "{\"permissions\":{\"allow\":[\"Write(src/**)\"]}}"}}});
  ok(r.result.isError === false && /ERROR|CHECK/.test(text(r)), "check_text settings, path on Write is reported");

  r = await rpc({jsonrpc: "2.0", id: 11, method: "tools/call", params: {name: "check_text", arguments: {kind: "yaml", text: "x"}}});
  ok(r.result.isError === true && /kind must be one of/.test(text(r)), "bad kind is a tool error");

  r = await rpc({jsonrpc: "2.0", id: 12, method: "tools/call", params: {name: "check_text", arguments: {kind: "mcp"}}});
  ok(r.result.isError === true, "missing text is a tool error");

  r = await rpc({jsonrpc: "2.0", id: 13, method: "tools/call", params: {name: "nope", arguments: {}}});
  ok(r.error && r.error.code === -32602, "unknown tool is a protocol error -32602");

  r = await rpc({jsonrpc: "2.0", id: 14, method: "resources/list"});
  ok(r.error && r.error.code === -32601, "unknown method -32601");

  r = await rpc("{not json");
  ok(r.error && r.error.code === -32700 && r.id === null, "parse error -32700");

  r = await rpc({id: 15, method: "ping"});
  ok(r.error && r.error.code === -32600 && r.id === 15, "missing jsonrpc field -32600");

  // notifications are never answered: after two of them the next answer must belong to the ping
  note({jsonrpc: "2.0", method: "notifications/cancelled", params: {requestId: 99}});
  note({jsonrpc: "2.0", method: "something/unknown"});
  r = await rpc({jsonrpc: "2.0", id: 16, method: "ping"});
  ok(r.id === 16, "notifications get no answer");

  ok(lines.every(function (l) { try { return JSON.parse(l).jsonrpc === "2.0"; } catch (e) { return false; } }), "every stdout line is one JSON-RPC message");
  ok(err === "", "nothing on stderr");

  var closed = new Promise(function (res) { child.on("exit", function (code) { res(code); }); });
  child.stdin.end();
  var code = await closed;
  ok(code === 0, "exits 0 when stdin closes");

  fs.rmSync(tmp, {recursive: true, force: true});
  fs.rmSync(clean, {recursive: true, force: true});
  console.log(failed ? failed + " of " + n + " MCP server checks FAILED" : "MCP server: " + n + " checks, ALL PASS");
  process.exit(failed ? 1 : 0);
})().catch(function (e) { console.log("FAIL " + e.message); try { child.kill(); } catch (x) {} process.exit(1); });
