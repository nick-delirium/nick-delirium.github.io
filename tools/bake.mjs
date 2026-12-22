// Renders every painting of the painted layout (oil/) ahead of time, so a visitor's device only shows images.
// Each painting is drawn by its own shader on oil/bake.html in headless Chrome, at exact pixel sizes, and saved as
// WebP into oil/art/. oil/art/manifest.js lists the renderings of the hero and closing pictures for painting.js.
// usage: node tools/bake.mjs [name-filter]      e.g. `node tools/bake.mjs hero`, `node tools/bake.mjs offclock`
// Run it again whenever a motif (oil/plates/*.js), the painter (oil/plates.js) or oil/painting.js changes.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const OUT = "oil/art";
const only = process.argv[2] || "";
const QUALITY = +process.env.Q || 0.85;
/* the larger file only ever goes to a dense screen, where two of its pixels share one of the page's: it can be packed
   tighter without showing */
const QUALITY_2X = +process.env.Q || 0.74;

/* ── what to render ──
   Still pictures: name, shape (width / height), and the widths to keep. The page picks by srcset, so the larger one
   serves 2x and 3x screens and the smaller one 1x. The work panorama has a second, shorter shape for phones. */
const PLATES = [
  ["encode", 4.6, [2714, 5428]],
  ["encode", 3.0667, [1540, 2310], "encode-narrow"],
  ["dolly", 1.5, [720, 1440]],
  ["aurora", 1.5, [720, 1440]],
  ["diskcheck", 1.5, [720, 1440]],
  ["arctius", 1.5, [720, 1440]],
  ["notation", 1.5, [720, 1440]],
  ["offclock", 0.8, [700, 1200]],
];
/* The hero is not here: it is painted live on every visit, with one of these skies, and has weather. The closing
   frame is rendered once per sky so that it always shows the evening the hero showed. Keep in step with painting.js. */
const SKIES = [120, 47, 251, 333, 18, 402];
/* The dusk landscape: A is the shape the whole composition is laid out for, view the part of it rendered
   (x, y, width, height, each 0..1). painting.js takes the rendering nearest in shape to its canvas and crops. */
const VIEWS = {
  closing: [
    { key: "wide", A: 1.63, view: [0.313, 0.03, 0.552, 0.6], widths: [1200, 2400] },
    { key: "tall", A: 1.63, view: [0.559, 0, 0.191, 0.6], widths: [600, 1000] },
  ],
};

/* Every picture also gets a preview a few dozen pixels wide (oil/art/tiny/), which goes into manifest.js itself as a
   data URI. The page shows it at once, blurred by its own enlargement, until the real file has arrived. */
const TINY = 64, tinyQ = 0.6;
const tinySize = (asp) => (asp >= 1 ? [Math.round(TINY * Math.min(asp, 3)), Math.round((TINY * Math.min(asp, 3)) / asp)] : [Math.round(TINY * asp), TINY]);
const jobs = [];
for (const [name, asp, , as = name] of PLATES) {
  const [w, h] = tinySize(asp);
  jobs.push({ file: `tiny/${as}.webp`, q: tinyQ, url: `kind=plate&ss=8&name=${name}&w=${w}&h=${h}` });
}
for (const [name, asp, widths, as = name] of PLATES)
  for (const w of widths) jobs.push({ file: `${as}-${w}.webp`, q: w === widths[0] ? QUALITY : QUALITY_2X, url: `kind=plate&ss=2&name=${name}&w=${w}&h=${Math.round(w / asp)}` });
const manifest = {};
for (const [pic, groups] of Object.entries(VIEWS)) {
  manifest[pic] = {};
  for (const sky of SKIES) {
    for (const g of groups) {
      const [w, h] = tinySize((g.A * g.view[2]) / g.view[3]);
      jobs.push({ file: `tiny/${pic}-${sky}-${g.key}.webp`, q: tinyQ, url: `kind=view&ss=8&seed=${sky}&A=${g.A}&view=${g.view.join(",")}&w=${w}&h=${h}` });
    }
    manifest[pic][sky] = groups.map((g) => ({ A: g.A, view: g.view, tiny: `${pic}-${sky}-${g.key}`, files: g.widths.map((w) => [w, `art/${pic}-${sky}-${g.key}-${w}.webp`]) }));
    for (const g of groups)
      for (const w of g.widths) {
        const h = Math.round(w / ((g.A * g.view[2]) / g.view[3]));
        jobs.push({ file: `${pic}-${sky}-${g.key}-${w}.webp`, url: `kind=view&seed=${sky}&A=${g.A}&view=${g.view.join(",")}&w=${w}&h=${h}` });
      }
  }
}

mkdirSync(join(OUT, "tiny"), { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9300 + Math.floor(Math.random() * 500), web = 8700 + Math.floor(Math.random() * 200);
const server = spawn(process.execPath, ["tools/serve.mjs", "oil", String(web)], { stdio: "ignore" });
const chrome = spawn(
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "bake-"))}`, "--hide-scrollbars", "--ignore-gpu-blocklist", "--window-size=1200,800", "about:blank"],
  { stdio: "ignore" }
);
const stop = (code) => { chrome.kill(); server.kill(); process.exit(code); };
/* if the page server dies (port taken, wrong folder) there is nothing to render from: say so at once */
server.on("exit", (code) => { console.log(`✗ the page server stopped (exit ${code})`); chrome.kill(); process.exit(1); });
let list;
for (let i = 0; i < 60; i++) {
  try {
    list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    if (list.some((t) => t.type === "page")) break;
  } catch {}
  await sleep(150);
}
const tab = (list || []).find((t) => t.type === "page");
if (!tab) { console.log("✗ Chrome did not open a page in time"); stop(1); }
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0;
const pending = new Map();
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  else if (m.method === "Runtime.exceptionThrown") console.log("  EXCEPTION:", m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") console.log("  console.error:", m.params.args.map((a) => a.value ?? a.description).join(" "));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send("Runtime.enable");
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });

let failed = 0, total = 0;
for (const job of jobs) {
  if (only && !job.file.includes(only)) continue;
  const t0 = Date.now();
  await send("Page.navigate", { url: `http://127.0.0.1:${web}/bake.html?bake=1&q=${job.q || QUALITY}&${job.url}` });
  let data = null;
  for (let i = 0; i < 1200 && !data; i++) {
    await sleep(250);
    const r = await send("Runtime.evaluate", { expression: "window.__baked || ''", returnByValue: true });
    data = r.result?.result?.value || null;
  }
  if (!data) { console.log(`✗ ${job.file}: nothing came back`); failed++; continue; }
  const buf = Buffer.from(data, "base64");
  writeFileSync(join(OUT, job.file), buf);
  total += buf.length;
  console.log(`✓ ${job.file.padEnd(28)} ${(buf.length / 1024).toFixed(0).padStart(5)} kB  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
console.log(`${(total / 1048576).toFixed(1)} MB written to ${OUT}/` + (failed ? `, ${failed} failed` : ""));
/* the manifest, written last: it carries the previews, read back from disk so that a filtered run keeps the others */
const uri = (key) => { const f = join(OUT, "tiny", key + ".webp"); return existsSync(f) ? "data:image/webp;base64," + readFileSync(f).toString("base64") : ""; };
manifest.tiny = {};
for (const [name, , , as = name] of PLATES) manifest.tiny[as] = uri(as);
for (const pic of Object.keys(VIEWS)) for (const groups of Object.values(manifest[pic])) for (const g of groups) g.tiny = `art/tiny/${g.tiny}.webp`;   // only one sky is used per visit, so these stay files
writeFileSync(join(OUT, "manifest.js"), `/* written by tools/bake.mjs */\nwindow.BAKED = ${JSON.stringify(manifest)};\n`);
if (!only) for (const f of readdirSync(OUT)) if (f.endsWith(".webp") && !jobs.some((j) => j.file === f)) console.log(`note: ${OUT}/${f} is no longer produced by this script`);
ws.close();
stop(failed ? 1 : 0);
