#!/usr/bin/env node
/*
 * Brand rule check for this project's own styles (not the copied kit files):
 * no raw hex colors, no px values, no shadows other than the shadow tokens,
 * no gradients, no font families that are not tokens. Values come from
 * tokens.css. Adapted from tideline-plant-cell-3d/scripts/check-tokens.cjs.
 */
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const FILES = ["site.css", "scripts/share.cjs", "scripts/thumbs.cjs"];
const RULES = [
  [/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![\w-])/g, "raw hex color"],
  [/\b\d+(\.\d+)?px\b/g, "px value (use a token)"],
  [/box-shadow:(?!\s*var\(--shadow)/g, "shadow that is not a shadow token"],
  [/gradient\(/g, "gradient"],
  [/font-family:(?!\s*var\()/g, "font family that is not a token"],
];
let bad = 0;
console.log("Brand token rules (project files)");
for (const f of FILES) {
  let src = fs.readFileSync(path.join(ROOT, f), "utf8");
  // In scripts, only the CSS inside template strings is styling: check lines that look like CSS.
  const lines = src.split("\n");
  let fileBad = 0;
  lines.forEach((line, i) => {
    if (f.endsWith(".cjs") && !/[{;]\s*[a-z-]+\s*:/.test(line) && !/^\s*[a-z-]+\s*:[^:]/.test(line)) return;
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    if (/@media/.test(line)) return; // CSS variables cannot be used in media queries (components.css does the same)
    for (const [re, what] of RULES) for (const m of line.matchAll(re)) {
      if (f.endsWith(".cjs") && what.startsWith("px") && /width: 1200px|height: 630px/.test(line)) continue; // share image canvas size
      fileBad++; console.log(`  FAIL  ${f}:${i + 1}  ${what}: ${m[0]}`);
    }
  });
  if (!fileBad) console.log(`  pass  ${f}`);
  bad += fileBad;
}
if (bad) { console.log(`\n${bad} brand rule problem(s).`); process.exit(1); }
console.log("");
