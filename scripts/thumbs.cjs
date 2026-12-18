#!/usr/bin/env node
/*
 * Makes a 16:10 thumbnail for every build by running a local copy of it and
 * taking a screenshot. It never visits the live sites.
 *
 *   npm run thumbs                 every build
 *   npm run thumbs -- water-journey  one build (by slug)
 *
 * Repos are cloned read-only into .cache/repos/ (git ignored) at the commit
 * named in builds.json, served from a local server at /<repo-name>/ (the same
 * path GitHub Pages uses), and driven with Playwright + Chromium using the
 * "shot" recipe in each builds.json entry:
 *
 *   "shot": { "frames": [ { "viewport": "desktop" | "phone",
 *                           "path": "index.html",
 *                           "steps": [ { "scroll": "#sel", "at": 0.4 }, { "click": "#sel" },
 *                                      { "clickIf": "#sel" }, { "wait": 1500 }, { "eval": "js" },
 *                                      { "waitFor": "#sel" }, { "press": "PageUp" } ],
 *                           "init": "js run before the page loads (e.g. seed localStorage)" } ] }
 *
 * One desktop frame is used as is. Phone frames are set side by side on a
 * sand background. Output: assets/thumbs/<slug>-{640,960,1280}.webp
 * Needs: Playwright + Chromium, git, python3 with Pillow (for WebP).
 */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { serve } = require("./serve.cjs");

const ROOT = path.resolve(__dirname, "..");
const CACHE = path.join(ROOT, ".cache", "repos");
const OUT = path.join(ROOT, "assets", "thumbs");
const TMP = path.join(ROOT, ".cache", "shots");
const { builds } = JSON.parse(fs.readFileSync(path.join(ROOT, "builds.json"), "utf8"));
const only = process.argv.slice(2);

const VIEWPORTS = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } };

function repoName(b) { return b.repo.replace(/\/$/, "").split("/").pop(); }

function ensureRepo(b) {
  const dir = path.join(CACHE, repoName(b));
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(CACHE, { recursive: true });
    execFileSync("git", ["clone", "--quiet", b.repo + ".git", dir], { stdio: "inherit" });
  }
  execFileSync("git", ["-C", dir, "fetch", "--quiet", "origin"], { stdio: "inherit" });
  execFileSync("git", ["-C", dir, "checkout", "--quiet", "--detach", b.commit], { stdio: "inherit" });
  return dir;
}

async function runSteps(page, steps = []) {
  for (const s of steps) {
    if (s.wait) await page.waitForTimeout(s.wait);
    if (s.waitFor) await page.waitForSelector(s.waitFor, { state: "visible", timeout: 15000 });
    if (s.click) await page.click(s.click);
    if (s.clickIf) { const el = await page.$(s.clickIf); if (el && await el.isVisible()) await el.click(); }
    if (s.fill) await page.fill(s.fill[0], s.fill[1]);
    if (s.press) await page.keyboard.press(s.press);
    if (s.scroll) {
      await page.evaluate(([sel, at]) => {
        const el = document.querySelector(sel);
        if (!el) throw new Error("scroll target not found: " + sel);
        window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - window.innerHeight * at);
      }, [s.scroll, s.at ?? 0]);
    }
    if (s.eval) await page.evaluate(s.eval);
  }
}

async function capture(browser, url, frame) {
  const vp = VIEWPORTS[frame.viewport || "desktop"];
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, reducedMotion: frame.reducedMotion ? "reduce" : "no-preference", isMobile: frame.viewport === "phone", hasTouch: frame.viewport === "phone", serviceWorkers: "block" });
  const page = await ctx.newPage();
  if (frame.init) await page.addInitScript(frame.init);
  // Never let a screenshot reach a live AI Worker: it would spend the build's
  // real budget. Builds with a Worker are shot in their Demo mode instead.
  const workerCalls = [];
  await page.route(/^https?:\/\/[^/]*\.workers\.dev\//, (r) => { workerCalls.push(r.request().url()); return r.abort(); });
  const outside = new Set();
  page.on("request", (r) => { const u = new URL(r.url()); if (!["127.0.0.1", "localhost"].includes(u.hostname) && !u.protocol.startsWith("data")) outside.add(u.hostname); });
  await page.goto(url + (frame.path || ""), { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await runSteps(page, frame.steps);
  await page.waitForTimeout(frame.settle ?? 800);
  const buf = await page.screenshot({ type: "png" });
  await ctx.close();
  if (workerCalls.length) throw new Error(`the shot tried to call a live Worker (${workerCalls[0]}); use the build's Demo mode in the shot path`);
  if (outside.size) console.log(`    note: the build itself requested ${[...outside].join(", ")}`);
  return buf;
}

async function composePhones(browser, pngs, bg) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const tokens = fs.readFileSync(path.join(ROOT, "tokens.css"), "utf8").replace(/@import[^;]+;/, "");
  const imgs = pngs.map((b) => `<img src="data:image/png;base64,${b.toString("base64")}" alt="">`).join("");
  await page.setContent(`<!doctype html><style>${tokens}
    html,body{margin:0;height:100%}
    body{background:var(${bg || "--tl-sand"});display:flex;align-items:center;justify-content:center;gap:var(--space-12);overflow:hidden}
    img{height:calc(100% - var(--space-20));width:auto;border-radius:var(--space-6);border:var(--space-2) solid var(--tl-ink);background:var(--tl-ink)}
  </style>${imgs}`);
  await page.waitForTimeout(200);
  const buf = await page.screenshot({ type: "png" });
  await ctx.close();
  return buf;
}

function toWebp(png, slug) {
  fs.mkdirSync(TMP, { recursive: true });
  const src = path.join(TMP, `${slug}.png`);
  fs.writeFileSync(src, png);
  execFileSync("python3", ["-I", "-c", `
import sys
from PIL import Image
src, out, slug = sys.argv[1], sys.argv[2], sys.argv[3]
im = Image.open(src).convert("RGB")
for w in (640, 960, 1280):
    h = round(w * 10 / 16)
    im.resize((w, h), Image.LANCZOS).save(f"{out}/{slug}-{w}.webp", "WEBP", quality=80, method=6)
`, src, OUT, slug], { stdio: "inherit" });
}

(async () => {
  const { chromium } = require("playwright");
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  let failed = 0;
  for (const b of builds) {
    if (only.length && !only.includes(b.slug)) continue;
    if (!b.shot) { console.log(`skip  ${b.slug}: no "shot" recipe`); continue; }
    const name = repoName(b);
    console.log(`shoot ${b.slug} (${name} @ ${b.commit})`);
    try {
      const dir = ensureRepo(b);
      const srv = await serve(path.join(dir, b.shot.root || "."), { base: `/${name}/` });
      try {
        const pngs = [];
        for (const f of b.shot.frames) pngs.push(await capture(browser, srv.url, f));
        const final = b.shot.frames.length === 1 && (b.shot.frames[0].viewport || "desktop") === "desktop"
          ? pngs[0] : await composePhones(browser, pngs, b.shot.background);
        toWebp(final, b.slug);
        const kb = fs.statSync(path.join(OUT, `${b.slug}-640.webp`)).size / 1024;
        console.log(`  ok  assets/thumbs/${b.slug}-{640,960,1280}.webp (640: ${kb.toFixed(0)} KB)`);
      } finally { await srv.close(); }
    } catch (e) { failed++; console.log(`  FAIL ${b.slug}: ${e.message.split("\n")[0]}`); }
  }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
