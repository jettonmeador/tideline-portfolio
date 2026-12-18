#!/usr/bin/env node
/*
 * Reads each build's repository at the commit named in builds.json and
 * records its CREDITS.md (if any) and every license file, for the Credits
 * page. Uses the read-only clones in .cache/repos (made by npm run thumbs,
 * or cloned here). Writes credits.found.json. Run: npm run credits
 *
 * A CREDITS.md is read as a Markdown list: each "- **What**: detail" or
 * "- What: detail" line becomes one credit. Hand-written notes for repos
 * without one live in credits.json.
 */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const CACHE = path.join(ROOT, ".cache", "repos");
const { builds } = JSON.parse(fs.readFileSync(path.join(ROOT, "builds.json"), "utf8"));
const git = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8" });

const out = {};
for (const b of builds) {
  const name = b.repo.replace(/\/$/, "").split("/").pop();
  const dir = path.join(CACHE, name);
  if (!fs.existsSync(dir)) execFileSync("git", ["clone", "--quiet", b.repo + ".git", dir], { stdio: "inherit" });
  git(dir, "fetch", "--quiet", "origin");
  const files = git(dir, "ls-tree", "-r", "--name-only", b.commit).split("\n").filter(Boolean);
  const licenseFiles = files.filter((f) => /(^|\/)(LICEN[CS]E|COPYING|OFL)[^/]*$/i.test(f) && !f.startsWith("node_modules/"));
  const creditsPath = files.find((f) => /^CREDITS\.md$/i.test(f));
  let credits = null;
  if (creditsPath) {
    credits = git(dir, "show", `${b.commit}:${creditsPath}`).split("\n")
      .map((l) => l.match(/^\s*[-*]\s+(?:\*\*)?([^:*]+?)(?:\*\*)?\s*:\s*(.+)$/))
      .filter(Boolean).map((m) => ({ what: m[1].trim(), detail: m[2].trim() }));
  }
  out[b.slug] = {
    commit: b.commit,
    creditsFile: creditsPath ? `${b.repo}/blob/${b.commit}/${creditsPath}` : null,
    credits,
    licenseFiles: licenseFiles.map((f) => ({ path: f, url: `${b.repo}/blob/${b.commit}/${f}` })),
  };
  console.log(`  ${b.slug}: ${creditsPath ? "CREDITS.md" : "no CREDITS.md"}, ${licenseFiles.length} license file(s)${licenseFiles.length ? ": " + licenseFiles.join(", ") : ""}`);
}
fs.writeFileSync(path.join(ROOT, "credits.found.json"), JSON.stringify(out, null, 2) + "\n");
console.log("Wrote credits.found.json");
