"use strict";
// Checks for CLAUDE.md, CLAUDE.local.md and AGENTS.md, from code.claude.com/docs/en/memory (read 19 Dec 2026):
// - "@path/to/import" imports; relative paths resolve from the file that holds the import, not the working directory.
// - On Windows, import paths need forward slashes: "If you separate folders with backslashes, the file isn't loaded."
// - "A path wrapped in quotes isn't imported at all."
// - Import parsing skips Markdown code spans and fenced code blocks.
// - "target under 200 lines per CLAUDE.md file. Longer files consume more context and reduce adherence."
var path = require("path");
var os = require("os");

// Only tokens that clearly name a file are checked, so "@tanstack/react-query" or "@team" are left alone.
function looksLikeFile(t) {
  if (/^(\.{1,2}\/|~\/|\/|[A-Za-z]:[\\/])/.test(t)) return true;
  return /\.[A-Za-z0-9]{1,8}$/.test(t) && !/^https?:/i.test(t);
}

function resolveImport(t, fsPath) {
  var p = t.replace(/\\ /g, " ");
  if (p.indexOf("~/") === 0) return path.join(os.homedir(), p.slice(2));
  if (/^([A-Za-z]:\/|\/)/.test(p)) return path.resolve(p);
  return path.resolve(path.dirname(fsPath), p);
}

// text: file content; fsPath: where the file is; exists(p): true when a file exists at p.
function check(text, fsPath, exists) {
  var out = [];
  var lines = String(text).split(/\r?\n/);
  var base = path.basename(fsPath || "");
  var fence = null;
  lines.forEach(function (raw, i) {
    var f = /^\s{0,3}(`{3,}|~{3,})/.exec(raw);
    if (f) {
      if (!fence) fence = f[1].charAt(0);
      else if (f[1].charAt(0) === fence) fence = null;
      return;
    }
    if (fence) return;
    var line = raw.replace(/(`+)[^`]*?\1/g, function (m) { return new Array(m.length + 1).join(" "); });
    var re = /(^|\s)@((?:\\ |[^\s])+)/g, m;
    while ((m = re.exec(line)) !== null) {
      var tok = m[2];
      if (/^["']/.test(tok)) {
        out.push({level: "warn", code: "import-quoted", line: i + 1,
          text: "@" + tok + ": a path wrapped in quotes is not imported at all. Remove the quotes (escape spaces with a backslash: Design\\ Docs/file.md)."});
        continue;
      }
      var bare = tok.replace(/[.,;:!?)\]]+$/, "");
      if (!looksLikeFile(bare)) continue;
      if (/\\(?! )/.test(bare)) {
        out.push({level: "warn", code: "import-backslash", line: i + 1,
          text: "@" + bare + ": on Windows, import paths need forward slashes. With backslashes between folders the file is not loaded."});
        continue;
      }
      if (fsPath && exists && !exists(resolveImport(tok, fsPath)) && !exists(resolveImport(bare, fsPath))) {
        out.push({level: "warn", code: "import-missing", line: i + 1,
          text: "@" + bare + ": no such file, so nothing is imported. Relative import paths start from the folder of this file, not from the working directory."});
      }
    }
  });
  if (/^CLAUDE(\.local)?\.md$/.test(base) && lines.length > 200) {
    out.push({level: "info", code: "claudemd-size", line: 201,
      text: lines.length + " lines. The Claude Code docs advise under 200 lines per CLAUDE.md: longer files use more context and are followed less reliably. Move parts into .claude/rules/ files."});
  }
  return out;
}

module.exports = {check: check, looksLikeFile: looksLikeFile};
