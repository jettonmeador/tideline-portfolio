#!/usr/bin/env node
/*
 * Makes the 1200x630 Open Graph share image for every page:
 *   assets/share/home.jpg          home, credits and 404
 *   assets/share/<slug>.jpg        each case study (uses its thumbnail)
 * Drawn from the site's own tokens and fonts with Playwright. Run after
 * npm run thumbs and before npm run build. Run: npm run share
 */
const fs = require("fs");
const path = require("path");
const { serve } = require("./serve.cjs");

const ROOT = path.resolve(__dirname, "..");
const site = JSON.parse(fs.readFileSync(path.join(ROOT, "site.config.json"), "utf8"));
const { builds } = JSON.parse(fs.readFileSync(path.join(ROOT, "builds.json"), "utf8"));
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

const CSS = `
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  .card { box-sizing: border-box; width: 1200px; height: 630px; display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-12);
          align-items: center; padding: var(--space-16); background: var(--color-bg); border-bottom: var(--space-3) solid var(--color-accent); }
  .text { display: flex; flex-direction: column; height: 100%; justify-content: space-between; }
  .logo { height: var(--space-10); width: auto; align-self: flex-start; }
  .title { font: var(--weight-medium) var(--text-5xl)/var(--leading-tight) var(--font-heading); letter-spacing: var(--tracking-tight); margin: 0 0 var(--space-5); color: var(--color-heading); }
  .title.long { font-size: var(--text-4xl); }
  .title em { color: var(--color-accent); }
  .pitch { font-size: var(--text-lg); line-height: var(--leading-normal); color: var(--color-text-muted); margin: 0; }
  .shot { width: 100%; aspect-ratio: var(--thumb-ratio); object-fit: cover; object-position: top center; border: var(--border-hairline); border-radius: var(--radius-lg); display: block; }
  .art .hero-art { width: 100%; height: auto; display: block; }
`;

function page(inner, root) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<link rel="stylesheet" href="${root}tokens.css"><link rel="stylesheet" href="${root}components.css"><link rel="stylesheet" href="${root}site.css">
<style>${CSS}</style></head><body class="tl-base">${inner}</body></html>`;
}

(async () => {
  const { chromium } = require("playwright");
  const srv = await serve(ROOT, { base: site.basePath });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  fs.mkdirSync(path.join(ROOT, "assets/share"), { recursive: true });

  async function shoot(html, out) {
    fs.writeFileSync(path.join(ROOT, ".cache/share.html"), html);
    await p.goto(srv.url + ".cache/share.html", { waitUntil: "networkidle" });
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(ROOT, out), type: "jpeg", quality: 85 });
    console.log(`  wrote ${out} (${(fs.statSync(path.join(ROOT, out)).size / 1024).toFixed(0)} KB)`);
  }
  fs.mkdirSync(path.join(ROOT, ".cache"), { recursive: true });

  // Home: the hero drawing comes from the built index.html, so build first.
  const index = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const art = (index.match(/<svg class="hero-art"[\s\S]*?<\/svg>/) || [""])[0];
  await shoot(page(`<div class="card"><div class="text"><img class="logo" src="../assets/logo/tideline-wordmark.svg" alt="">
    <div><p class="tl-overline">Selected work · Nine builds</p><h1 class="title">Learning tools, built to be <em>used</em></h1></div>
    <p class="pitch">Case studies from Tideline Learning Studio</p></div><div class="art">${art}</div></div>`, "../"), "assets/share/home.jpg");

  for (const b of builds) {
    const thumb = `../assets/thumbs/${b.slug}-960.webp`;
    await shoot(page(`<div class="card"><div class="text"><img class="logo" src="../assets/logo/tideline-wordmark.svg" alt="">
      <div><p class="tl-overline">Case study${b.status === "in-progress" ? " · In progress" : ""}</p><h1 class="title${b.name.length > 24 ? " long" : ""}">${esc(b.name)}</h1></div>
      <p class="pitch">${esc(b.pitch)}</p></div><img class="shot" src="${thumb}" alt=""></div>`, "../"), `assets/share/${b.slug}.jpg`);
  }
  await browser.close();
  await srv.close();
})();
