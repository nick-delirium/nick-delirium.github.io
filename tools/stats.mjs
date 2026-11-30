// Refreshes the numbers the site quotes: OpenReplay contributor rank and commit count, monthly npm
// downloads of the tracker, and Arctius stars. Writes site/data/stats.json, which the build reads.
// Any failed or implausible answer keeps the committed value, so a build never shows a blank.
// usage: node tools/stats.mjs   (GH_TOKEN raises the GitHub API rate limit; CI passes it)
import { readFile, writeFile } from "node:fs/promises";

const FILE = "site/data/stats.json";
const ME = "nick-delirium";
const headers = { accept: "application/vnd.github+json", "user-agent": "nick-delirium.github.io" };
if (process.env.GH_TOKEN) headers.authorization = `Bearer ${process.env.GH_TOKEN}`;

async function json(url, opts) {
  const res = await fetch(url, opts);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return [await res.json(), res];
}

async function contributors() {
  const users = [];
  let url = "https://api.github.com/repos/openreplay/openreplay/contributors?per_page=100";
  while (url) {
    const [page, res] = await json(url, { headers });
    users.push(...page.filter((u) => u.type === "User"));
    url = /<([^>]+)>;\s*rel="next"/.exec(res.headers.get("link") || "")?.[1];
  }
  const i = users.findIndex((u) => u.login === ME);
  if (i < 0) throw new Error(`${ME} not among contributors`);
  return { rank: i + 1, total: users.length, commits: users[i].contributions };
}

async function npmMonthly(pkg) {
  const [d] = await json(`https://api.npmjs.org/downloads/point/last-month/${pkg}`);
  return d.downloads;
}

async function stars(repo) {
  const [d] = await json(`https://api.github.com/repos/${repo}`, { headers });
  return d.stargazers_count;
}

const stats = JSON.parse(await readFile(FILE, "utf8"));
const jobs = {
  openreplay: [contributors, (v) => v.rank >= 1 && v.total >= 10 && v.commits > 1000],
  trackerMonthly: [() => npmMonthly("@openreplay/tracker"), (v) => v > 100_000],
  arctiusStars: [() => stars("nick-delirium/lemmy-fennec"), (v) => v >= 1],
};
let changed = 0;
for (const [key, [get, plausible]] of Object.entries(jobs)) {
  try {
    const v = await get();
    if (!plausible(v)) throw new Error(`implausible value ${JSON.stringify(v)}`);
    if (JSON.stringify(v) !== JSON.stringify(stats[key])) changed++;
    stats[key] = v;
  } catch (e) {
    console.warn(`stats: kept ${key} (${e.message})`);
  }
}
stats.updated = new Date().toISOString().slice(0, 10);
await writeFile(FILE, JSON.stringify(stats, null, 2) + "\n");
console.log(`stats: ${changed} changed`, stats);
