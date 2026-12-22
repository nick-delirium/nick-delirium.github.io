import { sand, doorway } from "./ridge/sand.js";
import { hall as build } from "./hall/hall.js";
import { wall as face } from "./wall/wall.js";
const root = document.documentElement, $ = (s) => document.querySelector(s), query = new URLSearchParams(location.search), dusk = () => root.dataset.light === "dusk";
const clamp = (x) => Math.min(1, Math.max(0, x)), ease = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ── the words follow the picture, not a clock of their own ──
   Dark on the pale desert, light once the dusk is dark; dark again against the light in the doorway, light in the hall */
const INK = [[43, 35, 27], [236, 226, 211]], PAPER = [[226, 221, 212], [17, 15, 15]], BELOW = [[42, 37, 31], [21, 14, 13]];
let stone = null, k = +dusk(), near = 0, seen = 0, inside = false, hall = null;
function ink() {
  const m = (p, t) => `rgb(${p[0].map((x, i) => Math.round(x + (p[1][i] - x) * t)).join(" ")})`, out = clamp((k - 0.745) / 0.055) * (1 - ease(0.785, 0.815, near));
  root.style.setProperty("--over", m(INK, inside ? ease(3.6, 6.4, seen) : out)); root.style.setProperty("--paper", m(PAPER, ease(0.5, 1, k))); root.style.setProperty("--below", m(BELOW, ease(0.1, 0.9, k))); stone && stone.light(k);
}

/* ── the desert ── */
const button = $(".light"), hero = sand($("#dunes"), { onlight: (x) => { k = x; ink(); }, light: k, time: +query.get("t") || 40, seed: +query.get("seed") || 0 });
if (!hero) $("#dunes").remove();
function setLight(l) {
  root.dataset.light = l; const x = +(l === "dusk"); button.setAttribute("aria-checked", l === "dusk"); hero && hero.light(x); hall && hall.light(x);
  if (made) { form.light.value = x; made.light(x); } end && end.light(x);
}
button.addEventListener("click", () => setLight(dusk() ? "day" : "dusk"));

/* ── across it, through the slot, into the hall. Only one of the two is ever drawn ── */
const narrow = matchMedia("(max-width: 1180px)"), walk = $(".walk"), stage = $(".screen"), room = $(".inside"), words = $(".words"), fall = $(".fall"), back = $("header a"), TRAVEL = 1.3;
function ready() {          /* the hall is put together while the visitor is still outside */
  if (hall || !hero) return;
  hall = build($("#hall"), { light: k, asleep: true, most: 3.4e6, paper: doorway, glare: 2.4, onlight: (x) => { if (inside) { k = x; ink(); } }, onseen: (x) => { seen = x; if (inside) { room.classList.add("on"); hero.pause(true); ink(); } } });
  if (!hall) { walk.classList.add("one"); return; }
  let primed = false; const early = setInterval(() => { if (inside || calm || hall.state().warmed) clearInterval(early); else if (!primed) primed = hall.prime(); else if (hero.state().seen >= 12) hall.warm(true); }, 250);
}
function go(on) {
  inside = on; stage.classList.toggle("leaving", !on);
  if (on) { seen = 0; hall.at(k); hall.light(+dusk()); hall.reveal(); hall.wake(true); }
  else { hero.at(k); hero.light(+dusk()); hero.pause(false); room.classList.remove("on"); setTimeout(() => { if (!inside) hall.wake(false); }, 520); ink(); }
}
function step() {
  const gone = -walk.getBoundingClientRect().top / stage.offsetHeight; near = clamp(gone / TRAVEL);
  /* the wall dims a little under the words; the floor goes dark only on the way out, so that the page can go on from it */
  const end = (narrow.matches ? 2.62 : walk.offsetHeight / stage.offsetHeight) - 1;
  room.style.setProperty("--read", ease(1.45, 1.9, gone).toFixed(3)); room.style.setProperty("--out", ease(end - 0.5, end + 0.1, gone).toFixed(3));
  words.style.opacity = clamp(1 - near * 3.4); words.style.visibility = near > 0.3 ? "hidden" : "";
  /* the work goes up through the place of the link: it makes way, and is there again at the end of the page */
  back.style.opacity = narrow.matches ? "" : 1 - ease(1.95, 2.2, gone); back.style.visibility = !narrow.matches && gone > 2.2 ? "hidden" : "";
  fall.style.opacity = clamp(1 - near * 7); fall.style.visibility = near > 0.15 ? "hidden" : "";
  if (!hero) return; if (near > 0.02) ready();
  if (!calm) hero.near(near);
  if (hall) { if (near > 0.3 && !inside) hall.warm(); if (near > (calm ? 0.5 : 0.925) !== inside) go(!inside); }
  if (!inside) ink();
}
if (hero) { const wait = setInterval(() => { if (hero.state().seen > 0.4) { clearInterval(wait); ready(); } }, 100); } else { walk.classList.add("one"); $(".take").hidden = true; }
addEventListener("scroll", step, { passive: true }); addEventListener("resize", step);

/* ── the wall: its blocks are as tall as what is written on them, and what lies in the light is brightest ── */
const slab = $(".wall"), blocks = [...document.querySelectorAll(".block")]; let edges = [];
const measure = () => { const t = slab.getBoundingClientRect().top; edges = blocks.map((b) => b.getBoundingClientRect().top - t); const last = blocks[blocks.length - 1].getBoundingClientRect(); edges.push(last.bottom - t); };
measure(); new ResizeObserver(measure).observe(slab); document.fonts.ready.then(measure);
stone = face($(".stone"), { light: k, joints: () => edges, top: () => $(".stone").getBoundingClientRect().top - slab.getBoundingClientRect().top, below: (x) => BELOW[0].map((v, i) => (v + (BELOW[1][i] - v) * ease(0.1, 0.9, x)) / 255) });
slab.classList.toggle("sunlit", !!stone); if (!stone) $(".stone").remove();
const inks = [...slab.querySelectorAll("h2 span, h3, p")].map((e) => e.matches("h3") && e.querySelector("a") || e); inks.forEach((e) => e.classList.add("ink"));
function lit() {
  const h = innerHeight, w = slab.getBoundingClientRect(); if (w.top > h || w.bottom < 0) return;
  const now = blocks.map((b) => b.getBoundingClientRect()), c = stone && $(".stone").getBoundingClientRect(), at = stone && inks.map((e) => e.getBoundingClientRect());
  if (stone) { slab.style.setProperty("--W", c.width + "px"); slab.style.setProperty("--H", c.height + "px"); inks.forEach((e, i) => { if (at[i].bottom < -60 || at[i].top > h + 60) return; e.style.setProperty("--x", c.left - at[i].left + "px"); e.style.setProperty("--y", c.top - at[i].top + "px"); }); }
  blocks.forEach((b, i) => { const r = now[i], d = Math.abs((r.top + r.height / 2) / h - 0.47); b.style.setProperty("--lit", stone ? (1 - 0.40 * ease(0.13, 0.30, d)).toFixed(3) : 1); });
}

/* ── a desert of your own. Set up only when it is nearly on screen ── */
/* name: how it looks on the button, the sand, the air over it */
const SANDS = { Bone: ["#cdbb9d", [1, 1, 1], [1, 1, 1]], Salt: ["#e9e6e0", [1.34, 1.46, 1.66], [1.02, 1.06, 1.12]], Ochre: ["#c48a3f", [1.12, 0.86, 0.50], [1.02, 0.94, 0.80]], Rust: ["#9a4526", [1.02, 0.56, 0.36], [1.02, 0.80, 0.66]], Ash: ["#4a4a4d", [0.17, 0.20, 0.26], [0.82, 0.88, 0.98]] };
$(".sands").insertAdjacentHTML("beforeend", Object.entries(SANDS).map(([n, [c]], i) => `<label><input type="radio" name="sand" value="${n}" style="--c:${c}" aria-label="${n}" title="${n}"${i ? "" : " checked"}></label>`).join(""));
const form = $(".set"), view = $(".view"), own = $("#own"), VIEW = ["haze", "dunes", "ripples", "eye", "lens", "gap", "size", "kind", "moons"]; let made = null, seed = +query.get("own") || 1 + Math.floor(Math.random() * 1e6);
if (innerWidth < 700) form.shape[1].checked = true;
const size = () => form.shape.value.split("x").map(Number), shape = () => { const [w, h] = size(); view.style.setProperty("--shape", w / h); };
shape();
/* ── the seed: every setting in 17 letters, and one more to notice a slip of the pen. No I, L, O or S in it: they look like 1, 0 and 5 ── */
const LETTERS = "0123456789ABCDEFGHJKMNPQRTUVWXYZ", LISTS = { sand: Object.keys(SANDS), moons: ["0", "1", "2"], people: ["0", "1", "5"], kind: ["0", "1", "2", "3", "4"] };
const BITS = [["seed", 20], ["light", 7], ...["haze", "wind", "dunes", "ripples", "eye", "lens", "gap", "size"].map((n) => [n, 6]), ["sand", 3], ["moons", 2], ["people", 2], ["kind", 3]];
/* the sliders move in as many steps as the seed can tell apart, so that it always gives back the same desert */
for (const [n, b] of BITS) if (b === 6 || n === "light") form[n].step = (form[n].max - form[n].min) / (2 ** b - 1);
const check = (t) => LETTERS[[...t].reduce((a, c, i) => a + LETTERS.indexOf(c) * (i + 3), 7) % 32];
function write() {
  let v = 0n; for (const [n, b] of BITS) v = (v << BigInt(b)) | BigInt(n === "seed" ? seed : LISTS[n] ? LISTS[n].indexOf(form[n].value) : Math.round((form[n].value - form[n].min) / form[n].step));
  let t = ""; for (let i = 0; i < 17; i++) { t = LETTERS[Number(v & 31n)] + t; v >>= 5n; } return (t + check(t)).match(/.{6}/g).join("-");
}
function read(text) {
  const t = text.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1").replace(/S/g, "5"); if (t.length !== 18 || check(t.slice(0, 17)) !== t[17]) return null;
  let v = 0n; for (const c of t.slice(0, 17)) v = (v << 5n) | BigInt(LETTERS.indexOf(c)); const o = {}; for (const [n, b] of [...BITS].reverse()) { o[n] = Number(v & ((1n << BigInt(b)) - 1n)); v >>= BigInt(b); }
  for (const n in LISTS) if (!(o[n] in LISTS[n])) return null; return o.seed ? o : null;
}
const code = $("#code"), said = $(".said"), any = () => 1 + Math.floor(Math.random() * 1e6), ALL = BITS.map(([n]) => n).filter((n) => n !== "seed");
const show = () => { code.value = write(); said.textContent = ""; };
/* the sliders take over what this landscape has by nature, and give it back in their own steps */
const tell = () => { const now = made.get(); for (const n of VIEW) form[n].value = now[n]; VIEW.forEach(change); };
function change(n) {
  if (n === "light") made.light(+form.light.value); else if (n === "wind") made.wind(+form.wind.value); else if (n === "shape") shape(); else if (n === "people") made.show({ people: +form.people.value });
  else if (n === "sand") { const [, sand, sky] = SANDS[form.sand.value]; made.set({ sand, sky }); } else made.set({ [n]: +form[n].value });
}
function plant(text) {
  const o = read(text); if (!o) return false; seed = o.seed; made.seed(seed);
  for (const n of ALL) form[n].value = LISTS[n] ? LISTS[n][o[n]] : +form[n].min + o[n] * form[n].step; ALL.forEach(change); show(); return true;
}
const soon = (n = 2) => new Promise((r) => { const f = () => n-- ? requestAnimationFrame(f) : r(); f(); });
function make() {
  if (made || !hero) return;
  form.light.value = +dusk(); made = sand(own, { light: +dusk(), seed, drag: true, small: true }); if (!made) return; tell(); show(); plant(query.get("own") || "");
  own.addEventListener("webglcontextlost", () => { const u = new URL(location); u.searchParams.set("own", code.value); history.replaceState(null, "", u); });      // the page starts again then: with this desert
  $(".take").addEventListener("input", (e) => { if (e.target === code) return; change(e.target.name); show(); });
  code.addEventListener("change", () => { if (!plant(code.value)) said.textContent = "Seed not recognised"; }); code.addEventListener("focus", () => code.select());
  $(".copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText(code.value); said.textContent = "Copied"; } catch { code.focus(); } setTimeout(() => { if (said.textContent === "Copied") said.textContent = ""; }, 1600); });
  $(".new-land").addEventListener("click", () => { seed = any(); made.seed(seed, true); tell(); show(); });
  $(".chance").addEventListener("click", () => {
    const pick = (a) => a[Math.floor(Math.random() * a.length)], some = (n, a, b) => { const t = form[n]; t.value = a + (b - a) * (Math.random() + Math.random()) / 2; };
    seed = any(); made.seed(seed); tell(); form.light.value = pick([0, 0, 0.45, 0.62, 0.8, 1, 1]); some("haze", 0.45, 1.7); some("wind", 0.1, 1); some("dunes", 0.5, 1.7); some("ripples", 0.3, 1.8); some("size", 0.6, 1.6); form.sand.value = pick(["Bone", "Bone", "Salt", "Ochre", "Rust", "Ash"]); form.moons.value = pick([0, 0, 1, 2]); form.kind.value = pick([0, 1, 2, 3, 4]); form.people.value = pick([1, 1, 1, 5, 5, 0]);
    ALL.forEach(change); show();
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault(); const save = $(".save"), others = [...$(".take").querySelectorAll(".acts button, .copy")], was = save.textContent, busy = (x) => { others.forEach((b) => { b.disabled = x; }); form.inert = code.inert = $(".acts .pick").inert = x; save.setAttribute("aria-busy", x); };
    /* the canvas is needed for the large picture: a copy of what it shows stands in front of it meanwhile */
    const stand = document.createElement("canvas"); stand.className = "stand"; made.still(stand); view.append(stand);
    save.style.width = save.offsetWidth + "px"; save.style.setProperty("--p", 0); save.textContent = "Rendering"; busy(true); await soon();
    let blob = null; try { blob = await made.picture(...size(), (p) => save.style.setProperty("--p", p)); } catch (x) { console.error(x); }
    if (blob) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `delirium-nomad-${code.value}.jpg`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); }
    busy(false); save.textContent = blob ? "Saved" : "Not saved"; setTimeout(() => { save.textContent = was; save.style.width = ""; }, 1800);
    for (let i = 0; i < 90 && made.state().nShape < 16; i++) await soon(1); stand.classList.add("off"); setTimeout(() => stand.remove(), 450);
  });
}
new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); make(); } }, { rootMargin: "300px" }).observe($(".take"));

document.querySelectorAll(".js-mail").forEach((a) => { a.href = "mailto:" + a.dataset.u + "@" + a.dataset.d; });
/* first job in 2018 */
$(".years").textContent = ["Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen"][new Date().getFullYear() - 2026] || "Many";
addEventListener("scroll", lit, { passive: true }); addEventListener("resize", lit); lit();
/* ── the last screen, fetched only when somebody gets that far ── */
const foot = $("footer"); let end = null;
new IntersectionObserver(async (e, o) => {
  if (!e[0].isIntersecting) return; o.disconnect(); const { sea } = await import("./sea/sea.js");
  end = sea($("#sea"), { light: +dusk(), below: (x) => BELOW[0].map((v, i) => (v + (BELOW[1][i] - v) * ease(0.1, 0.9, x)) / 255) }); if (!end) { foot.classList.add("bare"); $("#sea").remove(); }
}, { rootMargin: "1400px" }).observe(foot);

/* film grain: one small square of it, laid over the page and moved about a few times a second */
{ const c = document.createElement("canvas"), n = c.width = c.height = 330, x = c.getContext("2d"), d = x.createImageData(n, n); for (let i = 0; i < d.data.length; i += 4) { const v = (Math.random() + Math.random() + Math.random()) / 1.5 - 1; d.data[i] = d.data[i + 1] = d.data[i + 2] = v > 0 ? 255 : 0; d.data[i + 3] = Math.min(255, Math.abs(v) * 420); } x.putImageData(d, 0, 0);
  const f = document.createElement("div"); f.className = "film"; f.setAttribute("aria-hidden", "true"); f.style.backgroundImage = `url(${c.toDataURL()})`; document.body.append(f); }

setLight(root.dataset.light);
step();

