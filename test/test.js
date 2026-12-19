"use strict";
// node test/test.js   (no dependencies)
var fs = require("fs");
var os = require("os");
var path = require("path");
var mcp = require("../lib/mcp.js");
var agent = require("../lib/agent.js");
var cli = require("../bin/cli.js");

var fails = 0, count = 0;
function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function codes(list, drop) { var s = {}; list.forEach(function (x) { if (drop.indexOf(x.code) < 0) s[x.code] = 1; }); return Object.keys(s).sort(); }
function expect(label, got, want) { count++; if (!same(got, want)) { fails++; console.log("FAIL " + label + "\n   got  " + JSON.stringify(got) + "\n   want " + JSON.stringify(want)); } }

// 1. .mcp.json rules: the same cases the web checker is tested with
var cases = JSON.parse(fs.readFileSync(path.join(__dirname, "mcp-cases.json"), "utf8"));
cases.forEach(function (c, i) { expect("mcp case " + i + " " + c.text.slice(0, 60), codes(mcp.check(c.text), ["summary"]), c.codes); });

// 2. subagent rules
function A(front, body) { return "---\n" + front + "\n---\n" + (body === undefined ? "\nYou are a reviewer.\n" : body); }
var AG = [
  [A("name: code-reviewer\ndescription: Reviews code. Use proactively.\ntools: Read, Glob, Grep\nmodel: sonnet"), {}, ["clean"]],
  [A('name: "code-reviewer"\ndescription: "Has a colon: and a # hash"\ntools:\n  - "Read"\n  - Grep'), {}, ["clean"]],
  [A("name: a\ndescription: >\n  Reviews code\n  after changes."), {}, ["clean"]],
  ["# Just a prompt\n\nNo frontmatter here.\n", {}, ["no-frontmatter"]],
  ["---\nname: a\ndescription: b\n\nbody without closing\n", {}, ["frontmatter-unclosed"]],
  [A("description: Reviews code."), {}, ["name-empty"]],
  [A("name:\ndescription: Reviews code."), {}, ["name-empty"]],
  [A('name: ""\ndescription: Reviews code.'), {}, ["name-empty"]],
  [A("name: team:reviewer\ndescription: Reviews code."), {}, ["name-colon"]],
  [A('name: "team:reviewer"\ndescription: Reviews code.'), {}, ["name-colon"]],
  [A("name: -reviewer\ndescription: Reviews code."), {}, ["name-dash"]],
  [A("name: " + new Array(258).join("a") + "\ndescription: Reviews code."), {}, ["name-long"]],
  [A("name: " + new Array(257).join("a") + "\ndescription: Reviews code."), {}, ["clean"]],
  [A("name: a"), {}, ["desc-empty"]],
  [A("name: a\ndescription:"), {}, ["desc-empty"]],
  [A("name: a\ndescription: b\nTools: Read"), {}, ["field-case"]],
  [A("name: a\ndescription: b\npermission_mode: plan\nmax-turns: 5\ndisallowed_tools: Write"), {}, ["field-case"]],
  [A("name: a\ndescription: b\nsomethingNew: 1"), {}, ["clean"]],
  [A("name: a\ndescription: b\ntools: Read, AskUserQuestion"), {}, ["tools-removed"]],
  [A("name: a\ndescription: b\ntools: [Read, ExitPlanMode]"), {}, ["tools-removed"]],
  [A("name: a\ndescription: b\ntools: Read, Write\ndisallowedTools:\n  - Write"), {}, ["tools-both"]],
  [A("name: a\ndescription: b\npermissionMode: plan"), {plugin: true}, ["plugin-ignored"]],
  [A("name: a\ndescription: b\npermissionMode: plan"), {}, ["clean"]],
  [A("name: a\ndescription: b\nhooks:\n  PreToolUse:\n    - matcher: Bash"), {plugin: true}, ["plugin-ignored"]],
  [A("name: a\ndescription: b\npermissionMode: bypassPermissions"), {}, ["bypass"]],
  [A("name: a\ndescription: b", "\n   \n"), {}, ["body-empty"]],
  [A("name: a\ndescription: b\nmcpServers: {x: 1}"), {}, ["clean", "not-read"]]
];
AG.forEach(function (c, i) { if (c[2] === null) return; expect("agent case " + i, codes(agent.check(c[0], c[1]), []), c[2]); });
expect("agent CRLF", codes(agent.check("---\r\nname: a\r\ndescription: b\r\n---\r\n\r\nPrompt.\r\n", {}), []), ["clean"]);
expect("agent line number", agent.check(A("description: b\nname: x:y"), {}).filter(function (x) { return x.code === "name-colon"; })[0].line, 3);

// 2b. skill rules (the same rules as the SKILL.md generator page)
var skill = require("../lib/skill.js");
function rep(k) { return new Array(k + 1).join("a"); }
function SK(front, body) { return "---\n" + front + "\n---\n" + (body === undefined ? "\nReview the change.\n" : body); }
var SKC = [
  [SK("name: review-pr\ndescription: Reviews a pull request."), ["clean"]],
  ["# Review\n\nReview the change.\n", ["desc-empty"]],
  ["---\nname: a\ndescription: b\n\nno closing\n", ["frontmatter-unclosed"]],
  [SK("name: review-pr"), ["desc-empty"]],
  [SK('name: "a<b"\ndescription: d'), ["name-angle"]],
  [SK('name: "a  b"\ndescription: d'), ["name-spaces"]],
  [SK('name: " a"\ndescription: d'), ["name-spaces"]],
  [SK('name: "a' + String.fromCharCode(8203) + 'b"\ndescription: d'), ["name-hidden"]],
  [SK("name: a\ndescription: " + rep(1536)), ["clean"]],
  [SK("name: a\ndescription: " + rep(1537)), ["desc-long"]],
  [SK("name: a\ndescription: " + rep(1000) + "\nwhen_to_use: " + rep(537)), ["desc-long"]],
  [SK("name: a\ndescription: " + rep(1000) + "\nwhen_to_use: " + rep(536)), ["clean"]],
  [SK('name: a\ndescription: "use <file> here"'), ["desc-angle"]],
  [SK("name: a\ndescription: d\nwhen_to_use: when asked\ndisable-model-invocation: true"), ["when-unused"]],
  [SK("name: a\ndescription: d\nwhen_to_use: when asked"), ["clean"]],
  [SK("name: a\ndescription: d\nagent: Explore"), ["agent-nofork"]],
  [SK("name: a\ndescription: d\nagent: Explore\ncontext: fork"), ["clean"]],
  [SK("name: a\ndescription: d\narguments:\n  - issue\n  - branch", "\nFix $issue on $branch.\n"), ["clean"]],
  [SK("name: a\ndescription: d\narguments: issue branch", "\nFix $issue.\n"), ["arg-unused"]],
  [SK("name: a\ndescription: d\narguments: [my-arg]", "\nFix it.\n"), ["arg-name"]],
  [SK('name: a\ndescription: d\nargument-hint: "[issue]"', "\nFix it.\n"), ["hint-unused"]],
  [SK('name: a\ndescription: d\nargument-hint: "[issue]"', "\nFix $ARGUMENTS.\n"), ["clean"]],
  [SK("name: a\ndescription: d", "\nIt costs $5.00 a month.\n"), ["dollar"]],
  [SK("name: a\ndescription: d", "\nIt costs \\$5.00 a month.\n"), ["clean"]],
  [SK("name: a\ndescription: d", "\nBranch:!`git branch`\n"), ["bang-inline"]],
  [SK("name: a\ndescription: d", "\nBranch: !`git branch`\n"), ["bang-info", "clean"]],
  [SK("name: a\ndescription: d", "\n" + new Array(501).join("line\n")), ["too-long"]],
  [SK("name: a\ndescription: d", "\n" + new Array(496).join("line\n")), ["clean"]],
  [SK("name: a\ndescription: d", "\n  \n"), ["body-empty"]],
  [SK("name: a\ndescription: d\nallowed_tools: Read\nwhenToUse: x"), ["field-case"]],
  [SK("name: a\ndescription: d\nallowed-tools: Read, Grep"), ["clean"]]
];
SKC.forEach(function (c, i) { expect("skill case " + i, codes(skill.check(c[0]), []), c[1]); });

// 2c. permission rules (generated from the permissions builder page)
var perms = require("../lib/permissions.js");
function lv(rule, kind, scope) { return perms.rule(rule, kind, scope || "project").map(function (x) { return x.lvl; }); }
[
  ["Write(src/**)", "allow", ["bad"]], ["Edit(src/**)", "allow", ["ok"]], ["Edit(./src/**)", "allow", []], ["Grep(secret)", "deny", ["bad"]],
  ["Bash", "allow", ["warn"]], ["Bash", "deny", ["ok"]], ["Bash(npm test)", "allow", []],
  ["Bash(git *)", "allow", ["warn"]], ["Bash(git commit *)", "allow", []], ["Bash(npx *)", "allow", ["warn"]],
  ["Bash(command:npm test)", "allow", ["bad"]], ["Bash(npm:* run)", "allow", ["bad"]],
  ["mcp__github__*", "allow", []], ["mcp__*", "allow", ["bad"]], ["mcp__github(x)", "deny", ["bad"]],
  ["WebFetch(example.com)", "allow", ["bad"]], ["WebFetch(domain:example.com)", "allow", []],
  ["WebFetch(domain:https://example.com/x)", "allow", ["bad"]], ["WebFetch(domain:*.example.com)", "allow", ["ok"]],
  ["Read(/Users/me/x)", "deny", ["bad"]], ["Read(C:\\x\\y)", "deny", ["bad"]], ["Read(//Users/me/x)", "deny", []],
  ["Bash(", "allow", ["bad"]], ["Edit()", "allow", ["bad"]], ["*", "allow", ["bad"]]
].forEach(function (c, i) { expect("perm rule " + i + " " + c[0], lv(c[0], c[1]), c[2]); });
expect("perm user scope", lv("Read(/notes/x)", "deny", "user"), ["warn"]);
expect("settings bad json", codes(perms.check("{"), []), ["json"]);
expect("settings none", codes(perms.check("{}"), []), ["no-permissions"]);
expect("settings type", codes(perms.check('{"permissions": []}'), []), ["permissions-type"]);
expect("settings list type", codes(perms.check('{"permissions": {"allow": "Bash"}}'), ["summary"]), ["list-type"]);
expect("settings rule type", codes(perms.check('{"permissions": {"allow": [5]}}'), ["summary"]), ["rule-type"]);
expect("settings clean", codes(perms.check('{"permissions": {"allow": ["Bash(npm test)"], "deny": ["Read(./.env)"]}}'), []), ["clean", "summary"]);
expect("settings finding", codes(perms.check('{"permissions": {"allow": ["Write(src/**)"], "ask": ["Bash(git push *)"]}}'), ["summary"]), ["perm-allow"]);

// 3. the command line, on a temporary project
var tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ccl-"));
expect("cli empty folder", cli.run([tmp]).code, 0);
expect("cli missing folder", cli.run([path.join(tmp, "nope")]).code, 2);
expect("cli unknown flag", cli.run([tmp, "--nope"]).code, 2);
fs.mkdirSync(path.join(tmp, ".claude", "agents", "team"), {recursive: true});
fs.writeFileSync(path.join(tmp, ".mcp.json"), JSON.stringify({mcpServers: {files: {command: "npx", args: ["-y", "x"]}}}));
fs.writeFileSync(path.join(tmp, ".claude", "agents", "reviewer.md"), A("name: reviewer\ndescription: Reviews code."));
var r = cli.run([tmp]);
expect("cli clean code", r.code, 0);
expect("cli clean summary", /2 files checked: 0 errors, 0 checks\.$/.test(r.text), true);
fs.writeFileSync(path.join(tmp, ".claude", "agents", "team", "bad.md"), A("name: team:bad\ndescription: b\ntools: Read, AskUserQuestion"));
fs.writeFileSync(path.join(tmp, ".mcp.json"), JSON.stringify({mcpServers: {api: {type: "sse", url: "https://x.example/sse"}}}));
r = cli.run([tmp]);
expect("cli error code", r.code, 1);
expect("cli error summary", /3 files checked: 1 error, 2 checks\.$/.test(r.text), true);
fs.unlinkSync(path.join(tmp, ".claude", "agents", "team", "bad.md"));
expect("cli warn only", cli.run([tmp]).code, 0);
expect("cli warn strict", cli.run([tmp, "--strict"]).code, 1);
var j = JSON.parse(cli.run([tmp, "--json"]).text);
expect("cli json", [j.errors, j.checks, j.files.length, j.files[0].file], [0, 1, 2, ".mcp.json"]);
// plugin layout
fs.mkdirSync(path.join(tmp, ".claude-plugin"));
fs.mkdirSync(path.join(tmp, "agents"));
fs.writeFileSync(path.join(tmp, ".claude-plugin", "plugin.json"), "{}");
fs.writeFileSync(path.join(tmp, "agents", "p.md"), A("name: p\ndescription: b\npermissionMode: plan"));
j = JSON.parse(cli.run([tmp, "--json"]).text);
expect("cli plugin agent", codes(j.files[2].findings, []), ["plugin-ignored"]);
fs.mkdirSync(path.join(tmp, ".claude", "skills", "review"), {recursive: true});
fs.writeFileSync(path.join(tmp, ".claude", "skills", "review", "SKILL.md"), SK('name: "a<b"\ndescription: d'));
fs.writeFileSync(path.join(tmp, ".claude", "skills", "review", "notes.md"), "not a skill file");
j = JSON.parse(cli.run([tmp, "--json"]).text);
var sk = j.files.filter(function (f) { return f.kind === "skill"; });
expect("cli skill", [sk.length, sk[0].file, codes(sk[0].findings, [])], [1, ".claude/skills/review/SKILL.md", ["name-angle"]]);
fs.writeFileSync(path.join(tmp, ".claude", "settings.json"), JSON.stringify({permissions: {allow: ["Write(src/**)"]}}));
j = JSON.parse(cli.run([tmp, "--json"]).text);
var st = j.files.filter(function (f) { return f.kind === "settings"; });
expect("cli settings", [st.length, st[0].file, codes(st[0].findings, ["summary"])], [1, ".claude/settings.json", ["perm-allow"]]);
// hooks in settings.json (lib/hooks.js through perms.check)
fs.writeFileSync(path.join(tmp, ".claude", "settings.json"), '{\n  "permissions": {"deny": ["Read(./.env)"]},\n  "hooks": {\n    "PreToolUse": [\n      {"type": "command", "command": "node guard.mjs"}\n    ]\n  }\n}\n');
j = JSON.parse(cli.run([tmp, "--json"]).text);
st = j.files.filter(function (f) { return f.kind === "settings"; });
var hb = st[0].findings.filter(function (x) { return x.code === "hook-bare-handler"; });
expect("cli hook bare handler", [codes(st[0].findings, ["summary"]), hb.length && hb[0].line], [["hook-bare-handler"], 5]);
expect("cli hook exit code", cli.run([tmp]).code !== 0, true);
fs.rmSync(tmp, {recursive: true, force: true});

var perms = require("../lib/permissions.js");
var HK = [
  ['{"hooks": {"PreToolUse": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "x"}]}]}}', ["no-permissions"]],
  ['{"hooks": {"Stop": [{"hooks": [{"type": "http", "url": "https://example.com/h"}]}]}}', ["no-permissions"]],
  ['{"hooks": {"PreToolUSE": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "x"}]}]}}', ["hook-event", "no-permissions"]],
  ['{"hooks": {"PreToolUse": [{"matcher": ["Edit", "Write"], "hooks": [{"type": "command", "command": "x"}]}]}}', ["matcher-array", "no-permissions"]],
  ['{"hooks": {"PostToolUse": [{"matcher": "edit|Write", "hooks": [{"type": "command", "command": "x"}]}]}}', ["matcher-case", "no-permissions"]],
  ['{"hooks": {"Stop": [{"matcher": "*"}]}}', ["hook-no-handlers", "no-permissions"]],
  ['{"mcpServers": {"db": {"command": "node"}}}', ["no-permissions", "settings-mcpservers"]],
  ['{"permissions": {"deny": ["Read(./.env)"]}, "hooks": {"Stop": [{"type": "command", "command": "x"}]}}', ["hook-bare-handler"]]
];
HK.push(['{"hooks": {"Stop": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "x"}]}]}}', ["matcher-ignored", "no-permissions"]]);
HK.push(['{"hooks": {"Stop": [{"matcher": "*", "hooks": [{"type": "command", "command": "x"}]}]}}', ["no-permissions"]]);
HK.push(['{"hooks": {"PreToolUse": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "x", "timeout": 5000}]}]}}', ["no-permissions", "timeout-ms"]]);
HK.push(['{"hooks": {"PreToolUse": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "x", "timeout": 30}]}]}}', ["no-permissions"]]);
function H(ev, h) { return JSON.stringify({hooks: {[ev]: [{hooks: [h]}]}}); }
HK.push([H("Stop", {type: "command", command: "x", "if": "Bash(git *)"}), ["if-wrong-event", "no-permissions"]]);
HK.push([H("PreToolUse", {type: "command", command: "x", "if": "Bash(git *)"}), ["no-permissions"]]);
HK.push([H("PreToolUse", {type: "command", command: "x", "if": "Bash(npm test && git push)"}), ["no-permissions"]]);
HK.push([H("PreToolUse", {type: "command", command: "x", "if": "Bash(git *) && Edit(*.ts)"}), ["if-combined", "no-permissions"]]);
HK.push([H("PreToolUse", {type: "command", command: "x", once: true}), ["no-permissions", "once-ignored"]]);
HK.push([H("PreToolUse", {type: "command", command: "node script.js", args: ["--fix"]}), ["exec-command-space", "no-permissions"]]);
HK.push([H("PreToolUse", {type: "command", command: "C:/Program Files/nodejs/node.exe", args: ["a.js"]}), ["no-permissions"]]);
HK.push([H("PreToolUse", {type: "command", command: "node", args: ["a.js"]}), ["no-permissions"]]);
HK.push([H("Stop", {type: "command"}), ["handler-missing", "no-permissions"]]);
HK.push([H("Stop", {type: "http"}), ["handler-missing", "no-permissions"]]);
HK.push([H("Stop", {command: "x", hooks: 1}), ["handler-type", "no-permissions"]]);
HK.push([H("Stop", {type: "shell", command: "x"}), ["handler-type", "no-permissions"]]);
HK.push([H("Stop", {type: "mcp_tool", server: "s", tool: "t"}), ["no-permissions"]]);
HK.forEach(function (c, i) { expect("hook case " + i, codes(perms.check(c[0], "project"), ["summary"]), c[1]); });
expect("hook event suggestion", perms.check('{"hooks": {"pretooluse": []}}', "project").filter(function (x) { return x.code === "hook-event"; })[0].text.indexOf('Did you mean "PreToolUse"') > 0, true);

console.log(count + " checks, " + fails + " failed");
console.log(fails ? "FAILED" : "ALL PASS");
process.exitCode = fails ? 1 : 0;
