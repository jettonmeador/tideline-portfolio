#!/usr/bin/env node
/*
 * Builds every page of the portfolio from two files:
 *   builds.json       one entry per build (adding build 11 = adding one entry)
 *   site.config.json  site name, address and the search-indexing switch
 *
 * Writes: index.html, work/<slug>/index.html, credits/index.html, 404.html,
 *         sitemap.xml, robots.txt
 * No dependencies. Run: npm run build
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const site = read("site.config.json");
const { builds } = read("builds.json");
const credits = fs.existsSync(path.join(ROOT, "credits.json")) ? read("credits.json") : null;
const found = fs.existsSync(path.join(ROOT, "credits.found.json")) ? read("credits.found.json") : {};

const INDEXING = site.allowSearchIndexing === true;
const abs = (p = "") => site.siteUrl + p.replace(/^\//, "");

// ---------- helpers --------------------------------------------------------
const esc = (s = "") =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* Tiny inline markdown: `code`, **strong**, *em*, [text](url). Text is escaped first. */
function md(s) {
  let h = esc(s);
  h = h.replace(/`([^`]+)`/g, "<code>$1</code>");
  h = h.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  h = h.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  h = h.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a href="${u.replace(/&amp;/g, "&amp;")}">${t}</a>`);
  return h;
}

/* A block is a paragraph string, or { list: [...] } for a bulleted list. */
function blocks(arr = []) {
  return arr
    .map((b) =>
      typeof b === "string"
        ? `<p class="tl-body">${md(b)}</p>`
        : b.list
        ? `<ul class="prose-list">${b.list.map((li) => `<li>${md(li)}</li>`).join("")}</ul>`
        : ""
    )
    .join("\n");
}

const fmtDate = (iso) => {
  const d = new Date(iso + "T12:00:00Z");
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
};

const ICON = {
  arrow: `<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h10M9 4l4 4-4 4"/></svg>`,
  back: `<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13 8H3M7 4L3 8l4 4"/></svg>`,
  external: `<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h4v4M13 3L7 9M11 9.5V13H3V5h3.5"/></svg>`,
  code: `<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5"/></svg>`,
  info: `<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="10" cy="10" r="8"/><path d="M10 9v5M10 6.2v.1"/></svg>`,
};

// ---------- hero illustration ---------------------------------------------
/* A tideline on a beach, drawn as calm layered lines. Colors come from CSS
   classes (site.css) so the drawing uses brand tokens. Decorative. */
/* Smooth curve through points (Catmull-Rom turned into cubic Beziers). */
function smooth(pts) {
  const f = (n) => Math.round(n * 10) / 10;
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}
/* One shoreline shape that every line echoes: a long gentle swell with a
   softer ripple on top. k scales how much of the shape a line carries, so
   lines far out to sea are nearly flat and lines near the shore curve most. */
const W = 720, H = 400;
function shore(y0, k, shift = 0) {
  const pts = [];
  for (let x = -40; x <= W + 40; x += 40) {
    const t = (x + shift) / W;
    pts.push([x, y0 + k * (22 * Math.sin(t * Math.PI * 1.6 + 0.6) + 7 * Math.sin(t * Math.PI * 5.2 + 1.3))]);
  }
  return pts;
}
function heroArt() {
  const sea = [[64, 0.1], [92, 0.18], [122, 0.28], [154, 0.4], [188, 0.55]]
    .map(([y, k], i) => `<path class="art-sea" d="${smooth(shore(y, k, i * 18))}"/>`).join("");
  const wash = shore(236, 0.85, 120);
  const tideline = shore(262, 0.95, 140);
  const close = ` L${W + 40} ${H + 10} L-40 ${H + 10} Z`;
  const wet = `<path class="art-wet" d="${smooth(wash)}${close}"/>`;
  const foam = `<path class="art-foam" d="${smooth(wash)}"/>`;
  const dry = `<path class="art-dry" d="${smooth(tideline)}${close}"/>`;
  const tide = `<path class="art-tideline" d="${smooth(tideline)}"/>`;
  const sand = [[300, 0.7], [336, 0.45], [372, 0.25]]
    .map(([y, k], i) => `<path class="art-sand" d="${smooth(shore(y, k, 160 + i * 30))}"/>`).join("");
  const pebbles = [[132, 318], [468, 350], [604, 312], [292, 384], [520, 296]]
    .map(([x, y], i) => `<circle class="art-pebble" cx="${x}" cy="${y}" r="${i % 2 ? 2.5 : 3.5}"/>`).join("");
  return `<svg class="hero-art" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">` +
    `<rect class="art-sky" width="${W}" height="${H}"/>${sea}${wet}${foam}${dry}${tide}${sand}${pebbles}</svg>`;
}

// ---------- page shell -----------------------------------------------------
function head({ title, description, urlPath, image, imageAlt, type = "website", root }) {
  const fullTitle = title ? `${title} · ${site.siteName}` : site.siteName;
  const ogImage = abs(image);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
${INDEXING ? "" : `<!-- Search indexing is off. Turn it on with "allowSearchIndexing": true in site.config.json, then npm run build. -->
<meta name="robots" content="noindex">
`}<link rel="canonical" href="${abs(urlPath)}">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="${esc(site.siteName)}">
<meta property="og:title" content="${esc(title || site.siteName)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${abs(urlPath)}">
<meta property="og:image" content="${ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(imageAlt)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${root}favicon.svg" type="image/svg+xml">
<link rel="icon" href="${root}favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="${root}apple-touch-icon.png">
<link rel="preload" href="${root}fonts/fraunces-roman.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${root}fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${root}tokens.css">
<link rel="stylesheet" href="${root}components.css">
<link rel="stylesheet" href="${root}site.css">
</head>`;
}

function nav(root, current) {
  const items = [
    ["Work", `${root}#work`, "work"],
    ["How I build", `${root}#how`, "how"],
    ["About", `${root}#about`, "about"],
    ["Credits", `${root}credits/`, "credits"],
  ];
  return `<a class="tl-skip" href="#main">Skip to content</a>
<header class="tl-nav">
  <div class="tl-nav__inner">
    <a class="tl-nav__brand" href="${root || "./"}"><img src="${root}assets/logo/tideline-wordmark.svg" alt="Tideline Learning Studio, home" width="260" height="36"></a>
    <nav aria-label="Main">
      <ul class="tl-nav__links">
        ${items.map(([t, h, k]) => `<li><a href="${h}"${k === current ? ' aria-current="page"' : ""}>${t}</a></li>`).join("\n        ")}
      </ul>
    </nav>
  </div>
</header>`;
}

function footer(root) {
  const checked = builds.map((b) => b.lastChecked).sort().pop();
  return `<footer class="site-footer">
  <div class="wrap site-footer__inner">
    <div>
      <img class="site-footer__logo" src="${root}assets/logo/tideline-wordmark-reversed.svg" alt="Tideline Learning Studio" width="231" height="32">
      <p class="site-footer__note">Hand-built HTML, CSS and a little JavaScript. No frameworks, no trackers, no AI on this site.</p>
    </div>
    <nav aria-label="Footer">
      <ul class="site-footer__links">
        <li><a href="${root}#work">Selected work</a></li>
        <li><a href="${root}credits/">Credits and licenses</a></li>
        <li><a href="${site.githubProfile}">Code on GitHub</a></li>
      </ul>
    </nav>
    <p class="site-footer__meta">Every build last checked ${fmtDate(checked)}.</p>
  </div>
</footer>
</body>
</html>
`;
}

// ---------- images ---------------------------------------------------------
const THUMB_W = [640, 960, 1280];
const thumbExists = (slug) => fs.existsSync(path.join(ROOT, `assets/thumbs/${slug}-640.webp`));
function thumb(b, root, { sizes, alt, eager = false, cls = "" }) {
  if (!thumbExists(b.slug)) {
    console.warn(`  warn  no thumbnail yet for ${b.slug} (run npm run thumbs)`);
    return `<div class="thumb-missing ${cls}" role="img" aria-label="${esc(alt || b.name)}"></div>`;
  }
  const srcset = THUMB_W.map((w) => `${root}assets/thumbs/${b.slug}-${w}.webp ${w}w`).join(", ");
  return `<img class="${cls}" src="${root}assets/thumbs/${b.slug}-960.webp" srcset="${srcset}" sizes="${sizes}" width="1280" height="800" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
}

// ---------- home -----------------------------------------------------------
function statusPill(b) {
  return b.status === "in-progress" ? `<span class="status-pill">In progress</span>` : "";
}

function workCard(b, i) {
  return `<li class="work-card">
  <div class="work-card__media">${thumb(b, "", { sizes: "(min-width: 1100px) 330px, (min-width: 700px) 45vw, 92vw", alt: "", eager: i < 2 })}</div>
  <div class="work-card__text">
    <p class="work-card__meta">${esc(b.audienceShort)}${statusPill(b)}</p>
    <h3 class="work-card__title"><a href="work/${b.slug}/">${esc(b.name)}</a></h3>
    <p class="work-card__pitch">${esc(b.pitch)}</p>
    <p class="work-card__cta" aria-hidden="true">Read the case study ${ICON.arrow}</p>
  </div>
</li>`;
}

function home(h) {
  const desc = h.description;
  return `${head({ title: "", description: desc, urlPath: "", image: "assets/share/home.jpg", imageAlt: h.shareAlt, root: "" })}
<body class="tl-base">
${nav("", "")}
<main id="main">
  <section class="hero" aria-labelledby="hero-title">
    <div class="wrap hero__inner">
      <div class="hero__text">
        <p class="tl-overline">${esc(h.overline)}</p>
        <h1 class="tl-display hero__title" id="hero-title">${h.titleHtml}</h1>
        <p class="tl-lede hero__lede">${md(h.lede)}</p>
        <div class="tl-btn-group">
          <a class="tl-btn tl-btn--primary" href="#work">See the work ${ICON.arrow}</a>
          <a class="tl-btn tl-btn--text" href="#how">How I build</a>
        </div>
      </div>
      <div class="hero__art">${heroArt()}</div>
    </div>
  </section>

  <section class="section" id="work" aria-labelledby="work-title">
    <div class="wrap">
      <div class="section__head">
        <h2 class="tl-h2" id="work-title">Selected <em>work</em></h2>
        <p class="tl-lede">${md(h.workIntro)}</p>
      </div>
      <ul class="work-grid" role="list">
${builds.map(workCard).join("\n")}
      </ul>
    </div>
  </section>

  <section class="section section--alt" id="how" aria-labelledby="how-title">
    <div class="wrap">
      <div class="section__head">
        <h2 class="tl-h2" id="how-title">How I <em>build</em></h2>
        <p class="tl-lede">${md(h.howIntro)}</p>
      </div>
      <ol class="principles" role="list">
${h.principles.map((p, i) => `        <li class="principle"><p class="principle__num" aria-hidden="true">${String(i + 1).padStart(2, "0")}</p><h3 class="tl-h5 principle__title">${esc(p.title)}</h3><p class="principle__body">${md(p.body)}</p></li>`).join("\n")}
      </ol>
    </div>
  </section>

  <section class="section" id="about" aria-labelledby="about-title">
    <div class="wrap about">
      <h2 class="tl-h2" id="about-title">About</h2>
      <div>
        ${blocks(h.about)}
        <div class="tl-btn-group">
          <a class="tl-btn tl-btn--secondary" href="${site.githubProfile}">${ICON.code} See all the code on GitHub</a>
        </div>
      </div>
    </div>
  </section>
</main>
${footer("")}`;
}

// ---------- case study -----------------------------------------------------
function caseStudy(b, i) {
  const root = "../../";
  const cs = b.caseStudy;
  const prev = builds[(i - 1 + builds.length) % builds.length];
  const next = builds[(i + 1) % builds.length];
  const parts = [
    ["problem", "The problem"],
    ["decision", "The decision"],
    ["build", "The build"],
    ["result", "The result"],
  ];
  const inProgress = b.status === "in-progress"
    ? `<div class="tl-callout tl-callout--tip cs-status" role="note">${ICON.info}<p class="tl-callout__title">Still being built</p><p class="tl-callout__body">${md(b.statusNote)}</p></div>`
    : "";
  const facts = [
    ["Audience", esc(b.audience)],
    ["Skills", b.skills.map(esc).join(", ")],
    ["Tools", b.tools.map(esc).join(", ")],
    ["Live build", `<a href="${b.live}">${esc(b.live.replace(/^https:\/\//, ""))}</a>`],
    ["Code", `<a href="${b.repo}">${esc(b.repo.replace(/^https:\/\//, ""))}</a>`],
    ["Last checked", `${fmtDate(b.lastChecked)}, against commit <code>${esc(b.commit)}</code> on main`],
  ];
  const stats = cs.stats && cs.stats.length
    ? `<dl class="stats">${cs.stats.map((s) => `<div class="stat"><dt class="stat__label">${md(s.label)}</dt><dd class="stat__value">${esc(s.value)}</dd></div>`).join("")}</dl>`
    : "";
  return `${head({ title: b.name, description: b.pitch, urlPath: `work/${b.slug}/`, image: `assets/share/${b.slug}.jpg`, imageAlt: `${b.name}: ${b.thumbAlt}`, type: "article", root })}
<body class="tl-base">
${nav(root, "work")}
<main id="main">
<article class="cs">
  <header class="wrap cs-head">
    <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="${root}#work">Selected work</a></li><li aria-current="page">${esc(b.name)}</li></ol></nav>
    <p class="tl-overline">Case study ${String(i + 1).padStart(2, "0")} of ${String(builds.length).padStart(2, "0")}</p>
    <h1 class="tl-h1 cs-title">${esc(b.name)}</h1>
    <p class="tl-lede">${esc(b.pitch)}</p>
    ${inProgress}
    <div class="tl-btn-group">
      <a class="tl-btn tl-btn--primary" href="${b.live}">Open the live build ${ICON.external}</a>
      <a class="tl-btn tl-btn--secondary" href="${b.repo}">${ICON.code} Read the code</a>
    </div>
  </header>
  <figure class="wrap cs-shot">
    ${thumb(b, root, { sizes: "(min-width: 1140px) 1080px, 94vw", alt: b.thumbAlt, eager: true })}
    <figcaption class="tl-caption">${md(b.thumbCaption)}</figcaption>
  </figure>
  <div class="wrap cs-body">
    <aside class="cs-aside">
      <dl class="facts">
        ${facts.map(([k, v]) => `<div class="facts__row"><dt>${k}</dt><dd>${v}</dd></div>`).join("\n        ")}
      </dl>
      <nav class="toc" aria-label="On this page">
        <p class="toc__title" aria-hidden="true">On this page</p>
        <ol>${parts.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join("")}</ol>
      </nav>
    </aside>
    <div class="cs-main">
      <section class="cs-part" id="problem" aria-labelledby="problem-h">
        <p class="cs-part__num" aria-hidden="true">01</p>
        <h2 class="tl-h2" id="problem-h">The problem</h2>
        ${blocks(cs.problem)}
      </section>
      <section class="cs-part" id="decision" aria-labelledby="decision-h">
        <p class="cs-part__num" aria-hidden="true">02</p>
        <h2 class="tl-h2" id="decision-h">The decision</h2>
        ${blocks(cs.decision)}
      </section>
      <section class="cs-part" id="build" aria-labelledby="build-h">
        <p class="cs-part__num" aria-hidden="true">03</p>
        <h2 class="tl-h2" id="build-h">The build</h2>
        ${blocks(cs.build)}
        <h3 class="tl-h4 cs-sub">What was hard</h3>
        ${blocks(cs.hard)}
        <h3 class="tl-h4 cs-sub">What failed first</h3>
        ${blocks(cs.failedFirst)}
      </section>
      <section class="cs-part" id="result" aria-labelledby="result-h">
        <p class="cs-part__num" aria-hidden="true">04</p>
        <h2 class="tl-h2" id="result-h">The result</h2>
        ${stats}
        ${blocks(cs.result)}
        <h3 class="tl-h4 cs-sub">What I would measure in a pilot</h3>
        ${blocks(cs.pilot)}
      </section>
    </div>
  </div>
  <nav class="wrap cs-next" aria-label="More case studies">
    <a class="cs-next__link" href="${root}work/${prev.slug}/" rel="prev"><span class="cs-next__dir">${ICON.back} Previous</span><span class="cs-next__name">${esc(prev.name)}</span></a>
    <a class="cs-next__link cs-next__link--next" href="${root}work/${next.slug}/" rel="next"><span class="cs-next__dir">Next ${ICON.arrow}</span><span class="cs-next__name">${esc(next.name)}</span></a>
  </nav>
</article>
</main>
${footer(root)}`;
}

// ---------- credits --------------------------------------------------------
function creditsPage() {
  const root = "../";
  const c = credits || { intro: [], site: [], builds: {} };
  const row = (x) => `<li class="credit"><p class="credit__what">${md(x.what)}</p><p class="credit__who">${md(x.detail)}</p></li>`;
  return `${head({ title: "Credits and licenses", description: "Fonts, code libraries, data and other work these builds stand on, with their licenses.", urlPath: "credits/", image: "assets/share/home.jpg", imageAlt: "Tideline Learning Studio: Selected Work", root })}
<body class="tl-base">
${nav(root, "credits")}
<main id="main">
  <div class="wrap page">
    <p class="tl-overline">Credits</p>
    <h1 class="tl-h1">Credits and <em>licenses</em></h1>
    ${blocks(c.intro.slice(0, 1)).replace(/tl-body/g, "tl-lede")}
    ${blocks(c.intro.slice(1))}
    <nav class="jump" aria-label="Credits by build">
      <p class="jump__title" aria-hidden="true">Jump to</p>
      <ul role="list"><li><a href="#cr-site">This site</a></li>${builds.map((b) => `<li><a href="#cr-${b.slug}">${esc(b.name)}</a></li>`).join("")}</ul>
    </nav>
    <section class="credits-group" aria-labelledby="cr-site">
      <h2 class="tl-h3" id="cr-site">This site</h2>
      <ul class="credit-list" role="list">${c.site.map(row).join("")}</ul>
    </section>
${builds.map((b) => {
  const f = found[b.slug] || {};
  const list = [...(f.credits || []), ...((c.builds && c.builds[b.slug]) || [])];
  const files = f.licenseFiles && f.licenseFiles.length
    ? `License files in the repo: ${f.licenseFiles.map((l) => `<a href="${l.url}">${esc(l.path)}</a>`).join(", ")}.`
    : "No license file in the repo yet.";
  const creditsFile = f.creditsFile ? ` Credits from its <a href="${f.creditsFile}">CREDITS.md</a>.` : " No CREDITS.md yet.";
  return `    <section class="credits-group" aria-labelledby="cr-${b.slug}">
      <h2 class="tl-h3" id="cr-${b.slug}"><a href="${root}work/${b.slug}/">${esc(b.name)}</a></h2>
      ${list.length ? `<ul class="credit-list" role="list">${list.map(row).join("")}</ul>` : ""}
      <p class="credits-files">${files}${creditsFile} Checked at commit <code>${esc(b.commit)}</code>.</p>
    </section>`;
}).join("\n")}
  </div>
</main>
${footer(root)}`;
}

// ---------- 404 ------------------------------------------------------------
function notFound() {
  // GitHub Pages serves 404.html at any missing address, so links are absolute.
  const root = site.basePath;
  return `${head({ title: "Page not found", description: "This page has drifted off. Here is the way back.", urlPath: "404.html", image: "assets/share/home.jpg", imageAlt: "Tideline Learning Studio: Selected Work", root })}
<body class="tl-base">
${nav(root, "")}
<main id="main">
  <div class="wrap page page--404">
    <p class="tl-overline">Page not found</p>
    <h1 class="tl-h1">This page has <em>drifted</em> off</h1>
    <p class="tl-lede">The address may be mistyped, or the page may have moved. Every build is still one tap away.</p>
    <div class="tl-btn-group"><a class="tl-btn tl-btn--primary" href="${root}">${ICON.back} Back to the home page</a></div>
    <h2 class="tl-h4 lost-title">All nine case studies</h2>
    <ul class="lost-list" role="list">
      ${builds.map((b) => `<li><a href="${root}work/${b.slug}/">${esc(b.name)}</a></li>`).join("\n      ")}
    </ul>
  </div>
  <div class="lost-art">${heroArt()}</div>
</main>
${footer(root)}`.replace("All nine case studies", `All ${builds.length === 9 ? "nine" : builds.length} case studies`);
}

// ---------- write everything ----------------------------------------------
function write(rel, html) {
  const f = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, html);
  console.log("  wrote " + rel);
}

function validate() {
  const need = ["slug", "name", "pitch", "audience", "audienceShort", "skills", "tools", "live", "repo", "lastChecked", "commit", "thumbAlt", "thumbCaption", "caseStudy"];
  const parts = ["problem", "decision", "build", "hard", "failedFirst", "result", "pilot"];
  const seen = new Set();
  for (const b of builds) {
    for (const k of need) if (b[k] == null || b[k] === "") throw new Error(`builds.json: ${b.slug || b.name} is missing "${k}"`);
    for (const k of parts) if (!Array.isArray(b.caseStudy[k]) || !b.caseStudy[k].length) throw new Error(`builds.json: ${b.slug} caseStudy.${k} is empty`);
    if (seen.has(b.slug)) throw new Error(`builds.json: duplicate slug ${b.slug}`);
    if (b.status === "in-progress" && !b.statusNote) throw new Error(`builds.json: ${b.slug} is in progress but has no statusNote`);
    seen.add(b.slug);
  }
}

validate();
const homeContent = read("content/home.json");
console.log(`Building ${builds.length} case studies (search indexing ${INDEXING ? "ON" : "off"})`);
write("index.html", home(homeContent));
builds.forEach((b, i) => write(`work/${b.slug}/index.html`, caseStudy(b, i)));
write("credits/index.html", creditsPage());
write("404.html", notFound());

// Remove case study folders for builds that are no longer in builds.json
for (const d of fs.readdirSync(path.join(ROOT, "work"))) {
  if (!builds.some((b) => b.slug === d)) { fs.rmSync(path.join(ROOT, "work", d), { recursive: true }); console.log("  removed work/" + d); }
}

const pages = ["", ...builds.map((b) => `work/${b.slug}/`), "credits/"];
const lastmod = builds.map((b) => b.lastChecked).sort().pop();
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${abs(p)}</loc><lastmod>${lastmod}</lastmod></url>`).join("\n")}
</urlset>
`);
write("robots.txt", INDEXING
  ? `# Search indexing is ON (site.config.json: "allowSearchIndexing": true)\nUser-agent: *\nAllow: /\n\nSitemap: ${abs("sitemap.xml")}\n`
  : `# Search indexing is OFF while the portfolio is in review.\n# Every page carries <meta name="robots" content="noindex">, which is what keeps\n# it out of search results. Crawling stays allowed so search engines can see\n# that tag. To go live: set "allowSearchIndexing": true in site.config.json and\n# run npm run build. That removes the tag and adds the sitemap line below.\nUser-agent: *\nAllow: /\n`);
console.log("Done.");
