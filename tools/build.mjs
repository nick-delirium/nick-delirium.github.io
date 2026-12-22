// Production build: site/ + oil/ → dist/
// The painted layout (oil/) is the front page. The ASCII layout (site/) lives under /ascii/, its tracker page under
// /tracker/, the train (oil/runner/) at /runner/, the game menu (oil/dreamer/) at /dreamer/, the cockpit (oil/pilot/, React) at /pilot/, the desert (oil/nomad/) at /nomad/, and /worlds/ (in oil/worlds/) lets a visitor choose between them.
// JS is bundled and minified with code splitting, so every scene stays a lazily loaded chunk.
// CSS is minified, the HTML is minified, and asset names carry content hashes for long-term caching.
import { build } from "esbuild";
import { minify } from "html-minifier-terser";
import { readFile, writeFile, rm, mkdir, copyFile, readdir, stat, access, cp } from "node:fs/promises";
import { join, relative, dirname } from "node:path";
import { gzipSync } from "node:zlib";
import { stats } from "../site/js/stats.js";
import { cvText, llmsText } from "./textcv.mjs";
import { buildPilot } from "./pilot.mjs";

const SRC = "site";
const OUT = "dist";
const STATIC = ["favicon.svg", "og.png"];
// Each page names how its HTML refers to the shared stylesheet and to its own script. Pages that
// can be served from any depth (the 404 page, anything in a folder) use root-absolute paths.
const PAGES = [
  { html: "index.html", out: "ascii/index.html", js: "js/main.js", refs: ["/css/main.css", "/js/main.js"], base: "/" },
  { html: "404.html", js: "js/notfound.js", refs: ["/css/main.css", "/js/notfound.js"], base: "/" },
  { html: "tracker/index.html", js: "js/tracker.js", refs: ["/css/main.css", "/js/tracker.js"], base: "/" },
];
// fonts the first paint needs: worth a preload instead of waiting for the stylesheet
const PRELOAD_FONTS = ["jetbrains-mono-400-latin", "newsreader-latin-opsz-normal"];

const exists = (p) => access(p).then(() => true, () => false);
const pages = [];
for (const p of PAGES) if (await exists(join(SRC, p.html))) pages.push(p);

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

const result = await build({
  entryPoints: [...pages.map((p) => join(SRC, p.js)), join(SRC, "css/main.css")],
  outbase: SRC,
  outdir: join(OUT, "assets"),
  entryNames: "[dir]/[name]-[hash]",
  chunkNames: "js/chunks/[name]-[hash]",
  assetNames: "fonts/[name]-[hash]",
  loader: { ".woff2": "file" },
  bundle: true,
  splitting: true,
  format: "esm",
  target: ["es2022", "chrome100", "firefox100", "safari15.4"],
  minify: true,
  legalComments: "none",
  metafile: true,
  logLevel: "warning",
});

// map source entry → emitted file
const emitted = {};
const fonts = [];
for (const [file, info] of Object.entries(result.metafile.outputs)) {
  if (info.entryPoint) emitted[info.entryPoint] = relative(OUT, file);
  if (file.endsWith(".woff2")) fonts.push(relative(OUT, file));
}
const css = emitted[join(SRC, "css/main.css")];
if (!css) throw new Error("build: stylesheet output not found");

const htmlOut = {};
let cvSource = "";
for (const page of pages) {
  const js = emitted[join(SRC, page.js)];
  if (!js) throw new Error(`build: no output for ${page.js}`);
  let html = await readFile(join(SRC, page.html), "utf8");
  const swap = (from, to) => {
    if (!html.includes(from)) throw new Error(`build: "${from}" not found in ${page.html}`);
    html = html.replace(from, to);
  };
  // the quoted numbers, as tools/stats.mjs last fetched them
  html = html.replace(/(data-stat="(\w+)"[^>]*>)[^<]*/g, (m, open, key) => {
    if (!(key in stats)) throw new Error(`build: unknown data-stat "${key}" in ${page.html}`);
    return open + stats[key];
  });
  if (page.html === "index.html") cvSource = html;
  const [cssRef, jsRef] = page.refs;
  swap(`href="${cssRef}"`, `href="${page.base}${css}"`);
  swap(`src="${jsRef}"`, `src="${page.base}${js}"`);
  const preloads = PRELOAD_FONTS.map((name) => fonts.find((f) => new RegExp(`/${name}-[A-Z0-9]+\\.woff2$`).test(f)))
    .filter(Boolean)
    .map((f) => `  <link rel="preload" href="${page.base}${f}" as="font" type="font/woff2" crossorigin />\n`)
    .join("");
  swap("</head>", `${preloads}  <link rel="modulepreload" href="${page.base}${js}" />\n</head>`);
  // compact the JSON-LD block (html-minifier leaves non-JS script types alone)
  html = html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/, (_, a, body, b) => a + JSON.stringify(JSON.parse(body)) + b);

  html = await minify(html, {
    collapseWhitespace: true,
    conservativeCollapse: false,
    removeComments: true,
    removeRedundantAttributes: true,
    removeScriptTypeAttributes: false,
    useShortDoctype: true,
    minifyCSS: true,
    minifyJS: true,
    sortAttributes: true,
    sortClassName: true,
  });
  const outFile = join(OUT, page.out ?? page.html);
  await mkdir(dirname(outFile), { recursive: true });
  await writeFile(outFile, html);
  htmlOut[page.html] = { html, js };
}

for (const f of STATIC) await copyFile(join(SRC, f), join(OUT, f));
// the painted layout is copied as it is: it has no build step. Its test pages stay behind.
const OIL = "oil";
const OIL_SKIP = new Set(["plate.html", "system.html", "bake.html", "plates", "plates.js"]);   // the paintings ship as images (oil/art, from tools/bake.mjs)
for (const e of await readdir(OIL)) {
  if (OIL_SKIP.has(e) || e.startsWith(".")) continue;
  if (await exists(join(OUT, e))) throw new Error(`build: ${OIL}/${e} would overwrite ${OUT}/${e}`);
  await cp(join(OIL, e), join(OUT, e), { recursive: true });
}
// /worlds/ is a three.js room: its script is bundled with the library, over the copy of its source
await build({ entryPoints: [join(OIL, "worlds/room.js")], outfile: join(OUT, "worlds/room.js"), allowOverwrite: true, bundle: true, format: "esm", target: ["es2022", "chrome100", "firefox100", "safari15.4"], minify: true, legalComments: "none", logLevel: "warning" });
// /pilot/ is a React page: only its HTML and its bundle ship, not the sources or the dev build
for (const e of await readdir(join(OUT, "pilot"))) if (e !== "index.html") await rm(join(OUT, "pilot", e), { recursive: true, force: true });
await buildPilot(join(OUT, "pilot/build"));
// /nomad/ is raw WebGL in a few modules: bundled in place, the last screen as a chunk of its own, and the sources go
const NOMAD = join(OUT, "nomad");
await build({ entryPoints: [join(OIL, "nomad/page.js")], outdir: NOMAD, entryNames: "[name]", chunkNames: "[name]-[hash]", allowOverwrite: true, bundle: true, splitting: true, format: "esm", target: ["es2022", "chrome100", "firefox100", "safari15.4"], minify: true, legalComments: "none", logLevel: "warning" });
for (const e of ["ridge", "hall", "wall", "sea", "figure", "pace.js"]) await rm(join(NOMAD, e), { recursive: true, force: true });
{
  const html = await readFile(join(NOMAD, "index.html"), "utf8"), short = html.replace(/<link rel="modulepreload" href="(?!page\.js")[^"]*">/g, "");
  if (short === html) throw new Error("build: no preloads found in nomad/index.html");
  /* what page.js itself asks for at once is fetched together with it */
  const also = [...new Set([...(await readFile(join(NOMAD, "page.js"), "utf8")).matchAll(/from\s*"\.\/([\w-]+\.js)"/g)].map((m) => m[1]))].map((f) => `<link rel="modulepreload" href="${f}">`).join("");
  await writeFile(join(NOMAD, "index.html"), short.replace('<link rel="modulepreload" href="page.js">', (m) => m + also));
}
// plain-text CV for people (curl) and agents (llms.txt), straight from the page
const SITE = "https://nick-delirium.github.io/";
const hasTracker = pages.some((p) => p.html === "tracker/index.html");
await writeFile(join(OUT, "cv.txt"), cvText(cvSource, { extraLinks: hasTracker ? [["tracker", SITE + "tracker/"]] : [] }));
await writeFile(
  join(OUT, "llms.txt"),
  llmsText(cvSource, { pages: hasTracker ? [["How the OpenReplay tracker works", SITE + "tracker/", "an animated walkthrough of how a session is recorded and replayed"]] : [] })
);
await copyFile(join(SRC, "fonts/OFL.txt"), join(OUT, "assets/fonts/OFL.txt"));
// GitHub Pages: skip Jekyll processing
await writeFile(join(OUT, ".nojekyll"), "");

/* ── size report: what a visitor downloads (text assets), source vs build ── */
async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}
async function measure(dir) {
  let raw = 0, gz = 0, n = 0;
  for (const f of await walk(dir)) {
    if (!/\.(html|css|js)$/.test(f)) continue;
    const b = await readFile(f);
    raw += b.length;
    gz += gzipSync(b, { level: 9 }).length;
    n++;
  }
  return { raw, gz, n };
}
const kb = (b) => (b / 1024).toFixed(1).padStart(7) + " KB";
const src = await measure(SRC);
const dst = await measure(OUT);
const { html, js } = htmlOut["index.html"];
const first = (await stat(join(OUT, js))).size + (await stat(join(OUT, css))).size + Buffer.byteLength(html);
const firstGz =
  gzipSync(await readFile(join(OUT, js)), { level: 9 }).length +
  gzipSync(await readFile(join(OUT, css)), { level: 9 }).length +
  gzipSync(html, { level: 9 }).length;

console.log(`
  built ${OUT}/  (${dst.n} text files, pages: ${pages.map((p) => p.html).join(", ")})
                    raw        gzip
  source     ${kb(src.raw)}  ${kb(src.gz)}
  build      ${kb(dst.raw)}  ${kb(dst.gz)}
  first load ${kb(first)}  ${kb(firstGz)}   (html + css + main js; scenes load on demand)
`);
