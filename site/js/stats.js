// The site's quoted numbers. The build writes the committed values (site/data/stats.json, refreshed
// nightly in CI) into every [data-stat] element, so they show instantly; refreshStats() then asks
// the sources from the browser and swaps in newer numbers when they arrive.
import data from "../data/stats.json" with { type: "json" };
import { fetchStats } from "./stats-sources.js";

const KEY = "nd.stats";
const TTL = 6 * 3600 * 1000; // a visitor asks the APIs at most once every six hours

const compact = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : n >= 1e3 ? Math.round(n / 1e3) + "k" : String(n));

function format(d) {
  return {
    rank: "#" + d.openreplay.rank,
    contributors: String(d.openreplay.total),
    commits: d.openreplay.commits.toLocaleString("en-US"),
    npm: compact(d.trackerMonthly),
    arctius: String(d.arctiusStars),
    stars: compact(d.openreplayStars || 13207),
  };
}

/** formatted strings; updated in place when fresher numbers arrive (the terminal reads them live) */
export const stats = format(data);

function apply(d) {
  Object.assign(stats, format(d));
  if (typeof document === "undefined") return;
  for (const el of document.querySelectorAll("[data-stat]")) {
    const v = stats[el.dataset.stat];
    if (v === undefined || el.textContent === v) continue;
    el.textContent = v;
    el.classList.add("stat-fresh");
  }
}

export function refreshStats() {
  let cached = null;
  try {
    cached = JSON.parse(localStorage.getItem(KEY));
  } catch {}
  // a recent answer stands in for the APIs; an old one could be staler than the build, so it's ignored
  if (cached?.data && Date.now() - cached.at < TTL) return apply(cached.data);
  // after the page has settled: this is never worth competing with the first frames
  const later = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
  later(async () => {
    const fresh = await fetchStats(data);
    apply(fresh);
    try {
      localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), data: fresh }));
    } catch {}
  });
}
