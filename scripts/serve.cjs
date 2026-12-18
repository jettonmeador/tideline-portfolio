#!/usr/bin/env node
/*
 * Tiny static file server, no dependencies.
 *   As a module: serve(dir, { port, base }) -> Promise<{ url, close }>
 *   From the command line: node scripts/serve.cjs  (serves this site at
 *   http://localhost:8080/tideline-portfolio/, the same path GitHub Pages uses,
 *   so the 404 page and every link behave as they will live)
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".cjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml", ".csv": "text/csv; charset=utf-8", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json",
  ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".mp4": "video/mp4", ".wasm": "application/wasm",
};

function serve(dir, { port = 0, base = "/" } = {}) {
  const root = path.resolve(dir);
  const notFound = path.join(root, "404.html");
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (!p.startsWith(base)) {
      if (p === "/" && base !== "/") { res.writeHead(302, { Location: base }); return res.end(); }
      return send404();
    }
    p = path.join(root, p.slice(base.length));
    if (!p.startsWith(root)) return send404();
    fs.stat(p, (err, st) => {
      if (!err && st.isDirectory()) {
        if (!req.url.split("?")[0].endsWith("/")) { res.writeHead(301, { Location: req.url.split("?")[0] + "/" }); return res.end(); }
        p = path.join(p, "index.html");
      }
      fs.readFile(p, (e, buf) => {
        if (e) return send404();
        res.writeHead(200, { "Content-Type": TYPES[path.extname(p).toLowerCase()] || "application/octet-stream" });
        res.end(buf);
      });
    });
    function send404() {
      fs.readFile(notFound, (e, buf) => {
        res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
        res.end(e ? "Not found" : buf);
      });
    }
  });
  return new Promise((resolve) =>
    server.listen(port, "127.0.0.1", () => {
      const url = `http://127.0.0.1:${server.address().port}${base}`;
      resolve({ url, close: () => new Promise((r) => server.close(r)) });
    })
  );
}

module.exports = { serve };

if (require.main === module) {
  const site = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "site.config.json"), "utf8"));
  const port = Number(process.env.PORT || 8080);
  serve(path.join(__dirname, ".."), { port, base: site.basePath }).then(({ url }) =>
    console.log(`Serving the portfolio at ${url}  (Ctrl+C to stop)`)
  );
}
