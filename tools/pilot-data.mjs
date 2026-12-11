// Public numbers for the Pilot page's charts → oil/pilot/data.json (committed; rerun to refresh).
// Sources: GitHub's contributor statistics for openreplay/openreplay, npm's download counts for @openreplay/tracker.
// usage: node tools/pilot-data.mjs   (GH_TOKEN raises the GitHub rate limit)
import { writeFile } from "node:fs/promises";

const REPO = "openreplay/openreplay";
const LOGIN = "nick-delirium";
const PKG = "@openreplay/tracker";
const SINCE = "2022-04-01"; // the quarter the pilot came aboard
const headers = { accept: "application/vnd.github+json", "user-agent": "nick-delirium.github.io" };
if (process.env.GH_TOKEN) headers.authorization = `Bearer ${process.env.GH_TOKEN}`;

async function contributors() {
  for (let i = 0; i < 8; i++) {
    const r = await fetch(`https://api.github.com/repos/${REPO}/stats/contributors`, { headers });
    if (r.status === 200) return r.json();
    if (r.status !== 202) throw new Error(`github ${r.status}`);
    await new Promise((ok) => setTimeout(ok, 3000)); // GitHub is still computing the statistics
  }
  throw new Error("github: statistics not ready");
}

const quarter = (d) => `${String(d.getUTCFullYear()).slice(2)} Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
const list = await contributors();
const since = Date.parse(SINCE) / 1000;
const q = new Map();
for (const c of list) {
  const mine = c.author?.login === LOGIN;
  for (const w of c.weeks) {
    if (w.w < since || !w.c) continue;
    const k = quarter(new Date(w.w * 1000));
    const row = q.get(k) ?? { q: k, t: w.w, pilot: 0, crew: 0 };
    row[mine ? "pilot" : "crew"] += w.c;
    q.set(k, row);
  }
}
const commits = [...q.values()].sort((a, b) => a.t - b.t).map(({ q, pilot, crew }) => ({ q, pilot, crew }));

// npm serves at most 18 months per request
const iso = (d) => d.toISOString().slice(0, 10);
const months = new Map();
for (let from = new Date(SINCE), now = new Date(); from < now; ) {
  const to = new Date(Math.min(Date.UTC(from.getUTCFullYear() + 1, from.getUTCMonth(), 0), now));
  const r = await fetch(`https://api.npmjs.org/downloads/range/${iso(from)}:${iso(to)}/${PKG}`);
  if (!r.ok) throw new Error(`npm ${r.status}`);
  for (const d of (await r.json()).downloads) months.set(d.day.slice(0, 7), (months.get(d.day.slice(0, 7)) ?? 0) + d.downloads);
  from = new Date(to.getTime() + 86400000);
}
const thisMonth = iso(new Date()).slice(0, 7);
const downloads = [...months].filter(([m]) => m !== thisMonth).map(([m, n]) => ({ m: m.slice(2), n })); // whole months only

const out = { updated: iso(new Date()), repo: REPO, pkg: PKG, commits, downloads };
await writeFile("oil/pilot/data.json", JSON.stringify(out) + "\n");
console.log(`pilot-data: ${commits.length} quarters, ${downloads.length} months`, commits.at(-1), downloads.at(-1));
