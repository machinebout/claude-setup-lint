"use strict";
// Checks a Claude Code subagent file (.claude/agents/<name>.md). No dependencies.
// The frontmatter reader is deliberately small: it reads top-level "key: value" lines, quoted strings, block
// scalars and simple lists. Anything it cannot read is reported as "not read", never as an error.

var FIELDS = ["name", "description", "tools", "disallowedTools", "model", "permissionMode", "maxTurns", "skills",
  "memory", "background", "isolation", "omitClaudeMd", "effort", "color", "hooks", "mcpServers"];
var REMOVED = ["AskUserQuestion", "EnterPlanMode", "ExitPlanMode"];
var PLUGIN_IGNORED = ["hooks", "mcpServers", "permissionMode"];

function norm(k) { return k.toLowerCase().replace(/[_-]/g, ""); }

function unquote(s) {
  if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') {
    var o = "", t = s.slice(1, -1);
    for (var i = 0; i < t.length; i++) {
      var c = t.charAt(i);
      if (c === "\\" && i + 1 < t.length) { var d = t.charAt(++i); o += d === "n" ? "\n" : d === "t" ? "\t" : d; }
      else o += c;
    }
    return o;
  }
  if (s.length >= 2 && s.charAt(0) === "'" && s.charAt(s.length - 1) === "'") return s.slice(1, -1).replace(/''/g, "'");
  return s;
}

function frontmatter(text) {
  var t = String(text || "");
  if (t.charCodeAt(0) === 65279) t = t.slice(1);
  var L = t.split(/\r?\n/);
  if (L[0].trim() !== "---") return {error: "none"};
  var end = -1, i;
  for (i = 1; i < L.length; i++) { if (L[i].trim() === "---") { end = i; break; } }
  if (end < 0) return {error: "unclosed"};
  var fields = {}, order = [], unread = [], cur = null;
  for (i = 1; i < end; i++) {
    var line = L[i];
    if (/^\s*(#.*)?$/.test(line)) continue;
    var m = /^([A-Za-z_][A-Za-z0-9_-]*):(?:[ \t]+(.*))?$/.exec(line);
    if (m) {
      var rest = (m[2] || "").trim();
      cur = {key: m[1], line: i + 1, kind: "plain", value: "", items: null, sub: []};
      if (!rest) cur.kind = "nested";
      else if (rest.charAt(0) === "|" || rest.charAt(0) === ">") cur.kind = "block";
      else if (rest.charAt(0) === '"' || rest.charAt(0) === "'") {
        var q = rest.charAt(0), closed = rest.length >= 2 && rest.charAt(rest.length - 1) === q;
        if (closed) cur.value = unquote(rest); else { cur.kind = "unread"; unread.push(m[1]); }
      }
      else if (rest.charAt(0) === "[") {
        if (rest.charAt(rest.length - 1) === "]") {
          cur.kind = "list";
          cur.items = rest.slice(1, -1).split(",").map(function (x) { return unquote(x.trim()); }).filter(function (x) { return x; });
        } else { cur.kind = "unread"; unread.push(m[1]); }
      }
      else if (rest.charAt(0) === "{") { cur.kind = "unread"; unread.push(m[1]); }
      else cur.value = rest.replace(/\s+#.*$/, "").trim();
      fields[m[1]] = cur; order.push(m[1]);
    } else if (cur && /^(\s+|- )/.test(line)) {
      cur.sub.push(line);
    } else {
      unread.push("line " + (i + 1));
    }
  }
  order.forEach(function (k) {
    var f = fields[k];
    if (f.kind === "block") f.value = f.sub.map(function (x) { return x.trim(); }).join(" ").trim();
    if (f.kind === "nested" && !f.sub.length) { f.kind = "plain"; f.value = ""; }
    if (f.kind === "nested") {
      var dash = f.sub.filter(function (x) { return /^\s*- /.test(x); });
      if (dash.length && dash.length === f.sub.length) { f.kind = "list"; f.items = dash.map(function (x) { return unquote(x.replace(/^\s*- /, "").trim()); }); }
    }
  });
  return {fields: fields, order: order, unread: unread, bodyLine: end + 2, body: L.slice(end + 1).join("\n")};
}

function listOf(f) {
  if (!f) return [];
  if (f.kind === "list") return f.items;
  if (f.kind === "plain") return f.value.split(",").map(function (x) { return x.trim(); }).filter(function (x) { return x; });
  return [];
}

// opts.plugin: the file belongs to a plugin's agents/ folder
function check(text, opts) {
  var n = [], plugin = !!(opts && opts.plugin);
  function add(level, code, t, line) { n.push({level: level, code: code, text: t, line: line || 1}); }
  var fm = frontmatter(text);
  if (fm.error === "none") { add("bad", "no-frontmatter", "The file does not start with a YAML frontmatter block between --- lines. A subagent needs one with name and description."); return n; }
  if (fm.error === "unclosed") { add("bad", "frontmatter-unclosed", "The frontmatter block is opened with --- but never closed."); return n; }
  var F = fm.fields;
  fm.order.forEach(function (k) {
    if (FIELDS.indexOf(k) >= 0) return;
    var hit = FIELDS.filter(function (x) { return norm(x) === norm(k); })[0];
    if (hit) add("warn", "field-case", "\"" + k + "\" should be written \"" + hit + "\". Claude Code ignores a field it does not recognise without reporting an error.", F[k].line);
  });
  var nameF = F.name, descF = F.description;
  if (!nameF || (nameF.kind === "plain" && !nameF.value)) add("bad", "name-empty", "A name is required.", nameF ? nameF.line : 1);
  else if (nameF.kind === "plain") {
    var name = nameF.value;
    if (name.indexOf(":") >= 0) add("bad", "name-colon", "The name contains a colon. Colons are reserved for plugin agents, and Claude Code skips the file.", nameF.line);
    if (name.charAt(0) === "-") add("bad", "name-dash", "The name starts with a hyphen. Claude Code skips the file.", nameF.line);
    if (name.length > 256) add("bad", "name-long", "The name is " + name.length + " characters. The limit is 256, and Claude Code skips the file.", nameF.line);
  }
  if (!descF || ((descF.kind === "plain" || descF.kind === "block") && !descF.value)) add("bad", "desc-empty", "A description is required. Claude reads it to decide when to hand work to this subagent.", descF ? descF.line : 1);
  var tools = listOf(F.tools), dis = listOf(F.disallowedTools);
  var removed = tools.filter(function (t) { return REMOVED.indexOf(t) >= 0; });
  if (removed.length) add("warn", "tools-removed", removed.join(", ") + ": removed from every subagent even when listed.", F.tools.line);
  var both = tools.filter(function (t) { return dis.indexOf(t) >= 0; });
  if (both.length) add("warn", "tools-both", both.join(", ") + ": listed under tools and under disallowedTools. The tool is removed.", F.tools.line);
  if (plugin) {
    var ign = PLUGIN_IGNORED.filter(function (k) { return F[k]; });
    if (ign.length) add("warn", "plugin-ignored", ign.join(", ") + ": ignored when a subagent is loaded from a plugin. To use it, copy the file into .claude/agents/ or ~/.claude/agents/.", F[ign[0]].line);
  }
  if (F.permissionMode && F.permissionMode.value === "bypassPermissions") add("warn", "bypass", "bypassPermissions lets this subagent act without asking. Use it only where that is safe, and give it a short tools list.", F.permissionMode.line);
  if (!fm.body.trim()) add("warn", "body-empty", "There is no system prompt after the frontmatter. The body is all the subagent knows about its job.", fm.bodyLine);
  if (fm.unread.length) add("ok", "not-read", "Not read by this tool (left unchecked): " + fm.unread.join(", ") + ".");
  if (!n.some(function (x) { return x.level !== "ok"; })) add("ok", "clean", "No problems found by these checks.");
  return n;
}

module.exports = { check: check, frontmatter: frontmatter };
