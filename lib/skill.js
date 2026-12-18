"use strict";
// Checks a Claude Code skill file (.claude/skills/<name>/SKILL.md). No dependencies.
// Same rules as the SKILL.md generator at https://machinebout.github.io/skill-md-generator/
var agent = require("./agent.js");

var CAP = 1536, MAXLINES = 500;
var FIELDS = ["name", "description", "when_to_use", "argument-hint", "arguments", "disable-model-invocation",
  "user-invocable", "allowed-tools", "disallowed-tools", "model", "effort", "context", "agent", "paths", "shell",
  "license", "compatibility", "metadata"];

function norm(k) { return k.toLowerCase().replace(/[_-]/g, ""); }
function oneLine(s) { return String(s || "").replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim(); }
function hidden(c) { return c < 32 || (c >= 127 && c <= 160) || (c >= 8203 && c <= 8207) || (c >= 8234 && c <= 8238) || (c >= 8288 && c <= 8297) || c === 65279 || (c >= 57344 && c <= 63743); }
function any(s, f) { for (var i = 0; i < s.length; i++) { if (f(s.charCodeAt(i))) return true; } return false; }
function text(f) { return f && (f.kind === "plain" || f.kind === "block") ? f.value : ""; }
function readable(f) { return !f || f.kind === "plain" || f.kind === "block"; }

function check(src) {
  var n = [];
  function add(level, code, t, line) { n.push({level: level, code: code, text: t, line: line || 1}); }
  var fm = agent.frontmatter(src);
  if (fm.error === "unclosed") { add("bad", "frontmatter-unclosed", "The frontmatter block is opened with --- but never closed."); return n; }
  if (fm.error === "none") fm = {fields: {}, order: [], unread: [], bodyLine: 1, body: String(src || "")};
  var F = fm.fields, body = fm.body;
  fm.order.forEach(function (k) {
    if (FIELDS.indexOf(k) >= 0) return;
    var hit = FIELDS.filter(function (x) { return norm(x) === norm(k); })[0];
    if (hit) add("warn", "field-case", "\"" + k + "\" is probably meant to be \"" + hit + "\", the spelling the documentation uses.", F[k].line);
  });
  if (F.name && F.name.kind === "plain" && F.name.value) {
    var raw = F.name.value;
    if (/[<>]/.test(raw)) add("bad", "name-angle", "The name contains < or >. Claude Code refuses such a name: the / menu does not show it and typing it does not start the skill.", F.name.line);
    if (any(raw, hidden)) add("bad", "name-hidden", "The name contains a hidden or special character (control character, no-break space, zero-width or direction mark). Claude Code refuses such a name.", F.name.line);
    if (raw !== raw.trim() || / {2,}/.test(raw)) add("bad", "name-spaces", "The name starts or ends with a space, or has two spaces in a row. Claude Code refuses such a name.", F.name.line);
  }
  var d = oneLine(text(F.description)), w = oneLine(text(F.when_to_use)), total = d.length + w.length;
  if (!d && readable(F.description)) add("warn", "desc-empty", "No description. Claude Code will use the first non-empty line of the instructions instead, and Claude decides from the description when to use the skill.", F.description ? F.description.line : 1);
  if (total > CAP) add("warn", "desc-long", "Description plus when_to_use are " + total + " characters. Together they are cut off at " + CAP + " characters in the skill listing, so the end will be missing.", F.description ? F.description.line : 1);
  if (/[<>]/.test(d + w)) add("warn", "desc-angle", "The description contains < or >. In the skill listing they show as &lt; and &gt;.", F.description ? F.description.line : 1);
  if (text(F["disable-model-invocation"]) === "true" && w) add("warn", "when-unused", "when_to_use has no effect here: with disable-model-invocation the description is not loaded into Claude's context.", F.when_to_use.line);
  if (text(F.agent) && text(F.context) !== "fork") add("warn", "agent-nofork", "An agent is set but the skill does not run in a fork. The agent field only applies with context: fork.", F.agent.line);
  var A = F.arguments, named = [];
  if (A && A.kind === "list") named = A.items;
  else if (A && A.kind === "plain") named = A.value.split(/[\s,]+/).filter(function (x) { return x; });
  named.forEach(function (a) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(a)) add("warn", "arg-name", "Named argument \"" + a + "\" should be one plain word (letters, numbers, underscore) so that $" + a.replace(/[^A-Za-z0-9_]/g, "") + " can be found in the text.", A.line);
    else if (body.indexOf("$" + a) < 0) add("warn", "arg-unused", "Named argument \"" + a + "\" is declared but $" + a + " does not appear in the instructions.", A.line);
  });
  var usesArgs = /\$ARGUMENTS|\$\d/.test(body) || named.some(function (a) { return body.indexOf("$" + a) >= 0; });
  if (text(F["argument-hint"]) && !usesArgs) add("warn", "hint-unused", "There is an argument hint but no $ARGUMENTS, $0 or $name in the instructions. Claude Code will add the arguments at the end as \"ARGUMENTS: <value>\"; place them where you want them instead.", F["argument-hint"].line);
  if (/(^|[^\\$\w])\$\d+[.,]\d/.test(body)) add("warn", "dollar", "A dollar amount such as $5.00 is read as argument number 5. Write \\$5.00 for a real dollar sign.", fm.bodyLine);
  if (/\S!`[^`\n]+`/.test(body)) add("warn", "bang-inline", "A !`command` follows another character directly. The inline form only runs when the ! is at the start of a line or right after a space.", fm.bodyLine);
  if (/(^|\s)!`[^`\n]+`/.test(body) || /^```!/m.test(body)) add("ok", "bang-info", "This skill runs shell commands before Claude sees it. If one of them fails, the whole skill call stops.");
  var count = String(src || "").replace(/\r?\n$/, "").split(/\r?\n/).length;
  if (count > MAXLINES) add("warn", "too-long", "The file is " + count + " lines. Keep SKILL.md under " + MAXLINES + " lines and move reference material into separate files in the same folder.");
  if (!body.trim()) add("warn", "body-empty", "There are no instructions yet. The frontmatter alone tells Claude when to use the skill, not what to do.", fm.bodyLine);
  if (fm.unread.length) add("ok", "not-read", "Not read by this tool (left unchecked): " + fm.unread.join(", ") + ".");
  if (!n.some(function (x) { return x.level !== "ok"; })) add("ok", "clean", "No problems found by these checks.");
  return n;
}

module.exports = { check: check };
