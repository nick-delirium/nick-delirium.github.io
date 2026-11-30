// 404: the koi pond from the first page, with the whole screen to itself, behind a kernel panic.
import { Renderer } from "./engine/renderer.js";
import fish from "./scenes/fish.js";

const pondEl = document.getElementById("pond");
const pond = new Renderer(pondEl.querySelector("canvas"), pondEl, { cjk: false });
pond.transitions = false;
pond.setRes(matchMedia("(max-width: 860px)").matches ? "pondS" : "pond");
pond.setOptions({ bloom: false, lens: false, motion: !matchMedia("(prefers-reduced-motion: reduce)").matches });
fish.open = true; // no text column to keep clear of

const cs = getComputedStyle(document.documentElement);
const v = (n) => cs.getPropertyValue(n).trim();
const start = () => {
  pond.setPalette({ bg: v("--bg"), fg: v("--ascii-fg"), main: v("--main"), alt: v("--alt"), hot: v("--hot"), white: v("--white") });
  pond.setScene(fish);
};
// the glyph atlas needs the mono font, so wait for it (briefly)
Promise.race([document.fonts?.load('12px "JetBrains Mono"'), new Promise((r) => setTimeout(r, 1500))]).then(start, start);

let path = location.pathname;
try {
  path = decodeURIComponent(path);
} catch {}
document.getElementById("panic-path").textContent = path;
