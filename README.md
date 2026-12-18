# Tideline Learning Studio: Selected Work

A portfolio of nine learning tools, with a case study for each. Static HTML,
CSS and a little build-time JavaScript. No frameworks, no trackers, and no AI
on the site itself.

Every page is generated from two files:

| File | What it holds |
|---|---|
| `builds.json` | One entry per build: name, pitch, audience, skills, tools, live address, repo, last checked date, the commit the story was checked against, the thumbnail recipe, and the four-part case study. |
| `site.config.json` | Site name, address, GitHub profile, and the search indexing switch. |
| `content/home.json` | Home page words: hero, How I build, About. |

## Adding a build

1. Add one entry to `builds.json` (copy an existing one). Give it a `shot`
   recipe so the thumbnail script knows what to screenshot.
2. Run `npm run all`. That screenshots the build from a local copy, makes its
   share image, rebuilds every page (home grid, case study, 404 list, sitemap)
   and runs the brand check.

The build script refuses to run if an entry is missing a field or a case study
part, and marks entries with `"status": "in-progress"` with a note and an
In progress label.

## Search indexing: off for now

Every page carries `<meta name="robots" content="noindex">`. To let search
engines index the site, change one setting in `site.config.json`:

```json
"allowSearchIndexing": true
```

then run `npm run build`. That removes the noindex tag from every page and
adds the sitemap line to `robots.txt`. `sitemap.xml` is always kept up to date.

Two things to know for that day:

- `robots.txt` never blocks crawlers, even while indexing is off. A search
  engine has to be able to read a page to see its noindex tag.
- This is a GitHub Pages project site, served at `/tideline-portfolio/`.
  Search engines only read `robots.txt` at the root of a domain, so on
  `jettonmeador.github.io` this file is not read. The noindex tag is what
  actually keeps pages out of search. On go-live day, submit `sitemap.xml` in
  Google Search Console, or move the site to its own domain.

## Hand-off: before this goes in front of people

Open items, most important first. None of them can be fixed from this repo
alone.

1. **Turn on GitHub Pages** for this repo (Settings, Pages, deploy from the
   `main` branch, root folder). The site expects to live at
   `https://jettonmeador.github.io/tideline-portfolio/`; if it moves, change
   `siteUrl` and `basePath` in `site.config.json` and rebuild.
2. **Open every live build once on a phone.** The live sites were never
   visited while this was built (by request), so `npm run links` checks that
   their addresses match the repos but does not fetch them. Run
   `npm run links -- --live` from a normal network to fetch them.
3. **Add who made the art** where the repos do not say: the Marcus
   illustrations (feedback sim), the tide pool source art, and the
   “Planning by the sea” illustration (brand kit). Then update
   `credits.json`.
4. **Add a license to each build repo** (and a `CREDITS.md` if you like;
   `npm run credits` picks it up). Today the code is public but not licensed
   for reuse, and the Credits page says so.
5. **Food Safety Coach:** have a food safety professional tick the numbers in
   its `CONTENT.md` before it is shown as ready for learners.
6. **Confirm Study Buddy’s tenth tutor-rules case:** its second live run
   passed 9 of 10, and the prompt fix for the tenth is on main. After the next
   live run, update the Study Buddy entry in `builds.json` and run
   `npm run all`.
7. **Personal details for About:** the About section names the studio, not
   you. Add your name, where you work, and how to reach you if you want
   hiring managers to contact you from the site.
8. When ready, turn search indexing on (see above).

## Commands

```bash
npm install            # axe-core, for the accessibility check
npm run thumbs         # screenshot every build from a local clone (.cache/repos)
npm run share          # 1200x630 Open Graph images in assets/share/
npm run build          # write every page from builds.json
npm run check          # token rules + contrast + axe-core at 1280 and 390
npm run serve          # preview at http://localhost:8080/tideline-portfolio/
```

Playwright with Chromium is needed for `thumbs`, `share` and `check`
(`npm i --no-save playwright && npx playwright install chromium` if it is not
already installed). `thumbs` also needs `git` and Python 3 with Pillow (for
WebP).

Thumbnails are never taken from the live sites. `npm run thumbs` clones each
repo read-only, checks out the commit named in `builds.json`, serves it at the
same path GitHub Pages uses, and screenshots it.

## Brand files

`CLAUDE.md`, `tokens.css`, `components.css` and `scripts/check-a11y.cjs` are
copied from [tideline-brand-kit](https://github.com/jettonmeador/tideline-brand-kit)
at commit `2aea42c`. Project changes are marked in each file:

- `tokens.css`: fonts are self-hosted in `fonts/` (copied from
  tideline-plant-cell-3d), and a marked block of portfolio layout tokens.
- `scripts/check-a11y.cjs`: checks every generated page, served over HTTP at
  the GitHub Pages path so the 404 page's absolute links work.
- `scripts/check-tokens.cjs` (new): no raw hex, px, gradients or stray
  shadows in this project's own CSS.

## Files

| Path | What it is |
|---|---|
| `index.html`, `work/*/`, `credits/`, `404.html` | Generated pages. Do not edit by hand. |
| `site.css` | Project styles, tokens only. |
| `scripts/build.cjs` | Page generator, including the hero illustration (SVG). |
| `scripts/thumbs.cjs` | Thumbnail screenshots from local clones. |
| `scripts/share.cjs` | Open Graph share images. |
| `scripts/serve.cjs` | Tiny static server, used by the scripts and for preview. |
| `assets/thumbs/` | Thumbnails at 640, 960 and 1280 wide (WebP). |
| `assets/share/` | Share images (JPEG, 1200x630). |
