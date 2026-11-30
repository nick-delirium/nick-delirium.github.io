// The site's quoted numbers, formatted once. tools/stats.mjs refreshes the data nightly in CI;
// the build also writes these strings into every [data-stat] element of the HTML.
import data from "../data/stats.json" with { type: "json" };

const compact = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : n >= 1e3 ? Math.round(n / 1e3) + "k" : String(n));

export const stats = {
  rank: "#" + data.openreplay.rank,
  contributors: String(data.openreplay.total),
  commits: data.openreplay.commits.toLocaleString("en-US"),
  npm: compact(data.trackerMonthly),
  arctius: String(data.arctiusStars),
};
