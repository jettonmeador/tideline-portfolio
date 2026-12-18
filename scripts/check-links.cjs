#!/usr/bin/env node
/*
 * Link checker for the generated site.
 *
 *   npm run links            internal links + outside links (not github.io)
 *   npm run links -- --live  also fetch the live github.io builds and this site
 *
 * Internal: every href, src and srcset on every page, every #fragment, every
 * Open Graph image and every sitemap URL must point at a real file (and id).
 * Outside: each unique URL is fetched with curl (which uses the environment's
 * proxy). A URL this environment's network refuses is listed as "not
 * reachable from here" and does not fail the check; a real 4xx/5xx does.
 * Live builds (*.github.io) are not fetched by default. Instead their address
 * must match the one in builds.json and the repo name, so a typo fails.
 * Exit code 1 on any failure.
 */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const LIVE = process.argv.includes("--live");
const site = JSON.parse(fs.readFileSync(path.join(ROOT, "site.config.json"), "utf8"));
const { builds } = JSON.parse(fs.readFileSync(path.join(ROOT, "builds.json"), "utf8"));
const PAGES = ["index.html", ...builds.map((b) => `work/${b.slug}/index.html`), "credits/index.html", "404.html"];

let failures = 0;
const fail = (msg) => { failures++; console.log("  FAIL  " + msg); };
const decode = (s) => s.replace(/&amp;/g, "&");

// ---- helpers ---------------------------------------------------------------
const idsCache = {};
function idsOf(file) {
  if (!idsCache[file]) idsCache[file] = new Set([...fs.readFileSync(file, "utf8").matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  return idsCache[file];
}
/* Map a URL on this site to a file on disk, or null if it is outside the site. */
function toFile(url) {
  if (!url.startsWith(site.siteUrl)) return null;
  let rel = decodeURIComponent(url.slice(site.siteUrl.length).split(/[?#]/)[0]);
  let f = path.join(ROOT, rel);
  if (rel === "" || rel.endsWith("/")) f = path.join(f, "index.html");
  return f;
}

// ---- 1. internal links ------------------------------------------------------
console.log("Internal links, images and fragments");
const outside = new Map(); // url -> pages
for (const page of PAGES) {
  const html = fs.readFileSync(path.join(ROOT, page), "utf8");
  const pageUrl = site.siteUrl + page.replace(/index\.html$/, "");
  const refs = [];
  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) refs.push(decode(m[1]));
  for (const m of html.matchAll(/\ssrcset="([^"]+)"/g)) for (const part of m[1].split(",")) refs.push(decode(part.trim().split(/\s+/)[0]));
  for (const m of html.matchAll(/<meta property="og:image" content="([^"]+)"/g)) refs.push(decode(m[1]));
  let bad = 0;
  for (const ref of refs) {
    if (/^(mailto|tel|data):/.test(ref)) continue;
    // 404.html is served at any address; its links are absolute paths, so they resolve the same from here
    const abs = new URL(ref, page === "404.html" ? site.siteUrl + "404.html" : pageUrl).href;
    const file = toFile(abs);
    if (!file) { const key = abs.split("#")[0]; if (!outside.has(key)) outside.set(key, new Set()); outside.get(key).add(page); continue; }
    if (!fs.existsSync(file)) { bad++; fail(`${page}: ${ref} -> missing ${path.relative(ROOT, file)}`); continue; }
    const frag = abs.split("#")[1];
    if (frag && file.endsWith(".html") && !idsOf(file).has(decodeURIComponent(frag))) { bad++; fail(`${page}: ${ref} -> no id "${frag}"`); }
  }
  if (!bad) console.log(`  pass  ${page} (${refs.length} links and images)`);
}

console.log("\nSitemap");
const sitemap = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const missing = locs.filter((u) => !fs.existsSync(toFile(u) || ""));
missing.forEach((u) => fail(`sitemap: ${u} has no page`));
if (!missing.length) console.log(`  pass  ${locs.length} URLs, every one a real page`);

// ---- 2. live build addresses (not fetched) ----------------------------------
console.log("\nLive build addresses" + (LIVE ? " (fetched, --live)" : " (not fetched: checked against the repo name)"));
for (const b of builds) {
  const repoName = b.repo.replace(/\/$/, "").split("/").pop();
  const owner = b.repo.split("/")[3];
  const expect = `https://${owner}.github.io/${repoName}/`;
  if (b.live !== expect) fail(`${b.slug}: live address ${b.live} does not match ${expect}`);
  else console.log(`  pass  ${b.slug}: ${b.live}`);
}

// ---- 3. outside links ---------------------------------------------------------
console.log("\nOutside links");
function fetchStatus(url) {
  try {
    const out = execFileSync("curl", ["-s", "-o", "/dev/null", "-L", "--max-time", "25", "-A", "tideline-portfolio-link-check",
      "-w", "%{http_code} %{http_connect}", url], { encoding: "utf8" });
    const [code, connect] = out.trim().split(" ");
    return { code: Number(code), connect: Number(connect) };
  } catch (e) {
    const out = (e.stdout || "").trim().split(" ");
    return { code: Number(out[0]) || 0, connect: Number(out[1]) || 0, err: e.status };
  }
}
/* GitHub and npm refuse scripted page requests (HTTP 403), so check what
   those links point at through their official machine routes instead:
   git for repositories and files at a commit, the registry for packages. */
const gitOk = new Map();
function lsRemote(repoUrl) {
  if (!gitOk.has(repoUrl)) {
    try { execFileSync("git", ["ls-remote", "--quiet", repoUrl + ".git", "HEAD"], { stdio: "ignore", timeout: 30000 }); gitOk.set(repoUrl, true); }
    catch { gitOk.set(repoUrl, false); }
  }
  return gitOk.get(repoUrl);
}
function special(url) {
  let m = url.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([0-9a-f]+)\/(.+)$/);
  if (m) {
    const dir = path.join(ROOT, ".cache", "repos", m[2]);
    if (!fs.existsSync(dir)) return null;
    try { execFileSync("git", ["-C", dir, "cat-file", "-e", `${m[3]}:${decodeURIComponent(m[4])}`], { stdio: "ignore" }); return { ok: true, how: "file exists at that commit" }; }
    catch { return { ok: false, how: "file not in the repo at that commit" }; }
  }
  m = url.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+?)\/?$/);
  if (m) return lsRemote(`https://github.com/${m[1]}/${m[2]}`) ? { ok: true, how: "git ls-remote" } : { ok: false, how: "git ls-remote failed" };
  m = url.match(/^https:\/\/github\.com\/([^/]+)\/?$/);
  if (m) {
    const repo = builds.map((b) => b.repo).find((r) => r.split("/")[3] === m[1]);
    return repo && lsRemote(repo) ? { ok: true, how: "owner has a reachable repo" } : { ok: false, how: "no reachable repo for this owner" };
  }
  m = url.match(/^https:\/\/www\.npmjs\.com\/package\/(.+?)\/?$/);
  if (m) { const r = fetchStatus("https://registry.npmjs.org/" + m[1]); return { ok: r.code === 200, how: "npm registry" }; }
  return null;
}
const unreachable = [];
let checked = 0, skipped = 0;
for (const [url, pages] of outside) {
  if (/\.github\.io\//.test(url) && !LIVE) { skipped++; continue; }
  const sp = special(url);
  if (sp) { if (sp.ok) checked++; else fail(`${url} -> ${sp.how} (on ${[...pages].join(", ")})`); continue; }
  const r = fetchStatus(url);
  if (r.code >= 200 && r.code < 400) { checked++; continue; }
  if (r.code === 0 || (r.connect && r.connect !== 200)) { unreachable.push(url); continue; }
  fail(`${url} -> HTTP ${r.code} (on ${[...pages].join(", ")})`);
}
console.log(`  pass  ${checked} outside URLs checked: pages that answered, repos by git, files at their commit, packages by registry`);
if (skipped) console.log(`  skip  ${skipped} github.io URLs (live builds and this site). Run with --live to fetch them.`);
if (unreachable.length) {
  console.log(`  note  ${unreachable.length} URLs are not reachable from this environment's network, so they were not checked:`);
  unreachable.forEach((u) => console.log("          " + u));
}

console.log(failures ? `\n${failures} link problem(s).` : "\nAll links check out.");
process.exit(failures ? 1 : 0);
