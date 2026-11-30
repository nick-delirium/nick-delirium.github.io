// Refreshes the numbers the site quotes into site/data/stats.json, which the build reads (the page
// also refreshes them in the browser). Any failed or implausible answer keeps the committed value,
// so a build never shows a blank.
// usage: node tools/stats.mjs   (GH_TOKEN raises the GitHub API rate limit; CI passes it)
import { readFile, writeFile } from "node:fs/promises";
import { fetchStats } from "../site/js/stats-sources.js";

const FILE = "site/data/stats.json";
const headers = { accept: "application/vnd.github+json", "user-agent": "nick-delirium.github.io" };
if (process.env.GH_TOKEN) headers.authorization = `Bearer ${process.env.GH_TOKEN}`;

const prev = JSON.parse(await readFile(FILE, "utf8"));
const next = await fetchStats(prev, { headers, onError: (key, e) => console.warn(`stats: kept ${key} (${e.message})`) });
next.updated = new Date().toISOString().slice(0, 10);
await writeFile(FILE, JSON.stringify(next, null, 2) + "\n");
console.log("stats:", next);
