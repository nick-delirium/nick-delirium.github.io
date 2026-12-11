// Bundles the Pilot page (oil/pilot/app.tsx, React + the vendored EVA-UI components).
// usage: node tools/pilot.mjs [--watch]   → oil/pilot/build/ (for the dev server; not committed)
// tools/build.mjs calls buildPilot() with its own outdir and minify for production.
import { build, context } from "esbuild";
import { readFile } from "node:fs/promises";
import { transformWgsl } from "@vgpu/wgsl/loader-vite";

// the optional post layer (grain and bloom, WebGPU) imports its shaders as modules
const wgsl = (minify) => ({
  name: "wgsl",
  setup(b) {
    b.onLoad({ filter: /\.wgsl$/ }, async (args) => {
      const { code } = await transformWgsl({ source: await readFile(args.path, "utf8"), id: args.path, minify });
      return { contents: code, loader: "js" };
    });
  },
});

export const pilotOptions = (outdir, minify) => ({
  entryPoints: ["oil/pilot/app.tsx"],
  outdir,
  entryNames: "app",
  assetNames: "fonts/[name]",
  chunkNames: "chunks/[name]-[hash]",
  bundle: true,
  splitting: true, // the post layer loads only where WebGPU exists
  plugins: [wgsl(minify)],
  format: "esm",
  jsx: "automatic",
  target: ["es2022", "chrome100", "firefox100", "safari15.4"],
  loader: { ".woff2": "file" },
  // every face ships as woff2 first; the woff fallback is never fetched by a browser this page supports
  external: ["*.woff"],
  define: { "process.env.NODE_ENV": minify ? '"production"' : '"development"' },
  minify,
  legalComments: "none",
  logLevel: "warning",
  logOverride: { "module-level-directive": "silent" },
});
export const buildPilot = (outdir, minify = true) => build(pilotOptions(outdir, minify));

if (import.meta.url === `file://${process.argv[1]}`) {
  const watch = process.argv.includes("--watch");
  if (watch) {
    const ctx = await context(pilotOptions("oil/pilot/build", false));
    await ctx.watch();
    console.log("pilot: watching");
  } else {
    await buildPilot("oil/pilot/build", false);
    console.log("pilot: built oil/pilot/build");
  }
}
