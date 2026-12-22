import { Renderer } from "./engine/renderer.js";
import { loadScene, SCENE_IDS } from "./scenes/index.js";
import { initTerminal } from "./terminal.js";
import { refreshStats } from "./stats.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const root = document.documentElement;
// the animation windows play through one of two screens, picked per visit: a worn tape or a glass tube
root.dataset.screen = Math.random() < 0.5 ? "crt" : "vhs";
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
// phones always get the full-background layout; the saved layout applies on wider screens
const mobileMQ = matchMedia("(max-width: 860px)");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;

/* ═════════════ settings ═════════════ */
export const THEMES = ["night-city", "neon-noir", "phosphor", "smog"];
export const LAYOUTS = ["split", "window", "bg"];
export const RESES = ["ultra", "hi", "med", "lo"];
const FX = ["crt", "bloom", "glitch", "lens", "motion"];
// v2: "ultra" became the default density, and touch devices skip the costly overlays by default
const SETTINGS_VERSION = 2;
const defaults = {
  theme: "night-city",
  layout: "split",
  res: "ultra",
  crt: finePointer,
  bloom: true,
  glitch: true,
  lens: true,
  motion: !reduced,
};
const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  },
};
const saved = store.get("nd.settings", {});
if (saved.v !== SETTINGS_VERSION) {
  // stored defaults from older versions would otherwise pin visitors to the old values
  delete saved.res;
  delete saved.crt;
}
// motion follows the OS setting until the visitor flips it themselves
if (!saved.motionSet) delete saved.motion;
const settings = { ...defaults, ...saved, v: SETTINGS_VERSION };
const query = new URLSearchParams(location.search);
for (const k of ["theme", "layout", "res"]) if (query.get(k)) settings[k] = query.get(k);

/* ═════════════ renderer ═════════════ */
const viz = $("#viz");
const hud = $(".viz-hud");
const hudTitle = $("#hud-title");
const hudStats = $("#hud-stats");
const vizName = $("#viz-name");
// scenes are named like files on the deck: ACCRETION_DISK.dat
const sceneFile = (sc) => sc.title + ".dat";
function showName(sc) {
  hudTitle.textContent = "◢ " + sceneFile(sc);
  vizName.textContent = sceneFile(sc);
}
const renderer = new Renderer($("#ascii"), $(".viz-stage"), {
  onStats: (s) => {
    const sc = renderer.scene;
    if (sc && vizName.textContent !== sceneFile(sc)) showName(sc);
    hudStats.textContent = `${s.fps} fps · ${s.cols}×${s.rows} · ${settings.res}${s.degraded ? " · eco" : ""}`;
  },
});

// The first page has no animation window: fish swim in a full-page pond behind it instead.
const pondEl = $("#pond");
const pond = new Renderer($("#pond canvas"), pondEl, { cjk: false });
pond.transitions = false;
// big cells for the pond, so the symbols the fish are made of stay readable
const pondRes = () => (mobileMQ.matches ? "pondS" : "pond");
pond.setRes(pondRes());
mobileMQ.addEventListener("change", () => pond.setRes(pondRes()));

function palette() {
  const cs = getComputedStyle(root);
  const v = (n) => cs.getPropertyValue(n).trim();
  return { bg: v("--bg"), fg: v("--ascii-fg"), main: v("--main"), alt: v("--alt"), hot: v("--hot"), white: v("--white") };
}

let applied = {}, appliedLayout = null;
mobileMQ.addEventListener("change", () => apply());
function apply() {
  if (!THEMES.includes(settings.theme)) settings.theme = defaults.theme;
  if (!LAYOUTS.includes(settings.layout)) settings.layout = defaults.layout;
  if (!RESES.includes(settings.res)) settings.res = defaults.res;

  const layout = mobileMQ.matches && !query.has("layout") ? "bg" : settings.layout;
  if (appliedLayout && appliedLayout !== layout) {
    viz.removeAttribute("style");
    viz.classList.remove("min", "max");
    renderer.paused = false;
  }
  appliedLayout = layout;
  root.dataset.theme = settings.theme;
  root.dataset.layout = layout;
  root.classList.toggle("no-crt", !settings.crt);
  root.classList.toggle("fx-glitch", settings.glitch && settings.motion);
  const tc = $('meta[name="theme-color"]');
  if (tc) tc.content = getComputedStyle(root).getPropertyValue("--bg").trim();

  if (applied.theme !== settings.theme) {
    renderer.setPalette(palette());
    pond.setPalette(palette());
  }
  if (applied.res !== settings.res) renderer.setRes(settings.res);
  renderer.setOptions({ bloom: settings.bloom, lens: settings.lens, motion: settings.motion });
  pond.setOptions({ bloom: false, lens: false, motion: settings.motion });
  for (const b of bands) {
    if (!b.r) continue;
    if (applied.theme !== settings.theme) b.r.setPalette(palette());
    b.r.setOptions({ bloom: settings.bloom, lens: false, motion: settings.motion });
  }

  const mark = (sel, key, val) =>
    $$(sel).forEach((b) => {
      const on = b.dataset[key] === val;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
    });
  mark("[data-set-theme]", "setTheme", settings.theme);
  mark("[data-set-layout]", "setLayout", layout);
  mark("[data-set-res]", "setRes", settings.res);
  $$("[data-set-fx]").forEach((i) => (i.checked = !!settings[i.dataset.setFx]));

  applied = { ...settings };
  store.set("nd.settings", settings);
}

export function setSetting(k, v) {
  settings[k] = v;
  if (k === "motion") settings.motionSet = true;
  apply();
}
matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", (e) => {
  if (settings.motionSet) return;
  settings.motion = !e.matches;
  apply();
});

/* ═════════════ experience slider ═════════════ */
// Pinned mode (desktop): the section is n screens tall; scroll position picks the role.
// Flow mode (small screens): buttons, rail, arrow keys and swipes switch roles in place.
function setupExperience() {
  const section = $("#experience");
  const slides = $$(".exp-slides > .job");
  const rail = $$(".exp-rail [data-go]");
  const prev = $('.exp-btn[data-step="-1"]');
  const next = $('.exp-btn[data-step="1"]');
  const counter = $("#exp-i");
  // the longest role needs about 730px: below that the slider flows instead of pinning
  const pinned = matchMedia("(min-width: 900px) and (min-height: 740px)");
  const n = slides.length;
  // one step of the pinned scroll: the pin is one (small) viewport tall, as in the CSS
  const pin = section.querySelector(".exp-pin");
  const step = () => pin.offsetHeight || innerHeight;
  let idx = -1;

  for (let i = 0; i < n; i++) {
    const m = document.createElement("i");
    m.className = i === 0 || i === n - 1 ? "exp-snap edge" : "exp-snap";
    m.style.setProperty("--i", i);
    section.appendChild(m);
  }

  const set = (i) => {
    i = clamp(i, 0, n - 1);
    if (i === idx) return;
    idx = i;
    slides.forEach((s, k) => {
      s.classList.toggle("on", k === i);
      s.classList.toggle("prev", k < i);
      s.inert = k !== i;
    });
    rail.forEach((b, k) => {
      b.classList.toggle("on", k === i);
      if (k === i) b.setAttribute("aria-current", "step");
      else b.removeAttribute("aria-current");
    });
    // phones: the rail is a row that scrolls sideways; bring the current role to its middle
    const bar = rail[i]?.closest(".exp-rail");
    if (bar && bar.scrollWidth > bar.clientWidth) {
      const br = rail[i].getBoundingClientRect(), r = bar.getBoundingClientRect();
      bar.scrollTo({ left: bar.scrollLeft + br.left - r.left - (r.width - br.width) / 2, behavior: settings.motion ? "smooth" : "auto" });
    }
    counter.textContent = String(i + 1).padStart(2, "0");
    prev.disabled = i === 0;
    next.disabled = i === n - 1;
    clearInterval(miniTimer);
    if (i === earlierIdx && settings.motion) miniTimer = setInterval(() => !hoverScene && showMini((miniI + 1) % minis.length), 5200);
  };
  // the "earlier" step holds four short roles: while it's showing, it walks through their scenes
  const minis = $$(".job-earlier .mini");
  const earlierIdx = slides.findIndex((s) => s.classList.contains("job-earlier"));
  let miniI = 0, miniTimer = 0;
  function showMini(k) {
    miniI = k;
    minis.forEach((m, j) => m.classList.toggle("on", j === k));
    slides[earlierIdx].dataset.scene = minis[k].dataset.scene;
    queueSpy();
  }
  minis.forEach((m, k) => m.addEventListener("pointerenter", () => showMini(k)));
  if (minis.length) minis[0].classList.add("on");
  const go = (i) => {
    i = clamp(i, 0, n - 1);
    if (pinned.matches) {
      const top = section.getBoundingClientRect().top + scrollY + i * step();
      suppress(1200);
      scrollTo({ top, behavior: settings.motion ? "smooth" : "auto" });
    } else {
      set(i);
      spy();
    }
  };
  // Rubber edges: a fast scroll that would carry past the first or last role is caught there,
  // and leftover momentum in that direction is swallowed for a fixed, short moment.
  // Slow scrolls, fresh gestures from an edge and in-page navigation pass through untouched.
  let prevY = scrollY, prevT = performance.now(), vel = 0, quietUntil = 0, startY = scrollY;
  let holdUntil = 0, holdCap = 0, holdDir = 0, holdEdge = 0;
  // the hold lives while momentum keeps arriving, ends 160ms after it stops, never beyond 900ms
  const extendHold = (now) => (holdUntil = Math.min(holdCap, Math.max(holdUntil, now + 160)));
  const suppress = (ms) => (quietUntil = performance.now() + ms);
  const rubber = () => {
    const now = performance.now();
    const y = scrollY;
    const dt = now - prevT;
    if (dt > 160) startY = prevY; // first scroll after a pause: a new movement starts here
    vel = 0.5 * vel + 0.5 * ((y - prevY) / Math.max(1, dt));
    const streaming = dt < 100; // continuous scrolling, not a jump (hash nav, scroll restore)
    const top = section.getBoundingClientRect().top + y;
    if (now < holdUntil && (y - holdEdge) * holdDir > 2) {
      // input that doesn't arrive as wheel events (touch fling) is held at the edge too
      extendHold(now);
      scrollTo({ top: holdEdge, behavior: "instant" });
      prevY = holdEdge;
      prevT = now;
      return;
    }
    if (now > quietUntil) {
      const tol = innerHeight * 0.2;
      for (const edge of [top, top + (n - 1) * step()]) {
        const down = prevY < edge - 4 && y > edge + 4;
        const up = prevY > edge + 4 && y < edge - 4;
        // a movement that began at this edge is a deliberate exit: let it through
        if ((down || up) && streaming && Math.abs(vel) > 0.9 && Math.abs(startY - edge) > tol) {
          scrollTo({ top: edge, behavior: "instant" });
          holdCap = now + 900;
          holdUntil = now + 250;
          catchWheel();
          holdDir = down ? 1 : -1;
          holdEdge = edge;
          prevY = edge;
          prevT = now;
          vel = 0;
          return;
        }
      }
    }
    prevY = y;
    prevT = now;
  };
  // a non-passive wheel listener makes every wheel event wait on the main thread, so it only exists during a hold
  const onWheel = (e) => {
    const now = performance.now();
    if (now < holdUntil && Math.sign(e.deltaY) === holdDir) {
      e.preventDefault();
      extendHold(now);
    }
  };
  let wheelTimer = 0;
  function catchWheel() {
    clearTimeout(wheelTimer);
    addEventListener("wheel", onWheel, { passive: false });
    wheelTimer = setTimeout(() => removeEventListener("wheel", onWheel), 950);
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest('a[href^="#"]')) suppress(1600);
  });
  // keyboard scrolling and focus moves are deliberate: never catch them at the edges
  const NAV_KEYS = new Set(["Home", "End", "PageUp", "PageDown", " ", "ArrowUp", "ArrowDown", "Tab"]);
  addEventListener("keydown", (e) => NAV_KEYS.has(e.key) && suppress(1600));
  document.addEventListener("focusin", () => suppress(1200));
  const sync = () => {
    if (!pinned.matches) return void root.classList.remove("snap-steps");
    rubber();
    const r = section.getBoundingClientRect();
    // inside the slider every scroll lands on a role; elsewhere the page scrolls freely
    root.classList.toggle("snap-steps", r.top <= 1 && r.bottom >= innerHeight - 1);
    set(Math.round(clamp(-r.top / step(), 0, n - 1)));
  };
  const inView = () => {
    const r = section.getBoundingClientRect();
    return r.top < innerHeight * 0.5 && r.bottom > innerHeight * 0.5;
  };

  rail.forEach((b) => b.addEventListener("click", () => go(+b.dataset.go)));
  $$(".exp-slides [data-go]").forEach((b) => b.addEventListener("click", () => go(+b.dataset.go)));
  $("#exp-n").textContent = String(n).padStart(2, "0");
  prev.addEventListener("click", () => go(idx - 1));
  next.addEventListener("click", () => go(idx + 1));
  addEventListener("keydown", (e) => {
    // with a modifier the arrows are the browser's (back, forward)
    if (e.altKey || e.metaKey || e.ctrlKey || e.target.closest("input, textarea") || !inView()) return;
    if (e.key === "ArrowRight") go(idx + 1);
    else if (e.key === "ArrowLeft") go(idx - 1);
    else return;
    e.preventDefault();
  });
  let sx = null;
  const stage = $(".exp-slides");
  stage.addEventListener("pointerdown", (e) => (sx = e.pointerType === "mouse" ? null : e.clientX));
  stage.addEventListener("pointerup", (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx;
    sx = null;
    if (Math.abs(dx) > 50) go(idx + (dx < 0 ? 1 : -1));
  });

  set(0);
  return { section, sync, suppress, scene: () => slides[idx].dataset.scene };
}
const exp = setupExperience();

/* ═════════════ scenes: scroll-spy, hover, pin ═════════════ */
let spyScene = $("main > section")?.dataset.scene, hoverScene = null, pinScene = null, currentId = null;

// scenes shared with another page get set up for the animation window here: the tracker diagram
// runs its end-to-end loop, in cells big enough to read its labels
const WINDOW_SETUP = { pipeline: { focus: 8, res: "med" } };

async function show(id) {
  if (!id || id === currentId) return;
  currentId = id;
  const scene = await loadScene(id);
  if (currentId !== id || !scene) return;
  Object.assign(scene, WINDOW_SETUP[id]);
  renderer.setScene(scene);
  showName(scene);
  hud.classList.remove("switch");
  void hud.offsetWidth;
  hud.classList.add("switch");
}
const resolveScene = () => show(pinScene || hoverScene || spyScene);

export function pin(id) {
  pinScene = id && SCENE_IDS.includes(id) ? id : null;
  updateHero();
  resolveScene();
  return pinScene;
}

// on touch screens cards and hobby rows drive the scene as they scroll past; single book titles are too small to
const spyEls = $$("[data-scene]").filter(
  (el) => !el.closest(".exp-slides") && !el.matches(".hb-t") && (!finePointer || !el.hasAttribute("data-scene-hover"))
);
const sections = $$("main > section");
const navLinks = new Map($$("[data-nav]").map((a) => [a.dataset.nav, a]));
const progress = $("#progress");
let lastOn = null, lastNav = null;

// The focus line sits 42% down the part of the screen the text lives in. On phones the animation band
// covers the top of the viewport, so the line starts below it.
function focusLine() {
  const v = viz.getBoundingClientRect();
  const top = v.width >= innerWidth * 0.9 && v.top < innerHeight * 0.3 && v.bottom < innerHeight * 0.7 ? v.bottom : 0;
  return top + (innerHeight - top) * 0.42;
}
let spyTimer = 0;
function setSpyScene(id) {
  if (id === spyScene) return clearTimeout(spyTimer);
  // touch scrolling sweeps past many cards: only switch once one has settled under the line
  clearTimeout(spyTimer);
  const apply = () => {
    spyScene = id;
    resolveScene();
  };
  if (finePointer) apply();
  else spyTimer = setTimeout(apply, 220);
}

/* ═════════════ interludes: full-width bands between sections ═════════════ */
// Each band gets its own renderer, created the first time it comes near; it pauses itself offscreen.
const bands = $$(".interlude").map((el) => ({ el, id: el.dataset.band, r: null }));
function startBand(b) {
  if (!b || b.r) return;
  b.r = new Renderer(b.el.querySelector("canvas"), b.el.querySelector(".band-stage"), { cjk: false });
  b.r.setRes(mobileMQ.matches ? "hi" : "med");
  b.r.setOptions({ bloom: settings.bloom, lens: false, motion: settings.motion });
  b.r.setPalette(palette());
  b.r.paused = b.hold;
  loadScene(b.id).then((sc) => {
    if (!sc) return;
    sc.scroll = scrollY;
    b.r.setScene(sc);
    // held until it is properly on screen: show its opening frame meanwhile
    if (b.r.paused) sc.frame(b.r.field, 0.02, 0.02, b.r.S(), b.r.input), (b.r.sceneT = 1), b.r.kick(true);
  });
}
const bandIO = new IntersectionObserver(
  (entries) => {
    for (const e of entries) if (e.isIntersecting) startBand(bands.find((b) => b.el === e.target));
  },
  { rootMargin: "100% 0px" }
);
bands.forEach((b) => bandIO.observe(b.el));
// a band holds its first frame until about half of it is on screen, so its animation starts where it can be seen
const bandPlayIO = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      const b = bands.find((x) => x.el === e.target);
      b.hold = e.intersectionRatio < 0.45;
      if (b.r?.scene) b.r.scene.resync = true;
      if (b.r) (b.r.paused = b.hold), b.r.kick(true);
    }
  },
  { threshold: [0, 0.45] }
);
bands.forEach((b) => ((b.hold = true), bandPlayIO.observe(b.el)));
// bands run edge to edge: they step out of the content column, whichever layout it is in
const bandLeft = () => root.style.setProperty("--content-left", $("#content").getBoundingClientRect().left + "px");
addEventListener("resize", bandLeft);

/* ═════════════ first page: pond ↔ animation window ═════════════ */
// While the first page fills the screen the window stays hidden and the pond runs. Scrolling past
// ~45% of it opens the window and sends the fish off-screen; the pond stops once they're gone.
// The last page is empty too, and the fish swim back in there with the whole screen to themselves.
const endPage = $("#end");
let heroMode = null, endMode = null, bandMode = null, fishScene = null, heroTop = 0;
function updateHero() {
  const inHero = !pinScene && sections[0].getBoundingClientRect().bottom > innerHeight * 0.55;
  const atEnd = !pinScene && endPage.getBoundingClientRect().top < innerHeight * 0.5;
  // a band filling most of the screen sends the animation window away, like the first page does
  const inBand = !pinScene && bands.some((b) => {
    const r = b.el.getBoundingClientRect();
    return Math.min(r.bottom, innerHeight) - Math.max(r.top, 0) > innerHeight * 0.45;
  });
  if (inBand !== bandMode) {
    bandMode = inBand;
    root.classList.toggle("band-mode", inBand);
    renderer.suspended = heroMode || endMode || inBand;
    renderer.kick(true);
  }
  for (const b of bands) if (b.r?.scene) b.r.scene.scroll = scrollY;
  if (inHero === heroMode && atEnd === endMode) return;
  heroMode = inHero;
  endMode = atEnd;
  const pondOn = inHero || atEnd;
  root.classList.toggle("hero-mode", inHero);
  root.classList.toggle("end-mode", atEnd);
  renderer.suspended = pondOn || bandMode;
  renderer.kick(true);
  if (!fishScene) return;
  fishScene.flee = !pondOn;
  fishScene.open = atEnd; // no text on the last page: the whole screen is water
  if (!pondOn && !settings.motion) {
    // nothing animates, so the fish can't swim off: just fade the pond
    pondEl.classList.add("gone");
    pond.suspended = true;
  }
  if (pondOn) {
    pondEl.classList.remove("gone");
    pond.suspended = false;
    pond.kick();
  }
}
loadScene("fish").then((scene) => {
  fishScene = scene;
  scene.top = heroTop;
  scene.onGone = () => {
    if (heroMode || endMode) return;
    pondEl.classList.add("gone");
    pond.suspended = true;
  };
  pond.setScene(scene);
  heroMode = endMode = null;
  updateHero();
  if (!heroMode && !endMode) {
    // landed mid-page (reload, deep link): no fish to chase away
    pondEl.classList.add("gone");
    pond.suspended = true;
  }
});

function spy() {
  exp.sync();
  updateHero();
  const fy = focusLine();
  let best = null, bestH = Infinity;
  for (const el of spyEls) {
    const r = el.getBoundingClientRect();
    if (r.top <= fy && r.bottom >= fy && r.height < bestH) {
      best = el;
      bestH = r.height;
    }
  }
  let sec = sections[0];
  for (const s of sections) if (s.getBoundingClientRect().top <= fy) sec = s;
  if (!best) best = sec; // nothing under the line yet (e.g. above the first section): use the nearest one
  setSpyScene(best === exp.section ? exp.scene() : best.dataset.scene);
  if (best !== lastOn) {
    lastOn?.classList.remove("on");
    if (best.matches(".card, .entry, .hobbies li")) best.classList.add("on");
    lastOn = best;
  }
  const link = navLinks.get(sec.id) ?? (sec === endPage ? navLinks.get("contact") : null);
  if (link !== lastNav) {
    lastNav?.classList.remove("on");
    link?.classList.add("on");
    lastNav = link;
  }
  const max = document.documentElement.scrollHeight - innerHeight;
  progress.style.width = (max > 0 ? (scrollY / max) * 100 : 0) + "%";
  resolveScene();
}
let spyQueued = false;
const queueSpy = () => {
  if (spyQueued) return;
  spyQueued = true;
  requestAnimationFrame(() => {
    spyQueued = false;
    spy();
  });
};
addEventListener("scroll", queueSpy, { passive: true });
addEventListener("resize", queueSpy);

let hoverTimer = 0, hoverEl = null;
// Hover targets can nest (a title inside a hobby row): leaving the inner one falls back to the outer.
function hoverTo(el, delay) {
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => {
    hoverEl?.classList.remove("on");
    hoverEl = el;
    el?.classList.add("on");
    hoverScene = el ? el.dataset.scene : null;
    resolveScene();
  }, delay);
}
for (const el of $$("[data-scene-hover]")) {
  const leave = (e) => {
    const outer = e.relatedTarget?.closest?.("[data-scene-hover]");
    hoverTo(outer && outer !== el ? outer : null, outer ? 120 : 380);
  };
  el.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && hoverTo(el, 120));
  el.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && leave(e));
  // only when the keyboard brought the focus: a tap focuses the row too, and would hold its scene for good
  el.addEventListener("focusin", (e) => e.target.matches(":focus-visible") && e.target.closest("[data-scene-hover]") === el && hoverTo(el, 120));
  el.addEventListener("focusout", leave);
}

/* ═════════════ settings panel ═════════════ */
const sys = $("#sys");
const sysBtn = $("#btn-sys");
let sysReturn = null;
function toggleSys(open = sys.hidden) {
  if (open === !sys.hidden) return;
  sys.hidden = !open;
  sysBtn?.setAttribute("aria-expanded", String(open));
  if (open) {
    sysReturn = document.activeElement;
    setTimeout(() => sys.querySelector("button.on, button")?.focus(), 30);
  } else if (sys.contains(document.activeElement)) {
    (sysReturn?.isConnected ? sysReturn : $("#btn-term"))?.focus();
  }
}
sysBtn?.addEventListener("click", () => toggleSys());
$(".sys-x").addEventListener("click", () => toggleSys(false));
document.addEventListener("pointerdown", (e) => {
  if (!sys.hidden && !sys.contains(e.target) && !e.target.closest("#term")) toggleSys(false);
});
sys.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.setTheme) setSetting("theme", b.dataset.setTheme);
  if (b.dataset.setLayout) setSetting("layout", b.dataset.setLayout);
  if (b.dataset.setRes) setSetting("res", b.dataset.setRes);
});
sys.addEventListener("change", (e) => {
  const k = e.target.dataset.setFx;
  if (k) setSetting(k, e.target.checked);
});
$("#btn-reboot").addEventListener("click", () => {
  toggleSys(false);
  boot(true);
});

/* ═════════════ window layout: drag, min, max ═════════════ */
const bar = $(".viz-bar");
bar.addEventListener("pointerdown", (e) => {
  if (root.dataset.layout !== "window" || e.target.closest("button") || viz.classList.contains("max")) return;
  const r = viz.getBoundingClientRect();
  const ox = e.clientX - r.left, oy = e.clientY - r.top;
  bar.setPointerCapture(e.pointerId);
  const move = (ev) => {
    viz.style.left = clamp(ev.clientX - ox, 0, innerWidth - 120) + "px";
    viz.style.top = clamp(ev.clientY - oy, 52, innerHeight - 30) + "px";
    viz.style.right = "auto";
    viz.style.bottom = "auto";
  };
  const up = () => {
    bar.removeEventListener("pointermove", move);
    bar.removeEventListener("pointerup", up);
  };
  bar.addEventListener("pointermove", move);
  bar.addEventListener("pointerup", up);
});
$$("[data-viz]").forEach((b) =>
  b.addEventListener("click", () => {
    const k = b.dataset.viz;
    viz.classList.toggle(k);
    viz.classList.remove(k === "min" ? "max" : "min");
    renderer.paused = viz.classList.contains("min");
    renderer.kick(true);
  })
);

/* ═════════════ boot sequence ═════════════ */
async function boot(force = false) {
  if (!force && (reduced || store.get("nd.booted", false) || query.has("noboot") || query.has("scene"))) return;
  const el = $("#boot");
  const log = $(".boot-log");
  const barEl = $(".boot-bar i");
  log.innerHTML = "";
  barEl.style.width = "0";
  el.classList.remove("off");
  el.classList.add("on");
  let skip = false;
  const onSkip = () => (skip = true);
  addEventListener("keydown", onSkip, { once: true });
  addEventListener("pointerdown", onSkip, { once: true });
  const id = Math.floor(Math.random() * 0xffff).toString(16).padStart(4, "0");
  const years = Math.floor((Date.now() - new Date(2018, 0, 1)) / (365.25 * 864e5));
  const lines = [
    [`DELIRIUM BIOS v${years}.${new Date().getFullYear() % 100} · (c) 2018–${new Date().getFullYear()} delirium`, "hl", 220],
    ["CPU0: human.cortex @ calm MHz ............... <span class=ok>[ OK ]</span>", "", 110],
    [`MEM : ${years} yrs production frontend ${".".repeat(Math.max(3, 15 - String(years).length))} <span class=ok>[ OK ]</span>`, "", 110],
    [`probing /dev/openreplay ...................... <span class=ok>[ OK ]</span>`, "", 140],
    ["loading tracker.core  (worker · gzip · v19) .. <span class=ok>[ OK ]</span>", "", 120],
    ["loading player.core   (shallow · fast) ....... <span class=ok>[ OK ]</span>", "", 120],
    ["mounting /mnt/side-quests .................... <span class=ok>[ OK ]</span> dolly · aurora · arctius", "", 120],
    ["building glyph atlas ......................... <span class=ok>[ OK ]</span>", "", 110],
    ["checking coffee levels ....................... <span class=warn>[WARN]</span> low", "", 160],
    [`starting session as visitor_0x${id}`, "", 200],
    ["ACCESS GRANTED", "hl", 360],
  ];
  for (let i = 0; i < lines.length && !skip; i++) {
    let [txt, cls, ms] = lines[i];
    if (innerWidth < 640) txt = txt.replace(/ \.{3,} /, " · ");
    log.insertAdjacentHTML("beforeend", `<div class="${cls}">${txt}</div>`);
    barEl.style.width = ((i + 1) / lines.length) * 100 + "%";
    await sleep(ms);
  }
  removeEventListener("keydown", onSkip);
  removeEventListener("pointerdown", onSkip);
  el.classList.add("off");
  await sleep(480);
  el.classList.remove("on", "off");
  store.set("nd.booted", true);
}

/* ═════════════ text fx ═════════════ */
const SCRAMBLE = "!<>-_\\/[]{}=+*^?#░▒▓";
function scramble(el) {
  const final = el.dataset.text || el.textContent;
  let frame = 0;
  const total = 16;
  const tick = () => {
    const n = (frame / total) * final.length;
    el.textContent = Array.from(final, (c, i) => (c === " " || i < n ? c : SCRAMBLE[(Math.random() * SCRAMBLE.length) | 0])).join("");
    if (frame++ < total) requestAnimationFrame(tick);
    else el.textContent = final;
  };
  tick();
}

// The one authored motion moment outside the ASCII viewport: each section title decodes once,
// the first time it scrolls into view. Content itself is never hidden.
function setupTitleDecode() {
  if (!settings.motion || !settings.glitch) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        scramble(e.target);
      }
    },
    { rootMargin: "0px 0px -15% 0px" }
  );
  $$(".sec-title").forEach((el) => io.observe(el));
}

// Dither: text is tied to the scroll. A block breaks up into an ordered-dither pattern as it leaves the
// window and forms again as it comes in, so there is nothing to wait for: what sits in the reading
// area is always whole. Headings also dither briefly on hover (CSS). The frames are 4×4 Bayer tiles
// at rising density.
function setupDither() {
  if (!settings.motion) return;
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const c = document.createElement("canvas");
  c.width = c.height = 12;
  const x = c.getContext("2d");
  for (let k = 1; k <= 7; k++) {
    x.clearRect(0, 0, 12, 12);
    for (let i = 0; i < 16; i++) if (BAYER[i] < k * 2) x.fillRect((i % 4) * 3, ((i / 4) | 0) * 3, 3, 3);
    root.style.setProperty("--dz" + k, `url(${c.toDataURL()})`);
  }
  root.classList.add("dz-on");
  // blocks: each section's direct children; a tall one (a grid, a list) goes by its own children
  const blocks = [];
  for (const el of $$("main .page-inner > *")) {
    const kids = [...el.children];
    if (el.offsetHeight > innerHeight * 0.45 && kids.length > 1 && !el.closest(".exp")) blocks.push(...kids);
    else blocks.push(el);
  }
  const level = new Map();
  const pin = $(".exp-pin");
  const update = () => {
    const vh = innerHeight, top = parseFloat(getComputedStyle(root).getPropertyValue("--top")) || 0;
    const max = root.scrollHeight - vh;
    // the zones where text is in pieces: a strip at the bottom edge and one under the top bar.
    // They close at the ends of the page, where nothing can be scrolled further into view.
    const zb = Math.min(vh * 0.25, Math.max(0, max - scrollY)), zt = Math.min(vh * 0.16, scrollY);
    // The pinned section stands still while its roles change, partly inside both strips. Its blocks go by how far the
    // section is from standing still, so they are whole the moment it stops.
    const stuck = pin && getComputedStyle(pin).position === "sticky";
    const sec = stuck ? pin.parentElement.getBoundingClientRect() : null;
    const coming = stuck ? Math.max(0, sec.top) : 0, going = stuck ? Math.max(0, vh - sec.bottom) : 0;
    for (const el of blocks) {
      const r = el.getBoundingClientRect(), pinned = stuck && pin.contains(el);
      let k = 8;
      if (r.bottom > -40 && r.top < vh + 40) {
        const zbHere = pinned ? Math.min(zb, vh - (r.top - coming)) : zb, ztHere = pinned ? Math.min(zt, r.bottom + going - top) : zt;
        const a = zbHere > 1 ? (vh - r.top) / zbHere : 1, b = ztHere > 1 ? (r.bottom - top) / ztHere : 1;
        k = Math.max(1, Math.min(8, Math.ceil(Math.min(a, b) * 8)));
      }
      if (level.get(el) === k) continue;
      level.set(el, k);
      el.style.webkitMaskImage = el.style.maskImage = k >= 8 ? "" : `var(--dz${k})`;
    }
  };
  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => ((queued = false), update()));
  };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  update();
}

/* ═════════════ misc ═════════════ */
const toastEl = $("#toast");
let toastTimer = 0;
export function toast(html, ms = 3600) {
  toastEl.innerHTML = html;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastEl.hidden = true), ms);
}

function fillDynamic() {
  const now = new Date();
  $("#year").textContent = now.getFullYear();
  for (const el of $$(".js-mail")) el.href = `mailto:${el.dataset.u}@${el.dataset.d}`;
  // from the page's two halves, never as one literal: the bundler would fold it into a plain address
  const { u, d } = $(".js-mail").dataset, addr = `${u}@${d}`;
  for (const el of $$(".js-mail-text")) el.textContent = addr;
  // for visitors on webmail, where mailto: opens nothing
  for (const b of $$(".js-copy-mail"))
    b.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(addr);
        toast(`◢ copied <b>${addr}</b>`);
      } catch {
        toast(`◢ <b>${addr}</b>`);
      }
    });
}

// The pond only reaches full strength right of the hero text, so the fish never swim across the copy.
function heroClear() {
  // measure the text itself, not the block boxes: those span the whole column
  const range = document.createRange();
  let right = 0;
  for (const el of $(".hero .page-inner").children) {
    if (!el.offsetParent) continue;
    range.selectNodeContents(el);
    right = Math.max(right, range.getBoundingClientRect().right);
  }
  root.style.setProperty("--hero-clear", Math.round(right) + "px");
  const facts = $(".hero .facts");
  heroTop = mobileMQ.matches && facts ? (facts.getBoundingClientRect().bottom + scrollY) / innerHeight : 0;
  if (fishScene) fishScene.top = heroTop;
}
addEventListener("resize", heroClear);

// Below 980px the section links fold into a menu behind the "index" button.
const topbar = $(".topbar");
const navBtn = $("#btn-nav");
function toggleNav(open = !topbar.classList.contains("nav-open")) {
  topbar.classList.toggle("nav-open", open);
  navBtn.setAttribute("aria-expanded", String(open));
}
navBtn.addEventListener("click", () => toggleNav());
$(".nav").addEventListener("click", (e) => e.target.closest("a") && toggleNav(false));
document.addEventListener("pointerdown", (e) => !topbar.contains(e.target) && toggleNav(false));


/* ═════════════ terminal + keys ═════════════ */
/* ═════════════ sensor bleed ═════════════ */
// About once a minute the "camera sensor" leaks for a few seconds: bright ASCII cells smear down
// their columns (both the animation window and the pond) and the visible titles split their colours.
let bleedTimer = 0;
function scheduleBleed(first = false) {
  clearTimeout(bleedTimer);
  bleedTimer = setTimeout(() => sensorBleed(), first ? 18000 + Math.random() * 12000 : 45000 + Math.random() * 30000);
}
function sensorBleed(force = false) {
  const ok = settings.glitch && settings.motion && !document.hidden;
  if (ok || force) {
    const ms = 2000 + Math.random() * 1500;
    renderer.glitch(ms);
    pond.glitch(ms);
    root.classList.remove("bleeding");
    void root.offsetWidth;
    root.classList.add("bleeding");
    setTimeout(() => root.classList.remove("bleeding"), ms);
  }
  scheduleBleed();
}

const term = initTerminal({
  settings,
  bleed: () => sensorBleed(true),
  openSys: () => toggleSys(true),
  navigate: (id) => {
    exp.suppress(1600);
    document.getElementById(id)?.scrollIntoView({ behavior: settings.motion ? "smooth" : "auto" });
  },
  setSetting,
  pin,
  sceneIds: SCENE_IDS,
  toast,
  boot: () => boot(true),
  themes: THEMES,
  layouts: LAYOUTS,
  reses: RESES,
  fx: FX,
});
for (const id of ["#btn-term", "#btn-term2", "#btn-term3"]) $(id)?.addEventListener("click", () => term.toggle(true));

addEventListener("keydown", (e) => {
  const typing = e.target.closest("input, textarea, [contenteditable]");
  if (e.key === "`" || (e.key === "~" && !typing)) {
    e.preventDefault();
    term.toggle();
    return;
  }
  if (e.key === "Escape") {
    term.toggle(false);
    toggleSys(false);
    if (topbar.classList.contains("nav-open")) {
      toggleNav(false);
      navBtn.focus();
    }
    return;
  }
  if (typing || e.metaKey || e.ctrlKey || e.altKey || sys.hidden) return;
  if (e.key === "t") setSetting("theme", THEMES[(THEMES.indexOf(settings.theme) + 1) % THEMES.length]);
  if (e.key === "l") setSetting("layout", LAYOUTS[(LAYOUTS.indexOf(settings.layout) + 1) % LAYOUTS.length]);
});

/* ═════════════ start ═════════════ */
fillDynamic();
refreshStats();
apply();
spy();
if (query.get("scene")) pin(query.get("scene"));
const fontsReady = Promise.race([
  Promise.all([document.fonts?.load('12px "JetBrains Mono"'), document.fonts?.load('700 16px "Noto Sans JP"', "ラ")]),
  sleep(2200),
]);
heroClear();
bandLeft();
fontsReady.then(() => {
  renderer.setPalette(palette());
  pond.setPalette(palette());
  heroClear();
});
await boot();
setupTitleDecode();
setupDither();
scheduleBleed(true);
if (!store.get("nd.seen", false)) {
  store.set("nd.seen", true);
  if (finePointer) setTimeout(() => toast("◢ press <b>`</b> for a terminal &nbsp;·&nbsp; try <b>sys</b> or <b>help</b>", 6000), 900);
}
