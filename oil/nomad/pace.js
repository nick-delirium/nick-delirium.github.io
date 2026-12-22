/* How often a scene is drawn, and whether it is drawn at all.

   pacer(): pace(now) for every frame the browser offers gives 0: draw it, 1: leave it out, or, when frames keep coming
   late, how much of the picture to keep (0.6 to 0.9). 45 a second are drawn, not all there are: a frame then has 22 ms
   instead of 16, so that one that takes longer, or another program that wants the card, does not show.
   yields: this scene goes up with the page like a picture, so while the page moves it is enough to draw it half as often,
   and the card is free for the scroll.
   Not every late frame is the card's fault: to save energy browsers give 30 a second. So before anything is taken away,
   five frames go by undrawn: if they are late as well, drawing less would only spoil the picture */
/* when the page last moved */
let moved = -1e4; addEventListener("scroll", () => { moved = performance.now(); }, { passive: true });

export function pacer({ most = 24, fps = 45, yields = false } = {}) {
  let step = 1000 / fps, last = 0, due = 0, mean = 16, late = 0, test = 0, best = 99, given = false;
  return {
    /* follow: it has to keep to the scroll, so it is drawn every time */
    pace(now, count, follow) {
      const gap = now - last; last = now; step = (yields && now - moved < 140 ? 2 : 1) * 1000 / fps; if (gap > 400) { due = now + step; return 0; }
      if (gap < 20) given = false;
      if (test) { if (--test < 3) best = Math.min(best, gap); if (test) return 1; given = best > 24; late = 0; due = now + step; if (given) { mean = 16; return 0; } return Math.min(0.9, Math.max(0.6, Math.sqrt(19 / mean))); }
      mean += (gap - mean) * 0.08; late = count && !given && gap > 24 ? late + 1 : Math.max(0, late - 0.5);
      if (late > most) { test = 5; best = 99; return 1; }
      /* due moves on by whole steps, so three of four frames are drawn on a 60 Hz screen, and not every second one */
      if (!follow && now < due - 1.5) return 1; due = Math.max(due + step, now + step * 0.25); return 0;
    },
  };
}

/* awake.near: closer to the window than a twentieth of its height, so it gets ready; awake.seen: really in it.
   Anything further away is not drawn at all */
export function within(el, tell) {
  const awake = { near: false, seen: false };
  for (const [n, m] of [["near", "5% 0px"], ["seen", "0px"]]) new IntersectionObserver((e) => { const r = e[e.length - 1].intersectionRect, x = r.height > 0 && r.width > 0; if (awake[n] !== x) { awake[n] = x; tell && tell(awake, n); } }, { rootMargin: m, threshold: [0, 0.001, 0.01] }).observe(el);
  return awake;
}
