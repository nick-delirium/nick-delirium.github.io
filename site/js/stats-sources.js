// Where the quoted numbers come from: GitHub (OpenReplay contributor rank and commits, Arctius
// stars) and npm (monthly tracker downloads). Shared by tools/stats.mjs at build time and by the
// page, which refreshes them in the visitor's browser. Both APIs belong to GitHub, which already
// serves the site, so the refresh brings in no new third party.
const ME = "nick-delirium";

async function json(url, headers) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return [await res.json(), res];
}

const SOURCES = {
  openreplay: [
    async (headers) => {
      const users = [];
      let url = "https://api.github.com/repos/openreplay/openreplay/contributors?per_page=100";
      while (url) {
        const [page, res] = await json(url, headers);
        users.push(...page.filter((u) => u.type === "User"));
        url = /<([^>]+)>;\s*rel="next"/.exec(res.headers.get("link") || "")?.[1];
      }
      const i = users.findIndex((u) => u.login === ME);
      if (i < 0) throw new Error(`${ME} not among contributors`);
      return { rank: i + 1, total: users.length, commits: users[i].contributions };
    },
    (v) => v.rank >= 1 && v.total >= 10 && v.commits > 1000,
  ],
  trackerMonthly: [
    async (headers) => (await json("https://api.npmjs.org/downloads/point/last-month/@openreplay/tracker", headers))[0].downloads,
    (v) => v > 100_000,
  ],
  openreplayStars: [
    async (headers) => (await json("https://api.github.com/repos/openreplay/openreplay", headers))[0].stargazers_count,
    (v) => v > 1000,
  ],
  arctiusStars: [
    async (headers) => (await json("https://api.github.com/repos/nick-delirium/lemmy-fennec", headers))[0].stargazers_count,
    (v) => v >= 1,
  ],
};

/** fresh numbers on top of `prev`; a failed or implausible source keeps its previous value */
export async function fetchStats(prev, { headers = {}, onError } = {}) {
  const next = { ...prev };
  await Promise.all(
    Object.entries(SOURCES).map(async ([key, [get, plausible]]) => {
      try {
        const v = await get(headers);
        if (!plausible(v)) throw new Error(`implausible value ${JSON.stringify(v)}`);
        next[key] = v;
      } catch (e) {
        onError?.(key, e);
      }
    })
  );
  return next;
}
