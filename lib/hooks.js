// Hook checks for .claude/settings.json (same rules as the VS Code extension).
// Sources: code.claude.com/docs/en/hooks.md ("Configuration": three levels of nesting; event list; matcher table)
// and debug-your-config.md ("Check hooks", "Check common causes"), read 19 and 20 December 2026.
"use strict";

var HOOK_EVENTS = ["SessionStart", "Setup", "UserPromptSubmit", "UserPromptExpansion", "PreSkillShellCommand", "PreToolUse",
  "PermissionRequest", "PermissionDenied", "PostToolUse", "PostToolUseFailure", "PostToolBatch", "Notification",
  "MessageDisplay", "SubagentStart", "SubagentStop", "TaskCreated", "TaskCompleted", "Stop", "StopFailure", "Interrupt",
  "TeammateIdle", "InstructionsLoaded", "ConfigChange", "CwdChanged", "DirectoryAdded", "FileChanged", "WorktreeCreate",
  "WorktreeRemove", "PreCompact", "PostCompact", "PreModelSwitch", "PostModelSwitch", "Elicitation", "ElicitationResult",
  "SessionEnd"];
var TOOL_NAMES = ["Bash", "Edit", "Write", "Read", "Glob", "Grep", "WebFetch", "WebSearch", "NotebookEdit", "Agent", "Task", "MultiEdit", "PowerShell"];
var STOPS_FILE = ["PreToolUse", "PermissionRequest", "PreSkillShellCommand"];
// hooks.md matcher table: "no matcher support, always fires on every occurrence"; a matcher there "is silently ignored".
var NO_MATCHER = ["CwdChanged", "UserPromptSubmit", "PostToolBatch", "Stop", "TeammateIdle", "TaskCreated", "TaskCompleted",
  "WorktreeCreate", "WorktreeRemove", "MessageDisplay"];

// hooks.md common fields: "timeout": "Seconds before canceling" (command hooks default to 600 seconds).
// hooks.md common fields: "if" is "Only evaluated on" these events; "On other events, a hook with if set doesn't run".
var IF_EVENTS = ["PreToolUse", "PostToolUse", "PostToolUseFailure", "PermissionRequest", "PermissionDenied", "PreSkillShellCommand"];
var TYPES = ["command", "http", "mcp_tool", "prompt", "agent"];
function lineOfValue(text, key, val) {
  return nthLine(text, new RegExp("\"" + key + "\"\\s*:\\s*" + escRe(JSON.stringify(val))), 0);
}
function handlerFindings(ev, entry, text, add) {
  entry.hooks.forEach(function (h) {
    if (!h || typeof h !== "object" || Array.isArray(h)) return;
    var evLine = nthLine(text, new RegExp("\"" + escRe(ev) + "\"\\s*:"), 0);
    if (h.type === undefined) {
      add("bad", "handler-type", evLine, "A " + ev + " hook handler has no \"type\". It must be one of " + TYPES.join(", ") + ".");
    } else if (TYPES.indexOf(h.type) < 0) {
      add("bad", "handler-type", lineOfValue(text, "type", h.type), "\"type\": " + JSON.stringify(h.type) + " is not a hook type. It must be one of " + TYPES.join(", ") + ".");
    }
    // hooks.md command hook fields: command is required; http hook fields: url is required.
    if (h.type === "command" && typeof h.command !== "string") {
      add("bad", "handler-missing", evLine, "A " + ev + " command hook has no \"command\" string, which is required.");
    }
    if (h.type === "http" && typeof h.url !== "string") {
      add("bad", "handler-missing", evLine, "A " + ev + " http hook has no \"url\" string, which is required.");
    }
    // hooks.md exec form note: with args, a bare command name with whitespace makes the spawn fail.
    if (h.type === "command" && Array.isArray(h.args) && typeof h.command === "string" && /\s/.test(h.command.trim()) && !/[\/\\]/.test(h.command)) {
      add("bad", "exec-command-space", lineOfValue(text, "command", h.command),
        "With \"args\" set, \"command\" is the executable only, so " + JSON.stringify(h.command) + " cannot be spawned (there is no executable by that name). Move the extra words into \"args\".");
    }
    if (typeof h["if"] === "string") {
      if (IF_EVENTS.indexOf(ev) < 0) {
        add("bad", "if-wrong-event", lineOfValue(text, "if", h["if"]),
          "\"if\" is only evaluated on " + IF_EVENTS.join(", ") + ". On " + ev + " a hook with \"if\" set does not run. Remove \"if\" and filter inside the script.");
      } else if (/&&|\|\|/.test(h["if"].replace(/\([^)]*\)/g, ""))) {
        add("warn", "if-combined", lineOfValue(text, "if", h["if"]),
          "\"if\" holds exactly one permission rule; there is no && or || syntax. Define a separate hook handler for each condition.");
      }
    }
    // hooks.md common fields: once is "Only honored for hooks declared in skill frontmatter; ignored in settings files".
    if (h.once !== undefined) {
      add("warn", "once-ignored", nthLine(text, /"once"\s*:/, 0),
        "\"once\" is only honored for hooks in skill frontmatter. In a settings file it is ignored, so this " + ev + " hook runs every time.");
    }
    if (typeof h.timeout !== "number" || h.timeout < 1000) return;
    add("warn", "timeout-ms", nthLine(text, new RegExp("\"timeout\"\\s*:\\s*" + escRe(String(h.timeout)) + "(?![0-9])"), 0),
      "\"timeout\": " + h.timeout + " is in seconds, so this " + ev + " hook may run for " + Math.round(h.timeout / 60) +
      " minutes before it is canceled. For " + h.timeout / 1000 + " seconds write " + h.timeout / 1000 + ".");
  });
}

function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function nthLine(text, re, n) {
  var lines = text.split("\n"), seen = 0;
  for (var i = 0; i < lines.length; i++) if (re.test(lines[i])) { if (seen === n) return i + 1; seen++; }
  return 0;
}
function editDistance(a, b) {
  var prev = [], cur, i, j;
  for (j = 0; j <= b.length; j++) prev[j] = j;
  for (i = 1; i <= a.length; i++) {
    cur = [i];
    for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
function closestEvent(name) {
  var low = name.toLowerCase(), best = null, bestD = 3;
  for (var i = 0; i < HOOK_EVENTS.length; i++) {
    if (HOOK_EVENTS[i].toLowerCase() === low) return HOOK_EVENTS[i];
    var d = editDistance(low, HOOK_EVENTS[i].toLowerCase());
    if (d < bestD) { bestD = d; best = HOOK_EVENTS[i]; }
  }
  return best;
}

function check(text) {
  var obj, out = [], arrays = 0;
  try { obj = JSON.parse(text); } catch (e) { return []; }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return [];
  function add(level, code, line, t) { var f = {level: level, code: code, text: t}; if (line) f.line = line; out.push(f); }
  if (obj.mcpServers !== undefined) {
    add("warn", "settings-mcpservers", nthLine(text, /"mcpServers"\s*:/, 0),
      "settings.json does not read an \"mcpServers\" key, so these servers never appear. Put project servers in .mcp.json at the repository root, or run claude mcp add --scope user.");
  }
  var hooks = obj.hooks;
  if (!hooks || typeof hooks !== "object" || Array.isArray(hooks)) return out;
  Object.keys(hooks).forEach(function (ev) {
    if (HOOK_EVENTS.indexOf(ev) < 0) {
      var near = closestEvent(ev);
      add("bad", "hook-event", nthLine(text, new RegExp("\"" + escRe(ev) + "\"\\s*:"), 0),
        JSON.stringify(ev) + ": not a hook event Claude Code knows, so these hooks never run." +
        (near ? " Did you mean " + JSON.stringify(near) + "?" : " Event names are case sensitive."));
    }
    if (!Array.isArray(hooks[ev])) return;
    hooks[ev].forEach(function (entry) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return;
      if (!Array.isArray(entry.hooks)) {
        var evLine = nthLine(text, new RegExp("\"" + escRe(ev) + "\"\\s*:"), 0), at = evLine;
        if (typeof entry.command === "string" || typeof entry.url === "string") {
          var needle = JSON.stringify(typeof entry.command === "string" ? entry.command : entry.url), ls = text.split("\n");
          for (var k = evLine; k < ls.length; k++) if (ls[k].indexOf(needle) >= 0) { at = k + 1; break; }
        }
        var bare = entry.type !== undefined || entry.command !== undefined || entry.url !== undefined;
        add("bad", bare ? "hook-bare-handler" : "hook-no-handlers", at,
          (bare ? "This " + ev + " entry is a hook handler placed directly under the event. " : "This " + ev + " entry has no \"hooks\" array. ") +
          "Hooks have three levels: the event, then a matcher group, then a \"hooks\" array of handlers. As written it defines no handler, so nothing runs. " +
          (bare ? "Wrap it: {\"matcher\": \"Bash\", \"hooks\": [ this object ]}; without a matcher it runs on every " + ev + "." : "Put the handlers in \"hooks\": [ ... ]."));
        return;
      }
      handlerFindings(ev, entry, text, add);
      var m = entry.matcher;
      if (typeof m === "string" && m !== "" && m !== "*" && NO_MATCHER.indexOf(ev) >= 0) {
        add("warn", "matcher-ignored", nthLine(text, new RegExp("\"matcher\"\\s*:\\s*" + escRe(JSON.stringify(m))), 0),
          ev + " has no matcher support, so \"matcher\": " + JSON.stringify(m) + " is silently ignored and the hook runs on every " + ev +
          ". Filter inside the hook script instead.");
        return;
      }
      if (Array.isArray(m)) {
        add("bad", "matcher-array", nthLine(text, /"matcher"\s*:\s*\[/, arrays++),
          "\"matcher\" must be one string, not an array: use \"Edit|Write\" to match several tools. Claude Code reports the entry as an invalid setting" +
          (STOPS_FILE.indexOf(ev) >= 0 ? ", and under " + ev + " none of this file's other hooks load either." : "."));
      } else if (typeof m === "string") {
        var badNames = m.split(/[|,]/).map(function (s) { return s.trim(); }).filter(function (s) {
          return TOOL_NAMES.some(function (t) { return t !== s && t.toLowerCase() === s; });
        });
        if (badNames.length) {
          var fix = badNames.map(function (s) { return TOOL_NAMES.filter(function (t) { return t.toLowerCase() === s; })[0]; });
          add("warn", "matcher-case", nthLine(text, new RegExp("\"matcher\"\\s*:\\s*" + escRe(JSON.stringify(m))), 0),
            "\"matcher\": " + JSON.stringify(m) + " matches nothing: matching is case sensitive and tool names are capitalized. Use " +
            fix.map(function (x) { return JSON.stringify(x); }).join(", ") + ".");
        }
      }
    });
  });
  return out;
}

module.exports = {check: check, events: HOOK_EVENTS, closestEvent: closestEvent};
