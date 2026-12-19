"use strict";
// Claude Setup Lint for the editor: shows the mistakes that make Claude Code config files fail quietly,
// as you type. Same rules as the claude-setup-lint command line tool. No dependencies, no network.
var vscode = require("vscode");
var path = require("path");
var fs = require("fs");
var mcp = require("./lib/mcp.js");
var agent = require("./lib/agent.js");
var skill = require("./lib/skill.js");
var perms = require("./lib/permissions.js");
var claudemd = require("./lib/claudemd.js");

var AUDIT_URL = "https://machinebout.github.io/claude-code-setup-audit/";
var PACK_URL = "https://machinebout.github.io/claude-code-team-guardrails/";
var RULES_URL = "https://github.com/machinebout/claude-setup-lint#what-it-catches";

// Which checker a file needs, from its path alone. Returns null for files this extension does not read.
function kindOf(fsPath, folderPath) {
  var p = fsPath.split(path.sep).join("/");
  var base = path.basename(p);
  if (base === ".mcp.json") return "mcp";
  if (base === ".claude.json" && path.resolve(fsPath).toLowerCase() === path.join(require("os").homedir(), ".claude.json").toLowerCase()) return "claudejson";
  if (/^(CLAUDE\.md|CLAUDE\.local\.md|AGENTS\.md)$/.test(base)) return "memory";
  if (/\/\.claude\/settings(\.local)?\.json$/.test(p)) return "settings";
  if (base === "SKILL.md" && /\/(\.claude\/)?skills\//.test(p)) return "skill";
  if (/\.md$/i.test(base) && /\/\.claude\/agents\//.test(p)) return "agent";
  if (/\.md$/i.test(base) && /\/agents\//.test(p) && folderPath &&
      fs.existsSync(path.join(folderPath, ".claude-plugin", "plugin.json"))) return "plugin-agent";
  return null;
}

// Settings in ~/.claude are user settings: there a single leading slash in a path rule anchors at ~/.claude.
function scopeOf(fsPath) {
  var userDir = path.join(require("os").homedir(), ".claude") + path.sep;
  var p = path.resolve(fsPath);
  var win = process.platform === "win32";
  return (win ? p.toLowerCase().indexOf(userDir.toLowerCase()) : p.indexOf(userDir)) === 0 ? "user" : "project";
}

// Hook event names as documented (taken from the bundled settings schema, so there is one list only).
var HOOK_EVENTS = (function () {
  try {
    var s = JSON.parse(fs.readFileSync(path.join(__dirname, "schemas", "settings.schema.json"), "utf8"));
    return s.properties.hooks.propertyNames["enum"].slice();
  } catch (e) { return []; }
})();

function editDistance(a, b) {
  var prev = [], cur, i, j;
  for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++) {
    cur = [i];
    for (j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

// The closest documented event: same letters in another case first, else at most 2 edits away.
function closestEvent(name) {
  var low = name.toLowerCase(), best = null, bestD = 3;
  for (var i = 0; i < HOOK_EVENTS.length; i++) {
    if (HOOK_EVENTS[i].toLowerCase() === low) return HOOK_EVENTS[i];
    var d = editDistance(low, HOOK_EVENTS[i].toLowerCase());
    if (d < bestD) { bestD = d; best = HOOK_EVENTS[i]; }
  }
  return best;
}

// A hook under an event name Claude Code does not know never runs, and nothing says so.
function hookEventFindings(text) {
  var obj;
  try { obj = JSON.parse(text); } catch (e) { return []; }
  if (!obj || typeof obj.hooks !== "object" || Array.isArray(obj.hooks) || !HOOK_EVENTS.length) return [];
  return Object.keys(obj.hooks).filter(function (k) { return HOOK_EVENTS.indexOf(k) < 0; }).map(function (k) {
    var near = closestEvent(k);
    return {level: "bad", code: "hook-event",
      text: JSON.stringify(k) + ": not a hook event Claude Code knows, so these hooks never run." +
        (near ? " Did you mean " + JSON.stringify(near) + "?" : " Event names are case sensitive.")};
  });
}

// statusline.md, "Windows configuration": Git Bash treats unquoted backslashes as escape characters, so a Windows
// path such as C:\Users\me\script.mjs loses its separators and the command fails without a visible error.
function statusLineFindings(text) {
  var obj;
  try { obj = JSON.parse(text); } catch (e) { return []; }
  var sl = obj && obj.statusLine;
  if (!sl || typeof sl !== "object" || typeof sl.command !== "string") return [];
  if (!/(^|[\s"'=])([A-Za-z]:\\|~\\|%[A-Za-z_]+%\\)/.test(sl.command)) return [];
  var esc = JSON.stringify(sl.command).slice(1, -1), lines = text.split("\n"), line = 0;
  for (var i = 0; i < lines.length; i++) if (lines[i].indexOf(esc) >= 0) { line = i + 1; break; }
  return [{level: "warn", code: "statusline-backslash", line: line || undefined,
    text: "statusLine command uses backslashes in a Windows path. On Windows, Claude Code runs it through Git Bash when Git Bash is installed, which reads backslashes as escape characters, so the command fails without a visible error. Use forward slashes (C:/Users/...) or ~."}];
}

// debug-your-config.md, "Check hooks" and "Check common causes" (read 19 Dec 2026).
var TOOL_NAMES = ["Bash", "Edit", "Write", "Read", "Glob", "Grep", "WebFetch", "WebSearch", "NotebookEdit", "Agent", "Task", "MultiEdit", "PowerShell"];
var STOPS_FILE = ["PreToolUse", "PermissionRequest", "PreSkillShellCommand"];
// hooks.md matcher table: "no matcher support, always fires on every occurrence"; a matcher there "is silently ignored".
var NO_MATCHER = ["CwdChanged", "UserPromptSubmit", "PostToolBatch", "Stop", "TeammateIdle", "TaskCreated", "TaskCompleted",
  "WorktreeCreate", "WorktreeRemove", "MessageDisplay"];
var IF_EVENTS = ["PreToolUse", "PostToolUse", "PostToolUseFailure", "PermissionRequest", "PermissionDenied", "PreSkillShellCommand"];
function nthLine(text, re, n) {
  var lines = text.split("\n"), seen = 0;
  for (var i = 0; i < lines.length; i++) if (re.test(lines[i])) { if (seen === n) return i + 1; seen++; }
  return 0;
}
function configFindings(text) {
  var obj, out = [], arrays = 0;
  try { obj = JSON.parse(text); } catch (e) { return []; }
  if (!obj || typeof obj !== "object") return [];
  if (obj.mcpServers !== undefined) {
    out.push({level: "warn", code: "settings-mcpservers", line: nthLine(text, /"mcpServers"\s*:/, 0) || undefined,
      text: "settings.json does not read an \"mcpServers\" key, so these servers never appear. Put project servers in .mcp.json at the repository root, or run claude mcp add --scope user."});
  }
  var hooks = obj.hooks;
  if (!hooks || typeof hooks !== "object" || Array.isArray(hooks)) return out;
  Object.keys(hooks).forEach(function (ev) {
    if (!Array.isArray(hooks[ev])) return;
    hooks[ev].forEach(function (entry) {
      if (!entry || typeof entry !== "object") return;
      // hooks.md "Configuration": three levels of nesting: hook event > matcher group > "hooks" array of handlers;
      // an omitted matcher matches every occurrence (hooks.md matcher table).
      if (!Array.isArray(entry.hooks) && !Array.isArray(entry)) {
        var evLine = nthLine(text, new RegExp("\"" + escRe(ev) + "\"\\s*:"), 0), at = evLine;
        if (typeof entry.command === "string" || typeof entry.url === "string") {
          var needle = JSON.stringify(typeof entry.command === "string" ? entry.command : entry.url), ls = text.split("\n");
          for (var k = evLine; k < ls.length; k++) if (ls[k].indexOf(needle) >= 0) { at = k + 1; break; }
        }
        var bare = entry.type !== undefined || entry.command !== undefined || entry.url !== undefined;
        out.push({level: "bad", code: bare ? "hook-bare-handler" : "hook-no-handlers", line: at || undefined,
          text: (bare ? "This " + ev + " entry is a hook handler placed directly under the event. " : "This " + ev + " entry has no \"hooks\" array. ") +
            "Hooks have three levels: the event, then a matcher group, then a \"hooks\" array of handlers. As written it defines no handler, so nothing runs. " +
            (bare ? "Wrap it: {\"matcher\": \"Bash\", \"hooks\": [ this object ]}; without a matcher it runs on every " + ev + "." : "Put the handlers in \"hooks\": [ ... ].")});
        return;
      }
      // hooks.md common fields: "timeout": "Seconds before canceling".
      entry.hooks.forEach(function (h) {
        if (!h || typeof h !== "object" || Array.isArray(h)) return;
        var hl = nthLine(text, new RegExp("\"" + escRe(ev) + "\"\\s*:"), 0) || undefined;
        var lov = function (k, v) { return nthLine(text, new RegExp("\"" + k + "\"\\s*:\\s*" + escRe(JSON.stringify(v))), 0) || undefined; };
        // hooks.md command hook fields: command is required; http hook fields: url is required.
        if (h.type === "command" && typeof h.command !== "string") out.push({level: "bad", code: "handler-missing", line: hl, text: "A " + ev + " command hook has no \"command\" string, which is required."});
        if (h.type === "http" && typeof h.url !== "string") out.push({level: "bad", code: "handler-missing", line: hl, text: "A " + ev + " http hook has no \"url\" string, which is required."});
        // hooks.md exec form note: with args, a bare command name with whitespace makes the spawn fail.
        if (h.type === "command" && Array.isArray(h.args) && typeof h.command === "string" && /\s/.test(h.command.trim()) && !/[\/\\]/.test(h.command)) {
          out.push({level: "bad", code: "exec-command-space", line: lov("command", h.command),
            text: "With \"args\" set, \"command\" is the executable only, so " + JSON.stringify(h.command) + " cannot be spawned (there is no executable by that name). Move the extra words into \"args\"."});
        }
        // hooks.md common fields: "if" is only evaluated on six events; on others a hook with "if" set doesn't run.
        if (typeof h["if"] === "string") {
          if (IF_EVENTS.indexOf(ev) < 0) {
            out.push({level: "bad", code: "if-wrong-event", line: lov("if", h["if"]),
              text: "\"if\" is only evaluated on " + IF_EVENTS.join(", ") + ". On " + ev + " a hook with \"if\" set does not run. Remove \"if\" and filter inside the script."});
          } else if (/&&|\|\|/.test(h["if"].replace(/\([^)]*\)/g, ""))) {
            out.push({level: "warn", code: "if-combined", line: lov("if", h["if"]),
              text: "\"if\" holds exactly one permission rule; there is no && or || syntax. Define a separate hook handler for each condition."});
          }
        }
        // hooks.md common fields: once is only honored in skill frontmatter, ignored in settings files.
        if (h.once !== undefined) {
          out.push({level: "warn", code: "once-ignored", line: nthLine(text, /"once"\s*:/, 0) || undefined,
            text: "\"once\" is only honored for hooks in skill frontmatter. In a settings file it is ignored, so this " + ev + " hook runs every time."});
        }
        if (typeof h.timeout !== "number" || h.timeout < 1000) return;
        out.push({level: "warn", code: "timeout-ms", line: nthLine(text, new RegExp("\"timeout\"\\s*:\\s*" + escRe(String(h.timeout)) + "(?![0-9])"), 0) || undefined,
          text: "\"timeout\": " + h.timeout + " is in seconds, so this " + ev + " hook may run for " + Math.round(h.timeout / 60) +
            " minutes before it is canceled. For " + h.timeout / 1000 + " seconds write " + h.timeout / 1000 + "."});
      });
      var m = entry.matcher;
      if (typeof m === "string" && m !== "" && m !== "*" && NO_MATCHER.indexOf(ev) >= 0) {
        out.push({level: "warn", code: "matcher-ignored", line: nthLine(text, new RegExp("\"matcher\"\\s*:\\s*" + escRe(JSON.stringify(m))), 0) || undefined,
          text: ev + " has no matcher support, so \"matcher\": " + JSON.stringify(m) + " is silently ignored and the hook runs on every " + ev +
            ". Filter inside the hook script instead."});
        return;
      }
      if (Array.isArray(m)) {
        out.push({level: "bad", code: "matcher-array", line: nthLine(text, /"matcher"\s*:\s*\[/, arrays++) || undefined,
          text: "\"matcher\" must be one string, not an array: use \"Edit|Write\" to match several tools. Claude Code reports the entry as an invalid setting" +
            (STOPS_FILE.indexOf(ev) >= 0 ? ", and under " + ev + " none of this file's other hooks load either." : ".")});
      } else if (typeof m === "string") {
        var bad = m.split(/[|,]/).map(function (s) { return s.trim(); }).filter(function (s) {
          return TOOL_NAMES.some(function (t) { return t !== s && t.toLowerCase() === s; });
        });
        if (bad.length) {
          var fix = bad.map(function (s) { return TOOL_NAMES.filter(function (t) { return t.toLowerCase() === s; })[0]; });
          out.push({level: "warn", code: "matcher-case", line: nthLine(text, new RegExp("\"matcher\"\\s*:\\s*" + escRe(JSON.stringify(m))), 0) || undefined,
            text: "\"matcher\": " + JSON.stringify(m) + " matches nothing: matching is case sensitive and tool names are capitalized. Use " + fix.map(function (x) { return JSON.stringify(x); }).join(", ") + "."});
        }
      }
    });
  });
  return out;
}

// debug-your-config.md: "~/.claude.json holds app state and UI toggles. permissions, hooks, and env belong in
// ~/.claude/settings.json. These are two different files."
function claudeJsonFindings(text) {
  var obj;
  try { obj = JSON.parse(text); } catch (e) { return []; }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return [];
  return ["permissions", "hooks", "env"].filter(function (k) { return obj[k] !== undefined; }).map(function (k) {
    return {level: "warn", code: "claude-json-settings", line: nthLine(text, new RegExp("^\\s{0,4}\"" + k + "\"\\s*:"), 0) || undefined,
      text: "\"" + k + "\" in ~/.claude.json is ignored: that file holds app state and UI toggles. Put \"" + k + "\" in ~/.claude/settings.json (a different file)."};
  });
}

function findings(kind, text, fsPath) {
  if (kind === "claudejson") return claudeJsonFindings(text);
  if (kind === "mcp") {
    var inClaude = fsPath && /[\\/]\.claude[\\/]\.mcp\.json$/.test(fsPath) ? [{level: "bad", code: "mcp-in-dot-claude", line: 1,
      text: "This .mcp.json is inside .claude/, where Claude Code never loads it. Project MCP config goes at the repository root as .mcp.json."}] : [];
    return inClaude.concat(mcp.check(text));
  }
  if (kind === "settings") return perms.check(text, fsPath ? scopeOf(fsPath) : "project").concat(hookEventFindings(text), statusLineFindings(text), configFindings(text));
  if (kind === "skill") return skill.check(text);
  if (kind === "memory") return claudemd.check(text, fsPath, function (p) { try { return fs.statSync(p).isFile(); } catch (e) { return false; } });
  return agent.check(text, {plugin: kind === "plugin-agent"});
}

// Some rule texts are shared with the web checker and carry <code> tags and HTML entities.
function plain(s) {
  return String(s).replace(/<\/?code>/g, "`").replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

// .mcp.json findings carry no line number but start with the server name ("name": ...): put them on the line
// where that server's key is written. Returns a 1 based line number, or 0 when not found.
function lineOf(doc, text, code) {
  var all = doc.getText().split("\n"), i;
  var r = /^(?:allow|deny|ask) rule (.+?): /.exec(String(text));
  if (r) {
    for (i = 0; i < all.length; i++) if (all[i].indexOf(JSON.stringify(r[1])) >= 0) return i + 1;
    return 0;
  }
  var m = /^"([^"]+)": /.exec(String(text));
  var key = m ? "\"" + m[1] + "\"" : (code === "no-mcpservers" ? "\"servers\"" : null);
  if (!key) return 0;
  for (var i = 0; i < all.length; i++) if (all[i].indexOf(key) >= 0 && /"\s*:/.test(all[i].slice(all[i].indexOf(key)))) return i + 1;
  return 0;
}

function toDiagnostics(found, doc) {
  var out = [];
  found.forEach(function (x) {
    if (x.level !== "bad" && x.level !== "warn" && x.level !== "info") return;
    var line = Math.max(0, Math.min((x.line || lineOf(doc, x.text, x.code) || 1) - 1, doc.lineCount - 1));
    var range = doc.lineAt(line).range;
    var sev = x.level === "bad" ? vscode.DiagnosticSeverity.Error : x.level === "warn" ? vscode.DiagnosticSeverity.Warning : vscode.DiagnosticSeverity.Information;
    var d = new vscode.Diagnostic(range, plain(x.text), sev);
    d.source = "claude-setup-lint";
    d.code = {value: x.code, target: vscode.Uri.parse(RULES_URL)};
    out.push(d);
  });
  return out;
}

function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

// One click fixes for findings whose correct form is certain.
// Returns [{title, at, len, to}]: replace len characters at offset at with to.
function fixesFor(code, message, text) {
  var out = [], m, i;
  if (code === "no-mcpservers" && (i = text.indexOf("\"servers\"")) >= 0 && /^"servers"\s*:/.test(text.slice(i))) {
    out.push({title: "Rename \"servers\" to \"mcpServers\"", at: i, len: 9, to: "\"mcpServers\""});
  }
  m = /rule ((?:Write|NotebookEdit|MultiEdit|Grep|Glob)\([^)]*\)): .*Use `((?:Edit|Read)\([^)]*\))`/.exec(message);
  if (m && (i = text.indexOf("\"" + m[1] + "\"")) >= 0) {
    out.push({title: "Change the rule to " + m[2], at: i, len: m[1].length + 2, to: "\"" + m[2] + "\""});
  }
  // a remote server written with a url but no type: add "type": "http" as its first field
  if (code === "url-no-type" && (m = /^"([^"]+)": /.exec(message))) {
    var re = new RegExp("\"" + escRe(m[1]) + "\"\\s*:\\s*\\{"), k = re.exec(text);
    if (k) out.push({title: "Add \"type\": \"http\"", at: k.index + k[0].length, len: 0, to: " \"type\": \"http\","});
  }
  // a misspelled hook event with one clear match: rename the key
  if (code === "hook-event" && (m = /^"([^"]+)": .*Did you mean "([^"]+)"\?/.exec(message))) {
    var hk = new RegExp("\"" + escRe(m[1]) + "\"(?=\\s*:)").exec(text);
    if (hk) out.push({title: "Rename \"" + m[1] + "\" to \"" + m[2] + "\"", at: hk.index, len: hk[0].length, to: "\"" + m[2] + "\""});
  }
  // trailing comma before a closing bracket: remove the first one
  if (code === "json-comma" && (k = /,(\s*[}\]])/.exec(text))) {
    out.push({title: "Remove the trailing comma", at: k.index, len: 1, to: ""});
  }
  // a hook handler placed directly under its event: wrap the first such object in {"hooks": [ ... ]}
  if (code === "hook-bare-handler" && (m = /^This (\S+) entry is a hook handler/.exec(message))) {
    var span = bareHandlerSpan(text, m[1]);
    if (span) out.push({title: "Wrap it in a matcher group ({\"hooks\": [ ... ]})", at: span[0], len: span[1] - span[0],
      to: "{\"hooks\": [" + text.slice(span[0], span[1]) + "]}"});
  }
  return out;
}

// end index of the JSON value starting at i (object or array), honouring strings; -1 if unbalanced
function valueEnd(text, i) {
  var depth = 0, inStr = false;
  for (var j = i; j < text.length; j++) {
    var c = text[j];
    if (inStr) { if (c === "\\") j++; else if (c === "\"") inStr = false; continue; }
    if (c === "\"") inStr = true;
    else if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") { depth--; if (depth === 0) return j + 1; }
  }
  return -1;
}
// [start, end) of the first object in the event's array that has no "hooks" array but a type, command or url
function bareHandlerSpan(text, ev) {
  var re = new RegExp("\"" + escRe(ev) + "\"\\s*:\\s*\\["), k = re.exec(text);
  if (!k) return null;
  var i = k.index + k[0].length - 1, end = valueEnd(text, i);
  if (end < 0) return null;
  for (var j = i + 1; j < end - 1; j++) {
    if (text[j] !== "{") continue;
    var e = valueEnd(text, j), o;
    if (e < 0) return null;
    try { o = JSON.parse(text.slice(j, e)); } catch (x) { o = null; }
    if (o && !Array.isArray(o.hooks) && (o.type !== undefined || o.command !== undefined || o.url !== undefined)) return [j, e];
    j = e - 1;
  }
  return null;
}

var codeActions = {
  provideCodeActions: function (doc, range, ctx) {
    var actions = [], text = doc.getText();
    (ctx.diagnostics || []).forEach(function (d) {
      if (d.source !== "claude-setup-lint") return;
      fixesFor(d.code && d.code.value, d.message, text).forEach(function (f) {
        var a = new vscode.CodeAction(f.title, vscode.CodeActionKind.QuickFix);
        a.edit = new vscode.WorkspaceEdit();
        a.edit.replace(doc.uri, new vscode.Range(doc.positionAt(f.at), doc.positionAt(f.at + f.len)), f.to);
        a.diagnostics = [d];
        a.isPreferred = true;
        actions.push(a);
      });
    });
    return actions;
  }
};

function lintDocument(collection, doc) {
  if (!doc || doc.uri.scheme !== "file") return -1;
  var folder = vscode.workspace.getWorkspaceFolder(doc.uri);
  var kind = kindOf(doc.uri.fsPath, folder ? folder.uri.fsPath : null);
  if (!kind) return -1;
  var diags;
  try { diags = toDiagnostics(findings(kind, doc.getText(), doc.uri.fsPath), doc); }
  catch (e) { diags = []; }
  collection.set(doc.uri, diags);
  return diags.length;
}

var GLOBS = ["**/.mcp.json", "**/.claude/settings.json", "**/.claude/settings.local.json",
  "**/.claude/agents/**/*.md", "**/skills/**/SKILL.md", "**/agents/**/*.md", "**/CLAUDE.md", "**/CLAUDE.local.md", "**/AGENTS.md"];

function checkWorkspace(collection) {
  var exclude = "**/node_modules/**";
  return Promise.all(GLOBS.map(function (g) { return vscode.workspace.findFiles(g, exclude, 500); }))
    .then(function (lists) {
      var seen = {}, uris = [];
      lists.forEach(function (l) { l.forEach(function (u) { if (!seen[u.toString()]) { seen[u.toString()] = 1; uris.push(u); } }); });
      return Promise.all(uris.map(function (u) { return vscode.workspace.openTextDocument(u).then(function (doc) { return lintDocument(collection, doc); }, function () { return -1; }); }));
    })
    .then(function (counts) {
      var checked = counts.filter(function (c) { return c >= 0; });
      var files = checked.length;
      var problems = checked.reduce(function (a, b) { return a + b; }, 0);
      return {files: files, problems: problems};
    });
}

function activate(context) {
  var collection = vscode.languages.createDiagnosticCollection("claude-setup-lint");
  context.subscriptions.push(collection);
  vscode.workspace.textDocuments.forEach(function (d) { lintDocument(collection, d); });
  var selector = [{scheme: "file", pattern: "**/.mcp.json"}, {scheme: "file", pattern: "**/.claude/settings*.json"}];
  context.subscriptions.push(
    vscode.languages.registerCodeActionsProvider(selector, codeActions, {providedCodeActionKinds: [vscode.CodeActionKind.QuickFix]}),
    vscode.workspace.onDidOpenTextDocument(function (d) { lintDocument(collection, d); }),
    vscode.workspace.onDidChangeTextDocument(function (e) { lintDocument(collection, e.document); }),
    vscode.workspace.onDidCloseTextDocument(function (d) { if (kindOf(d.uri.fsPath, null)) collection.delete(d.uri); }),
    vscode.commands.registerCommand("claudeSetupLint.checkWorkspace", function () {
      return checkWorkspace(collection).then(function (r) {
        var msg = "Claude Setup Lint: " + r.files + (r.files === 1 ? " file" : " files") + " checked, " +
          r.problems + (r.problems === 1 ? " problem." : " problems.");
        if (!r.files) msg = "Claude Setup Lint: no .mcp.json, settings, CLAUDE.md, subagent or skill files in this workspace.";
        var more = "Get it fixed for you";
        var pack = "Team guardrails pack";
        return vscode.window.showInformationMessage(msg, more, pack).then(function (pick) {
          if (pick === more) vscode.env.openExternal(vscode.Uri.parse(AUDIT_URL));
          if (pick === pack) vscode.env.openExternal(vscode.Uri.parse(PACK_URL));
          return r;
        });
      });
    }),
    vscode.commands.registerCommand("claudeSetupLint.setupAudit", function () {
      return vscode.env.openExternal(vscode.Uri.parse(AUDIT_URL));
    }),
    vscode.commands.registerCommand("claudeSetupLint.guardrailsPack", function () {
      return vscode.env.openExternal(vscode.Uri.parse(PACK_URL));
    })
  );
  checkWorkspace(collection).catch(function () {});
}

function deactivate() {}

module.exports = {activate: activate, deactivate: deactivate, kindOf: kindOf, scopeOf: scopeOf, findings: findings, fixesFor: fixesFor, codeActions: codeActions, closestEvent: closestEvent};
