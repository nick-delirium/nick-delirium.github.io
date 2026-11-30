// "How the tracker works": the pipeline animation fills the screen behind the text, and the stage
// the reader is on opens up. Wide screens give it the space right of the text column; on phones it
// runs behind the cards.
import { Renderer } from "./engine/renderer.js";
import pipeline from "./scenes/pipeline.js";
import { refreshStats } from "./stats.js";

const $ = (s) => document.querySelector(s);
const flowEl = $("#flow");
const motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;
const renderer = new Renderer(flowEl.querySelector("canvas"), flowEl, { cjk: false });
renderer.transitions = false;
const wide = matchMedia("(min-width: 861px)");
// big cells on wide screens keep the stage details readable; phones need the columns
const res = () => (wide.matches ? "lo" : "hi");
renderer.setRes(res());
renderer.setOptions({ bloom: true, lens: false, motion });

function region() {
  if (!wide.matches) return [0.03, 0.97];
  const card = $(".tk-card").getBoundingClientRect();
  return [Math.min(0.6, (card.right + 32) / innerWidth), 0.985];
}

// the step crossing the middle of the screen picks the focus
const steps = [...document.querySelectorAll(".tk-step")];
const progress = $("#progress");
function spy() {
  const mid = innerHeight * 0.5;
  let focus = -1;
  for (const s of steps) {
    const r = s.getBoundingClientRect();
    if (r.top <= mid && r.bottom > mid) focus = +s.dataset.focus;
  }
  if (focus !== pipeline.focus) {
    pipeline.focus = focus;
    pipeline.regionY = regionY();
    // still mode: run the scene forward so the stage has finished opening, then draw once
    if (!motion) renderer.prewarm();
    renderer.kick(true);
  }
  for (const s of steps) s.classList.toggle("on", +s.dataset.focus === focus && s.getBoundingClientRect().top <= mid);
  const max = document.documentElement.scrollHeight - innerHeight;
  progress.style.width = (max > 0 ? (scrollY / max) * 100 : 0) + "%";
}
let queued = false;
addEventListener(
  "scroll",
  () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      spy();
    });
  },
  { passive: true }
);
// phones: the text card rests at the bottom of its step; the pipeline takes the space above it
function regionY() {
  if (wide.matches) return [0, 1];
  const step = steps.find((s) => +s.dataset.focus === pipeline.focus) || steps[0];
  const card = step.querySelector(".tk-card");
  const top = innerHeight * 0.97 - (card ? card.offsetHeight : 0) - 12;
  return [0, Math.min(0.62, Math.max(0.36, top / innerHeight))];
}
addEventListener("resize", () => {
  pipeline.region = region();
  pipeline.regionY = regionY();
  spy();
});
wide.addEventListener("change", () => renderer.setRes(res()));

const cs = getComputedStyle(document.documentElement);
const v = (n) => cs.getPropertyValue(n).trim();
function start() {
  pipeline.region = region();
  pipeline.regionY = regionY();
  renderer.setPalette({ bg: v("--bg"), fg: v("--ascii-fg"), main: v("--main"), alt: v("--alt"), hot: v("--hot"), white: v("--white") });
  renderer.setScene(pipeline);
  spy();
}
refreshStats();
// the glyph atlas needs the mono font, so wait for it (briefly)
Promise.race([document.fonts?.load('12px "JetBrains Mono"'), new Promise((r) => setTimeout(r, 1500))]).then(start, start);
