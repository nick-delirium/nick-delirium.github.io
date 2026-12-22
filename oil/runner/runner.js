/* /runner/: a train that never stops, seen from the side, in pixels. The year turns around it: winter,
   spring, summer, autumn, winter. Each carriage is a section of the CV. At the engine the view is wide; walk back
   along the train and it closes in on one carriage, whose wall rolls up to show what is inside.
   Everything is drawn by code on a small canvas and scaled up without smoothing. No images.
   Rule for anything random: it is keyed on whole world pixels, never on a fraction, or it shimmers.
   ?year=40 a year in 40 seconds · ?season=0..3 hold a season (0 winter) · ?tunnel / ?bridge put one right ahead */
const cv = document.getElementById("c"), g = cv.getContext("2d");
const q = new URLSearchParams(location.search);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const YEAR = +(q.get("year") || 260), HOLD = q.has("season") ? +q.get("season") : null;
const SPEED = calm ? 0 : 96;                          // world pixels a second. Reduced motion: the train stands, the land with it

/* ── numbers ── */
const fract = (x) => x - Math.floor(x);
const hash = (n, s = 0) => fract(Math.sin(n * 127.1 + s * 311.7) * 43758.5453);
const n1 = (x, s = 0) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i, s) * (1 - u) + hash(i + 1, s) * u; };
const fbm = (x, s = 0) => n1(x, s) * 0.55 + n1(x * 2.1, s + 1) * 0.28 + n1(x * 4.3, s + 2) * 0.17;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => x * x * (3 - 2 * x);
const mod = (a, b) => ((a % b) + b) % b;
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const tone = (h, t) => css(mix(hex(h), t > 0 ? [255, 255, 255] : [0, 0, 0], Math.abs(t)));
const WHITE = [228, 231, 234], INK = [18, 18, 20];

/* ── the year: four dull palettes, each held most of its quarter and then eased into the next ── */
const SEASONS = ["winter", "spring", "summer", "autumn"];
const PAL = [
  { top: "#565d69", bot: "#a4a9ad", far: "#7b838d", rock: "#5f6670", city: "#59606a", mid: "#8b9197", wood: "#4a5158", ground: "#bfc3c7", near: "#d2d5d8", leaf: "#59626a", water: "#59636e", snow: 1, fall: "snow" },
  { top: "#5b676b", bot: "#a5a999", far: "#6d7876", rock: "#566060", city: "#525b5b", mid: "#5f6b5e", wood: "#414c40", ground: "#6c6d57", near: "#5f6249", leaf: "#5f7050", water: "#4d5a5c", snow: 0.14, fall: "rain" },
  { top: "#77705f", bot: "#c1b08c", far: "#847a67", rock: "#6c6353", city: "#655d4f", mid: "#777052", wood: "#4c5236", ground: "#8b7f59", near: "#74693f", leaf: "#5b6238", water: "#5f6350", snow: 0, fall: "dust" },
  { top: "#59555a", bot: "#ad957c", far: "#73675e", rock: "#5c524c", city: "#564e49", mid: "#6c5946", wood: "#4a3b2e", ground: "#6f5a43", near: "#5c4832", leaf: "#935a2c", water: "#54504e", snow: 0.05, fall: "leaves" },
].map((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === "string" && v[0] === "#" ? hex(v) : v])));
function yearAt(t) {
  const s = mod(HOLD ?? (t / YEAR) * 4, 4), i = Math.floor(s) % 4, j = (i + 1) % 4, f = ease(clamp((s - Math.floor(s) - 0.62) / 0.38));
  const a = PAL[i], b = PAL[j], p = {};
  for (const k in a) p[k] = Array.isArray(a[k]) ? mix(a[k], b[k], f) : typeof a[k] === "number" ? a[k] + (b[k] - a[k]) * f : f < 0.5 ? a[k] : b[k];
  p.fallAmt = Math.abs(f - 0.5) * 2;                  // precipitation thins out while one kind turns into the other
  p.name = SEASONS[f < 0.5 ? i : j];
  return p;
}

/* ── a 3×5 stencil alphabet ── */
const GLYPH = {
  A: "010101111101101", B: "110101110101110", C: "011100100100011", D: "110101101101110", E: "111100110100111", F: "111100110100100", G: "011100101101011",
  H: "101101111101101", I: "111010010010111", J: "001001001101010", K: "101101110101101", L: "100100100100111", M: "101111111101101", N: "110101101101101",
  O: "010101101101010", P: "110101110100100", Q: "010101101110011", R: "110101110101101", S: "011100010001110", T: "111010010010010", U: "101101101101111",
  V: "101101101101010", W: "101101111111101", X: "101101010101101", Y: "101101010010010", Z: "111001010100111",
  0: "111101101101111", 1: "010110010010111", 2: "110001010100111", 3: "110001010001110", 4: "101101111001001", 5: "111100110001110", 6: "011100110101010", 7: "111001010010010", 8: "010101010101010", 9: "010101011001110", "-": "000000111000000",
};

/* ── drawing on a sprite ── */
const SH = 92, RY = 84, BB = RY - 11, BT = BB - 32;       // sprite height, rail, body bottom, body top
function pen(len) {
  const c = document.createElement("canvas");
  c.width = len;
  c.height = SH;
  const x = c.getContext("2d");
  const r = (a, b, w, h, col) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
  /* stencils go on last, over the dirt, with a few pixels of each letter worn away */
  const late = [];
  const text = (a, b, s, col, worn = 0.02) => late.push(() => { [...s].forEach((ch, i) => { const m = GLYPH[ch]; if (m) for (let k = 0; k < 15; k++) if (m[k] === "1" && hash(a * 3 + i * 17 + k, b) > worn) r(a + i * 4 + (k % 3), b + ((k / 3) | 0), 1, 1, col); }); });
  const disc = (cx, cy, rad, col) => { for (let dy = -rad; dy <= rad; dy++) { const w = Math.round(Math.sqrt(rad * rad - dy * dy + rad * 0.8)); r(cx - w, cy + dy, w * 2 + 1, 1, col); } };
  /* a sheet of metal or a board, lit from above: a bright top edge, a paler upper band, a dark foot */
  const plate = (a, b, w, h, base) => { r(a, b, w, h, base); r(a, b, w, 1, tone(base, 0.2)); r(a, b + 1, w, Math.max(1, h >> 3), tone(base, 0.08)); r(a, b + h - Math.max(2, h >> 3), w, Math.max(2, h >> 3), tone(base, -0.14)); r(a, b + h - 1, w, 1, tone(base, -0.3)); };
  const rivets = (a, b, w, step, base) => { for (let i = 0; i < w; i += step) { r(a + i, b, 1, 1, tone(base, -0.35)); r(a + i, b - 1, 1, 1, tone(base, 0.18)); } };
  /* wear: specks of a darker and a lighter tone, the same every time for the same seed */
  const grime = (a, b, w, h, seed, dark, light, amt = 0.12) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = hash(i * 13.1 + j * 71.7, seed); if (k < amt) r(a + i, b + j, 1, 1, k < amt * 0.6 ? dark : light); } };
  /* streaks of rust running down from a seam */
  const streaks = (a, b, w, h, seed, col) => { for (let i = 0; i < w; i++) if (hash(i, seed) > 0.8) r(a + i, b, 1, 2 + Math.floor(hash(i, seed + 1) * h), col); };
  return { c, x, r, text, disc, plate, rivets, grime, streaks, len, late };
}
/* what every carriage stands on: a frame, the gear hung under it, two bogies with springs, hoses and a bellows at each end */
function under(p, bogies = [14, p.len - 34]) {
  const { r, disc, len } = p, wheels = [];
  r(3, BB, len - 6, 3, "#1c1e22");
  r(3, BB, len - 6, 1, "#2e3136");
  r(3, BB + 3, len - 6, 1, "#101114");
  for (const ex of [0, len - 3]) { r(ex, BB - 22, 3, 22, "#141518"); for (let k = 0; k < 22; k += 3) r(ex, BB - 22 + k, 3, 1, "#26282c"); r(ex, BB + 1, 3, 2, "#2a2c31"); r(ex + (ex ? 1 : 0), BB + 4, 2, 3, "#0f1012"); }
  const m = (len * 0.38) | 0;
  r(m, BB + 4, 24, 5, "#23262b");
  r(m, BB + 4, 24, 1, "#383c42");
  r(m + 3, BB + 6, 18, 1, "#15171a");
  r(m + 28, BB + 4, 9, 4, "#1a1c20");
  r(m + 30, BB + 5, 5, 1, "#3a3e44");
  r(m - 14, BB + 5, 10, 3, "#2a2d32");
  r(m - 15, BB + 6, 44, 1, "#131417");
  r(8, BB + 3, 4, 4, "#22252a");
  r(len - 12, BB + 3, 4, 4, "#22252a");
  for (const bx of bogies) {
    r(bx - 2, RY - 8, 24, 2, "#17181b");
    r(bx - 2, RY - 8, 24, 1, "#2a2d32");
    r(bx + 7, RY - 10, 6, 3, "#2b2e33");
    for (let k = 0; k < 4; k++) r(bx + 8 + (k & 1), RY - 7 + k, 4, 1, k & 1 ? "#44484f" : "#1b1d20");      // a spring
    for (const wx of [bx + 4, bx + 16]) {
      disc(wx, RY - 5, 4, "#0f1012");
      disc(wx, RY - 5, 3, "#2e3136");
      disc(wx, RY - 5, 1, "#565a61");
      r(wx - 1, RY - 9, 3, 2, "#34383e");
      wheels.push([wx, RY - 5, 3]);
    }
  }
  return wheels;
}
/* the inside of a carriage, before anything is put in it: a back wall, ribs, a ceiling rail, a floor */
function shell(p, x0, x1, wall, floor) {
  const { r } = p;
  r(x0, BT, x1 - x0, 32, wall);
  r(x0, BT, x1 - x0, 2, tone(wall, -0.3));
  r(x0, BT + 2, x1 - x0, 1, tone(wall, 0.12));
  for (let i = x0 + 12; i < x1 - 4; i += 19) r(i, BT + 3, 1, 27, tone(wall, -0.16));
  r(x0, BB - 2, x1 - x0, 2, floor);
  r(x0, BB - 2, x1 - x0, 1, tone(floor, 0.2));
  r(x0, BT, 1, 32, tone(wall, -0.4));
  r(x1 - 1, BT, 1, 32, tone(wall, -0.4));
}
/* somebody, seated or standing: a head, a coat, legs */
function person(r, x, y, coat, seated) {
  r(x + 1, y, 3, 3, "#c8a98a");
  r(x + 1, y, 3, 1, "#3a2f28");
  r(x, y + 3, 5, seated ? 5 : 7, coat);
  r(x, y + 3, 5, 1, tone(coat, 0.15));
  if (seated) { r(x + 1, y + 8, 6, 2, "#2a2c31"); r(x + 5, y + 10, 2, 4, "#2a2c31"); }
  else { r(x + 1, y + 10, 1, 5, "#2a2c31"); r(x + 3, y + 10, 1, 5, "#2a2c31"); }
}

/* ── the carriages ── */
function locomotive() {
  /* part steam engine, part armoured train: a plough, a sloped plated nose, skirts over the wheels, two stacks */
  const p = pen(232), { r, text, disc, plate, rivets, grime, streaks, len } = p, wheels = [];
  const hull = "#3b4047", dark = "#23262b", brass = "#8c7a4b", arm = "#474d55";
  r(8, BB, len - 40, 3, "#191b1e");
  /* six driving wheels and a bogie under the cab, drawn first: the skirt hangs over them */
  for (let i = 0; i < 6; i++) { const wx = 82 + i * 17; disc(wx, RY - 7, 7, "#0f1012"); disc(wx, RY - 7, 5, "#2b2e33"); disc(wx, RY - 7, 2, "#3d4147"); disc(wx, RY - 7, 1, "#6a6e75"); wheels.push([wx, RY - 7, 5]); }
  for (const wx of [24, 40, 196]) { disc(wx, RY - 5, 4, "#0f1012"); disc(wx, RY - 5, 3, "#2e3136"); disc(wx, RY - 5, 1, "#565a61"); wheels.push([wx, RY - 5, 3]); }
  r(72, BB + 3, 112, 2, "#1d1f23");
  /* the boiler, under its plates */
  plate(58, BT + 4, len - 100, 28, hull);
  for (let i = 0; i < 7; i++) { const px = 60 + i * 19; plate(px, BT + 5, 18, 14, i % 2 ? arm : "#414750"); rivets(px + 2, BT + 17, 15, 4, arm); rivets(px + 2, BT + 7, 15, 4, arm); }
  r(58, BT + 20, len - 100, 2, brass);
  r(58, BT + 22, len - 100, 1, "#5d5132");
  for (let i = 0; i < 4; i++) { r(96 + i * 24, BT + 24, 10, 6, dark); for (let k = 0; k < 3; k++) r(97 + i * 24, BT + 25 + k * 2, 8, 1, "#101114"); }
  /* skirts: armour hung over the top of the wheels, cut away in arches so they can be got at */
  r(70, BB - 1, 118, 7, arm);
  r(70, BB - 1, 118, 1, tone(arm, 0.2));
  rivets(72, BB + 1, 114, 5, arm);
  for (let i = 0; i < 6; i++) { const wx = 82 + i * 17; for (let dx = -5; dx <= 5; dx++) { const cut = Math.round(Math.sqrt(30 - dx * dx)); p.x.clearRect(wx + dx, BB + 6 - cut, 1, cut); } }
  for (let i = 0; i < 6; i++) { const wx = 82 + i * 17; disc(wx, RY - 7, 5, "#2b2e33"); disc(wx, RY - 7, 2, "#3d4147"); disc(wx, RY - 7, 1, "#6a6e75"); for (let dx = -6; dx <= 6; dx++) r(wx + dx, RY - 7 - Math.round(Math.sqrt(49 - dx * dx)), 1, 1, "#0f1012"); }
  /* the nose: one slab of plate sloping down to the plough, the lamps let into it behind slits */
  for (let i = 0; i < 34; i++) { const top = BT + 4 + Math.round(i * 0.62); r(len - 44 + i, top, 1, BB - top + 2, i % 11 === 0 ? dark : i < 3 ? tone(arm, 0.15) : arm); r(len - 44 + i, top, 1, 1, tone(arm, 0.25)); }
  for (let k = 0; k < 3; k++) for (let i = 4; i < 30; i += 6) r(len - 44 + i, BT + 12 + k * 7 + Math.round(i * 0.3), 1, 1, tone(arm, -0.4));
  r(len - 34, BT + 14, 9, 5, "#0e0f11");
  r(len - 33, BT + 15, 7, 3, "#f1e2a8");
  r(len - 33, BT + 16, 7, 1, "#0e0f11");
  r(len - 24, BT + 22, 7, 4, "#0e0f11");
  r(len - 23, BT + 23, 5, 2, "#e9d48f");
  /* the plough: three blades, each a little further forward, scoured bright along the edge */
  for (let i = 0; i < 22; i++) { const top = BB - 9 + Math.round(i * 0.55); r(len - 24 + i, top, 1, BB + 9 - top, i % 7 === 0 ? dark : "#50565e"); r(len - 24 + i, top, 1, 1, "#878d96"); }
  for (let i = 0; i < 20; i += 2) r(len - 22 + i, BB + 6 - (i >> 3), 2, 1, "#9aa0a8");
  /* the cab: high, with slits for windows and a hatch in the roof */
  plate(14, BT - 4, 46, 36, "#343940");
  r(11, BT - 7, 52, 3, dark);
  r(11, BT - 7, 52, 1, "#3a3e45");
  r(30, BT - 9, 12, 2, "#1b1d20");
  r(19, BT + 3, 16, 5, "#0e0f11");
  r(20, BT + 4, 14, 3, "#c9a257");
  r(20, BT + 4, 14, 1, "#e6c877");
  r(39, BT + 3, 16, 5, "#0e0f11");
  r(40, BT + 4, 14, 3, "#3d4f57");
  r(27, BT + 4, 1, 3, "#0e0f11");
  r(47, BT + 4, 1, 3, "#0e0f11");
  plate(18, BT + 13, 13, 19, "#2c3036");
  r(28, BT + 21, 1, 3, brass);
  rivets(16, BT + 11, 42, 4, "#343940");
  rivets(16, BT + 30, 42, 4, "#343940");
  r(34, BT + 14, 1, 18, dark);
  for (let k = 0; k < 5; k++) r(34, BT + 15 + k * 4, 4, 1, "#50555c");                 // rungs
  r(37, BT + 14, 1, 18, dark);
  r(6, BT + 6, 8, 26, dark);
  r(6, BT + 6, 8, 1, "#3a3e45");
  r(57, BT + 9, 39, 9, "#17191c");
  r(57, BT + 9, 39, 1, brass);
  r(57, BT + 17, 39, 1, brass);
  text(61, BT + 11, "DELIRIUM", "#cdb878", 0);
  text(162, BT + 25, "R-01", "#8f959c");
  grime(14, BT - 4, len - 56, 36, 3, "#272a2f", "#4b5058", 0.09);
  streaks(58, BT + 6, len - 100, 10, 4, "#4a3a2e");
  streaks(14, BT - 2, 46, 9, 5, "#3a2f28");
  /* on top: two stacks with caps, a dome, a whistle, a rail, an aerial */
  plate(126, BT - 10, 10, 14, dark);
  r(124, BT - 12, 14, 3, "#15171a");
  r(125, BT - 13, 12, 1, "#2e3136");
  plate(150, BT - 5, 7, 9, dark);
  r(148, BT - 6, 11, 2, "#15171a");
  disc(104, BT + 3, 6, hull);
  r(98, BT + 3, 13, 2, hull);
  r(100, BT - 3, 9, 1, tone(hull, 0.2));
  r(84, BT, 6, 2, brass);
  r(83, BT - 2, 2, 4, brass);
  for (let i = 0; i < 9; i++) r(64 + i * 13, BT + 1, 1, 3, "#15171a");
  r(64, BT + 1, 105, 1, "#15171a");
  r(22, BT - 26, 1, 19, "#15171a");
  r(20, BT - 20, 5, 1, "#15171a");
  r(0, BB + 1, 8, 2, "#2a2c31");
  return { id: "engine", ...p, wheels, rods: [82, 167, RY - 7], stack: [131, BT - 13], stack2: [153, BT - 7], lamp: [len - 26, BT + 16], plough: [len - 4, BB + 4], glow: [[20, BT + 4, 14, 3, "#fff0c0"]] };
}
function recorder() {
  /* OpenReplay: an armoured car full of screens, with every kind of aerial on its roof */
  const p = pen(156), { r, text, disc, plate, rivets, grime, streaks, len } = p;
  const hull = "#35434a", dark = "#263238";
  plate(3, BT, len - 6, 32, hull);
  r(1, BT - 3, len - 2, 3, "#20282d");
  r(1, BT - 3, len - 2, 1, "#33404a");
  for (let i = 0; i < 11; i++) { r(10 + i * 13, BT + 1, 1, 30, dark); r(11 + i * 13, BT + 1, 1, 30, tone(hull, 0.1)); }
  rivets(5, BT + 3, len - 10, 4, hull);
  rivets(5, BT + 29, len - 10, 4, hull);
  const glow = [];
  for (let i = 0; i < 8; i++) { const wx = 14 + i * 13 + (i > 3 ? 26 : 0); r(wx, BT + 6, 9, 7, "#11181b"); r(wx + 1, BT + 7, 7, 5, "#3f6e73"); r(wx + 1, BT + 7, 7, 1, "#5d949a"); r(wx + 2, BT + 9, 3, 1, "#8fc3c6"); glow.push([wx + 1, BT + 7, 7, 5, "#9fe0e4"]); }
  plate(64, BT + 4, 18, 26, "#2e3a40");
  r(72, BT + 5, 1, 24, dark);
  r(69, BT + 16, 2, 1, "#8a8f94");
  r(8, BT + 15, 54, 1, dark);
  r(84, BT + 15, len - 92, 1, dark);
  text(16, BT + 20, "OPENREPLAY", "#a9bfc1");
  text(108, BT + 20, "REC-01", "#a9bfc1");
  grime(3, BT, len - 6, 32, 11, "#222c31", "#41525a", 0.1);
  streaks(3, BT + 1, len - 6, 10, 12, "#3b332c");
  /* the roof: a dish, whips, a box of cable, a vent */
  r(22, BT - 8, 1, 6, "#1c2226");
  for (let i = -7; i <= 7; i++) { r(22 + i, BT - 9 - Math.round((49 - i * i) * 0.13), 1, 1, "#8e989c"); if (i % 3 === 0) r(22 + i, BT - 8 - Math.round((49 - i * i) * 0.13), 1, 1, "#59636a"); }
  r(22, BT - 14, 1, 5, "#59636a");
  r(50, BT - 24, 1, 22, "#1c2226");
  r(48, BT - 17, 5, 1, "#1c2226");
  r(49, BT - 21, 3, 1, "#1c2226");
  r(96, BT - 15, 1, 13, "#1c2226");
  plate(104, BT - 8, 24, 6, "#28323a");
  for (let k = 0; k < 5; k++) r(106 + k * 4, BT - 6, 2, 3, "#161c20");
  r(132, BT - 12, 1, 10, "#1c2226");
  disc(132, BT - 13, 1, "#59636a");
  for (let i = 0; i < 34; i++) r(58 + i, BT - 3 - Math.round(Math.sin((i / 34) * Math.PI) * 2), 1, 1, "#12171a");
  const wheels = under(p);

  /* inside: racks, a wall of monitors each replaying somebody's session, an operator, two reels turning */
  const n = pen(len), R = n.r;
  shell(n, 3, len - 3, "#1d272c", "#2c363b");
  for (let k = 0; k < 3; k++) { const x = 7 + k * 13; R(x, BT + 4, 11, 26, "#12181b"); R(x, BT + 4, 11, 1, "#33414a"); for (let j = 0; j < 8; j++) { R(x + 1, BT + 6 + j * 3, 9, 2, "#1b2429"); R(x + 2, BT + 6 + j * 3, 1, 1, "#3d5a5f"); } }
  const screens = [];
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { const x = 50 + i * 15, y = BT + 5 + j * 11; R(x, y, 13, 9, "#0c1012"); R(x + 1, y + 1, 11, 7, "#27474b"); R(x + 2, y + 2, 4, 1, "#5d949a"); R(x + 2, y + 4, 8, 1, "#3b6a6f"); R(x + 2, y + 6, 6, 1, "#3b6a6f"); R(x + 8, y + 2, 3, 2, "#7a5a3a"); screens.push([x + 1, y + 1]); }
  R(50, BT + 27, 58, 1, "#12181b");
  R(46, BT + 22, 3, 8, "#12181b");
  R(112, BT + 20, 22, 2, "#3a4046");
  R(113, BT + 22, 1, 8, "#22272b");
  R(132, BT + 22, 1, 8, "#22272b");
  R(116, BT + 18, 9, 2, "#151a1d");
  R(127, BT + 16, 3, 4, "#7a3f36");
  person(R, 118, BT + 9, "#3e5560", true);
  R(116, BT + 18, 2, 12, "#1a1f22");
  const reels = [[141, BT + 10], [141, BT + 22]];
  for (const [x, y] of reels) { n.disc(x, y, 5, "#11171a"); n.disc(x, y, 4, "#4a3a2a"); n.disc(x, y, 1, "#9aa3a7"); }
  R(135, BT + 4, 13, 1, "#33414a");
  for (let i = 0; i < 40; i++) R(8 + i * 3.6 | 0, BT + 3 + (hash(i, 90) * 2 | 0), 2, 1, "#0f1416");
  return { id: "work", ...p, inn: n, wheels, glow, blink: [[50, BT - 25, "#d6452e", 1.1], [140, BT + 8, "#d6452e", 0.7]],
    live(d, ox, oy, T) {
      screens.forEach(([x, y], i) => { const t = T * 0.6 + i * 1.7, cx = Math.round(5 + Math.sin(t) * 4), cy = Math.round(3 + Math.cos(t * 1.3) * 2); d(ox + x + cx, oy + y + cy, 1, 1, "#f1f6f6"); d(ox + x, oy + y + 6, Math.round(fract(T * 0.11 + i * 0.13) * 11), 1, "#d6452e"); });
      for (let k = 0; k < 3; k++) for (let j = 0; j < 8; j++) if (hash(k * 9 + j + Math.floor(T * 4), 91) > 0.6) d(ox + 9 + k * 13, oy + BT + 6 + j * 3, 1, 1, hash(k + j, 92) > 0.8 ? "#d6452e" : "#7fd08a");
      reels.forEach(([x, y], i) => { const a = T * 2.2 * (i ? -1 : 1); d(ox + x + Math.round(Math.cos(a) * 3), oy + y + Math.round(Math.sin(a) * 3), 1, 1, "#c9b48a"); d(ox + x - Math.round(Math.cos(a) * 3), oy + y - Math.round(Math.sin(a) * 3), 1, 1, "#c9b48a"); });
    } };
}
function boxcar() {
  /* the earlier jobs: one long wooden wagon, five doors, each with a name stencilled on it */
  const p = pen(214), { r, text, grime, streaks, len } = p;
  const wood = "#5a4a3c", woodD = "#43372d", woodL = "#6d5b4a", iron = "#2c2a29";
  const NAMES = ["OZON", "FORTIS", "STUDYBAY", "KUPIBILET", "BMSGROUP"], SINCE = [21, 20, 19, 19, 18];
  r(3, BT + 1, len - 6, 31, wood);
  for (let i = 0; i < len - 6; i += 4) r(3 + i, BT + 1, 1, 31, woodD);
  r(1, BT - 2, len - 2, 3, "#2f2b28");
  r(2, BT - 3, len - 4, 1, "#3d3833");
  for (let i = 0; i < len - 4; i += 12) r(2 + i, BT - 4, 5, 1, "#3d3833");
  NAMES.forEach((name, i) => {
    const dx = 6 + i * 41, face = i % 2 ? "#54463a" : "#4d4136";
    r(dx, BT + 4, 38, 26, face);
    r(dx, BT + 4, 38, 1, woodL);
    r(dx, BT + 4, 1, 26, iron);
    r(dx + 37, BT + 4, 1, 26, iron);
    for (let k = 0; k < 38; k += 5) r(dx + k, BT + 5, 1, 24, woodD);
    r(dx, BT + 16, 38, 1, iron);
    r(dx + 18, BT + 15, 3, 3, "#7d7468");
    for (let k = 3; k < 36; k += 3) { r(dx + k, BT + 5 + (k * 0.72 | 0), 1, 1, tone(face, -0.2)); }      // a cross brace
    text(dx + ((38 - name.length * 4 + 1) >> 1), BT + 8, name, "#cabda6", 0.05);
    text(dx + 14, BT + 22, String(SINCE[i]), "#8a7d69");
  });
  r(3, BT + 1, len - 6, 1, woodL);
  grime(3, BT + 1, len - 6, 31, 15, "#3a3028", "#66564a", 0.1);
  streaks(3, BT + 17, len - 6, 12, 16, "#3c2f26");
  r(3, BT + 30, len - 6, 2, iron);
  r(3, BT + 2, len - 6, 1, iron);
  const wheels = under(p);

  /* inside: five bays, and in each what that job left behind */
  const n = pen(len), R = n.r;
  shell(n, 3, len - 3, "#33291f", "#4a3b2c");
  for (let i = 0; i < len - 8; i += 3) R(4 + i, BT + 3, 1, 27, "#2b2219");
  const F = BB - 2;
  const crate = (x, y, w, h, c) => { R(x, y, w, h, c); R(x, y, w, 1, tone(c, 0.2)); R(x, y + h - 1, w, 1, tone(c, -0.3)); R(x + (w >> 1), y, 1, h, tone(c, -0.2)); };
  NAMES.forEach((name, i) => {
    const x = 6 + i * 41;
    R(x + 38, BT + 3, 2, 27, "#1f1812");
    n.text(x + ((38 - name.length * 4 + 1) >> 1), BT + 4, name, "#8e7c62");
    if (i === 0) { crate(x + 3, F - 9, 12, 9, "#9a7a4c"); crate(x + 5, F - 16, 9, 7, "#8a6c42"); crate(x + 17, F - 7, 9, 7, "#9a7a4c"); R(x + 28, F - 16, 1, 16, "#5d646b"); R(x + 28, F - 3, 8, 1, "#5d646b"); n.disc(x + 34, F - 2, 1, "#17181b"); R(x + 8, F - 5, 3, 1, "#d6d0c0"); R(x + 20, F - 4, 3, 1, "#d6d0c0"); }
    if (i === 1) { for (const dx of [3, 13, 23]) { R(x + dx, F - 13, 8, 13, "#3f5a63"); R(x + dx, F - 13, 8, 1, "#5f7f89"); R(x + dx, F - 9, 8, 1, "#2a3d44"); R(x + dx, F - 4, 8, 1, "#2a3d44"); } R(x + 31, F - 20, 5, 7, "#c9c2ae"); R(x + 32, F - 18, 3, 1, "#55504a"); R(x + 32, F - 16, 3, 1, "#55504a"); }
    if (i === 2) { for (let k = 0; k < 7; k++) R(x + 4 + (k & 1), F - 2 - k * 2, 11, 2, ["#6b2f28", "#2f4a55", "#7a6a3a", "#3d5136"][k % 4]); R(x + 20, F - 9, 14, 1, "#6d5b4a"); R(x + 21, F - 8, 1, 8, "#4a3b2c"); R(x + 32, F - 8, 1, 8, "#4a3b2c"); R(x + 29, F - 15, 1, 6, "#22201d"); R(x + 27, F - 16, 5, 2, "#e8cf8a"); R(x + 22, F - 11, 5, 2, "#d6d0c0"); }
    if (i === 3) { for (const [dx, w, h, c] of [[3, 12, 8, "#5b3a2e"], [16, 10, 10, "#2f3f52"], [5, 9, 6, "#49553c"]]) { const y = dx === 5 ? F - 14 : F - h; R(x + dx, y, w, h, c); R(x + dx, y, w, 1, tone(c, 0.2)); R(x + dx + (w >> 1) - 1, y - 1, 3, 1, "#1b1b1b"); R(x + dx + 1, y + (h >> 1), w - 2, 1, tone(c, -0.3)); } R(x + 28, BT + 11, 9, 11, "#161616"); for (let k = 0; k < 4; k++) R(x + 29, BT + 12 + k * 2.5 | 0, 5 + (k * 3) % 3, 1, "#d8b45a"); }
    if (i === 4) { R(x + 4, F - 12, 16, 12, "#3a3d42"); R(x + 4, F - 12, 16, 1, "#565a61"); R(x + 6, F - 16, 12, 4, "#2a2c30"); n.disc(x + 23, F - 8, 3, "#2a2c30"); R(x + 8, F - 8, 8, 5, "#d6d0c0"); R(x + 9, F - 7, 4, 1, "#a8493a"); R(x + 9, F - 5, 6, 1, "#55504a"); for (const [dx, c] of [[27, "#a8493a"], [32, "#3f6a8a"]]) { R(x + dx, BT + 11, 4, 7, c); R(x + dx, BT + 11, 4, 1, tone(c, 0.3)); R(x + dx + 1, BT + 13, 2, 1, "#e8dcc0"); } }
  });
  R(len - 5, BT + 3, 2, 27, "#33291f");
  return { id: "earlier", ...p, inn: n, wheels,
    live(d, ox, oy, T) { const sw = Math.round(Math.sin(T * 1.6) * 2); for (const lx of [45, 127]) { d(ox + lx + (sw >> 1), oy + BT + 3, 1, 4, "#17130f"); d(ox + lx + sw - 1, oy + BT + 7, 3, 3, "#f0c860"); d(ox + lx + sw - 2, oy + BT + 10, 5, 1, "#5a4526"); } } };
}
function flatcar() {
  /* the projects: a flat wagon and five containers lashed to it. What is in them is not for reading: each holds one
     odd, lit thing. The projects themselves are named in the text. */
  const p = pen(214), { r, text, grime, streaks, len } = p;
  r(3, BB - 3, len - 6, 3, "#2d2f33");
  r(3, BB - 4, len - 6, 1, "#44474d");
  for (let i = 0; i < len - 6; i += 9) r(3 + i, BB - 3, 1, 3, "#1c1e21");
  const boxes = [["#5b4d63", 27], ["#3d5a63", 24], ["#6a4f3a", 28], ["#44584a", 25], ["#5f5a43", 26]];
  const n = pen(len), R = n.r, cells = [];
  boxes.forEach(([col, h], i) => {
    const bx = 6 + i * 41, by = BB - 4 - h, dk = tone(col, -0.3), lt = tone(col, 0.14);
    r(bx, by, 39, h, col);
    for (let k = 1; k < 39; k += 3) r(bx + k, by + 1, 1, h - 2, dk);
    r(bx, by, 39, 1, lt);
    r(bx, by + 1, 39, 1, tone(col, 0.06));
    r(bx, by + h - 1, 39, 1, dk);
    r(bx, by, 1, h, dk);
    r(bx + 38, by, 1, h, dk);
    for (const cx of [bx, bx + 36]) for (const cy of [by, by + h - 3]) r(cx, cy, 3, 3, tone(col, -0.45));       // corner castings
    r(bx + 9, by + 9, 21, 9, col);
    r(bx + 19, by + 20, 1, h - 21, dk);
    r(bx + 16, by + h - 6, 2, 3, "#9a9488");
    grime(bx, by, 39, h, 30 + i, dk, lt, 0.1);
    streaks(bx, by + 1, 39, 8, 40 + i, "#4a3a2e");
    r(bx + 4, by - 1, 1, h + 2, "#17181a");
    r(bx + 34, by - 1, 1, h + 2, "#17181a");
    const ix = bx + 1, iy = by + 1, iw = 37, ih = h - 2;
    R(ix, iy, iw, ih, "#121317");
    R(ix, iy, iw, 1, "#2a2c31");
    R(ix, iy + ih - 2, iw, 2, "#1d1f24");
    for (let k = 4; k < iw; k += 8) R(ix + k, iy + 1, 1, ih - 3, "#17191d");
    cells.push([ix, iy, iw, ih - 2]);
  });
  const wheels = under(p);
  /* these stand open all the time: no wall to roll up */
  return { id: "projects", ...p, inn: n, always: true, wheels, glow: [],
    live(d, ox, oy, T) {
      cells.forEach(([cx, cy, cw, ch], i) => {
        const X = ox + cx, Y = oy + cy, mx = cw >> 1, my = (ch >> 1) + 1;
        if (i === 0) {                                  // a ring of lamps, lit in turn
          for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.283, on = mod(Math.floor(T * 6) - k, 12) < 4; d(X + mx + Math.round(Math.cos(a) * 9), Y + my + Math.round(Math.sin(a) * 7), 2, 2, on ? "#f0c860" : "#4a3d1c"); }
          d(X + mx - 1, Y + my - 1, 3, 3, "#f6e3a0");
        } else if (i === 1) {                           // a sheet of slow colour
          for (let b = 2; b < ch - 1; b++) for (let a = 3; a < cw - 3; a++) { const v = Math.sin(a * 0.22 + T * 0.7) + Math.sin(b * 0.4 - T * 0.5 + a * 0.1) + Math.sin((a + b) * 0.15 + T * 0.3), k = Math.round((v + 3) / 6 * 4); d(X + a, Y + b, 1, 1, ["#1d2a4a", "#35508a", "#6a5aa8", "#b0689a", "#e8a070"][clamp(k + (((a + b) & 1) && fract(v * 3) > 0.5 ? 1 : 0), 0, 4)]); }
        } else if (i === 2) {                           // bars that rise and fall
          for (let k = 0; k < 9; k++) { const hgt = Math.round((0.5 + 0.5 * Math.sin(T * 1.7 + k * 0.9)) * (ch - 6)) + 2; d(X + 3 + k * 3.5 | 0, Y + ch - hgt, 2, hgt, ["#a8493a", "#c9a257", "#6f8f5a", "#5d949a"][k % 4]); d(X + 3 + k * 3.5 | 0, Y + ch - hgt, 2, 1, "#f4efe0"); }
        } else if (i === 3) {                           // a wire cube, turning
          const pts = [], s = 7, a = T * 0.7, ca = Math.cos(a), sa = Math.sin(a);
          for (let k = 0; k < 8; k++) { const x = (k & 1 ? s : -s), y = (k & 2 ? s : -s), z = (k & 4 ? s : -s), xr = x * ca - z * sa, zr = x * sa + z * ca; pts.push([X + mx + xr * 1.1, Y + my + y * 0.8 + zr * 0.28]); }
          for (const [u1, u2] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) for (let t = 0; t <= 1; t += 0.09) d(Math.round(pts[u1][0] + (pts[u2][0] - pts[u1][0]) * t), Math.round(pts[u1][1] + (pts[u2][1] - pts[u1][1]) * t), 1, 1, "#8fd0c8");
        } else {                                        // sparks drifting up from something warm
          d(X + mx - 4, Y + ch - 3, 9, 3, "#7a3f1c");
          d(X + mx - 2, Y + ch - 4, 5, 2, "#e08a3a");
          for (let k = 0; k < 14; k++) { const ph = fract(T * (0.25 + hash(k, 200) * 0.3) + hash(k, 201)); d(X + mx + Math.round((hash(k, 202) - 0.5) * 22 + Math.sin(T * 2 + k) * 2), Y + ch - 4 - Math.round(ph * (ch - 5)), 1, 1, ph < 0.5 ? "#f6d27a" : "#a8642c"); }
        }
      });
    } };
}
function saloon() {
  /* personal: the one warm carriage. A long window, shelves of books behind it, plants, a stove pipe */
  const p = pen(160), { r, plate, rivets, grime, streaks, len } = p;
  const hull = "#4a3f3a", dark = "#372f2b";
  plate(3, BT, len - 6, 32, hull);
  r(1, BT - 3, len - 2, 3, "#2a2523");
  r(1, BT - 3, len - 2, 1, "#40393a");
  for (let i = 0; i < len - 2; i += 2) r(1 + i, BT - 4, 1, 1, "#2a2523");
  r(3, BT + 22, len - 6, 1, "#7d6a45");
  r(3, BT + 23, len - 6, 1, "#4f4330");
  const glow = [];
  r(12, BT + 5, 96, 14, "#191513");
  r(13, BT + 6, 94, 12, "#c79a4f");
  r(13, BT + 6, 94, 3, "#d9b066");
  glow.push([13, BT + 6, 94, 12, "#ffe9b0"]);
  for (let s = 0; s < 2; s++) { r(13, BT + 11 + s * 6, 52, 1, "#5a3f22"); for (let i = 0; i < 26; i++) { const h = 3 + Math.floor(hash(i, 50 + s) * 2); r(14 + i * 2, BT + 11 + s * 6 - h, 1, h, ["#6b2f28", "#2f4a55", "#3d5136", "#7a6a3a", "#44344f"][Math.floor(hash(i, 60 + s) * 5)]); } }
  r(72, BT + 11, 8, 7, "#5b2f2a");
  r(71, BT + 10, 10, 2, "#6d3a33");
  r(86, BT + 8, 1, 10, "#2a2523");
  r(84, BT + 7, 5, 2, "#f3dc9a");
  for (const px of [94, 100, 104]) { r(px, BT + 15, 3, 3, "#6d4a35"); r(px - 1, BT + 11, 1, 4, "#3f5a35"); r(px + 1, BT + 10, 1, 5, "#4c6b3f"); r(px + 3, BT + 12, 1, 3, "#3f5a35"); }
  for (const mx of [36, 60, 84]) r(mx, BT + 5, 1, 14, "#191513");
  r(11, BT + 4, 98, 1, "#5d514b");
  r(11, BT + 19, 98, 1, "#2a2422");
  for (const cx of [14, 104]) { r(cx, BT + 6, 3, 12, "#7a3f36"); r(cx, BT + 6, 1, 12, "#5b2f2a"); }                // curtains
  plate(118, BT + 3, 14, 28, "#41372f");
  r(121, BT + 6, 8, 8, "#191513");
  r(122, BT + 7, 6, 6, "#b88a45");
  glow.push([122, BT + 7, 6, 6, "#ffe9b0"]);
  r(129, BT + 18, 1, 2, "#a08a55");
  r(140, BT + 7, 9, 9, "#191513");
  r(141, BT + 8, 7, 7, "#b88a45");
  r(144, BT + 8, 1, 7, "#191513");
  glow.push([141, BT + 8, 7, 7, "#ffe9b0"]);
  rivets(5, BT + 28, len - 10, 5, hull);
  grime(3, BT, len - 6, 5, 70, "#332b27", "#57493f", 0.12);
  grime(3, BT + 20, len - 6, 12, 71, "#332b27", "#57493f", 0.12);
  streaks(3, BT + 24, len - 6, 7, 72, "#2e2622");
  r(30, BT - 13, 4, 11, "#211d1b");
  r(29, BT - 14, 6, 2, "#151312");
  r(60, BT - 6, 16, 3, "#2f2927");
  r(100, BT - 6, 16, 3, "#2f2927");
  const wheels = under(p);

  /* inside: a wall of books, an armchair and somebody in it, a stove, a watchmaker's bench, a wheel and a screen */
  const n = pen(len), R = n.r, F = BB - 2;
  shell(n, 3, len - 3, "#5a4032", "#6b4a30");
  for (let i = 0; i < len - 8; i += 6) R(5 + i, BT + 3, 1, 14, "#523a2d");
  R(3, BT + 17, len - 6, 1, "#7d6a45");
  R(3, BT + 18, len - 6, 10, "#4a342a");
  R(26, BT + 2, 3, 20, "#211d1b");
  R(22, F - 11, 11, 11, "#2a2523");
  R(22, F - 11, 11, 1, "#4a4340");
  R(24, F - 7, 7, 4, "#e08a3a");
  R(25, F - 6, 5, 2, "#f6d27a");
  R(38, BT + 4, 44, 24, "#3a2a1c");
  for (let s = 0; s < 4; s++) { R(38, BT + 9 + s * 6, 44, 1, "#5a3f22"); for (let i = 0; i < 21; i++) { const h = 3 + Math.floor(hash(i, 150 + s) * 2); if (hash(i, 170 + s) > 0.08) R(39 + i * 2, BT + 9 + s * 6 - h, 1, h, ["#8a3a30", "#3a5f6f", "#4f6a44", "#9a8548", "#5a4568", "#b9a98a"][Math.floor(hash(i, 160 + s) * 6)]); } }
  R(86, F - 10, 12, 8, "#6d3a33");
  R(86, F - 15, 3, 13, "#7d453d");
  R(85, F - 2, 14, 2, "#3a2a1c");
  person(R, 89, F - 18, "#3d4a5a", true);
  R(94, F - 12, 4, 3, "#e8dcc0");
  R(101, F - 9, 8, 1, "#5a3f22");
  R(104, F - 8, 1, 8, "#3a2a1c");
  R(104, F - 16, 1, 7, "#211d1b");
  R(102, F - 18, 5, 3, "#f6e3a0");
  R(112, F - 10, 20, 1, "#7d6a45");
  R(113, F - 9, 1, 9, "#3a2a1c");
  R(130, F - 9, 1, 9, "#3a2a1c");
  R(115, F - 13, 5, 3, "#c9b48a");
  n.disc(124, F - 13, 2, "#d8c9a0");
  R(124, F - 14, 1, 2, "#211d1b");
  R(127, F - 12, 3, 1, "#9aa3a7");
  n.disc(121, BT + 9, 3, "#e8dcc0");
  n.disc(121, BT + 9, 2, "#f4efe0");
  R(136, F - 12, 1, 12, "#22201d");
  n.disc(137, F - 13, 3, "#17181b");
  n.disc(137, F - 13, 2, "#3a3d42");
  n.disc(137, F - 13, 1, "#17181b");
  R(142, F - 19, 11, 8, "#0f1012");
  R(143, F - 18, 9, 6, "#34506a");
  R(143, F - 14, 9, 2, "#55504a");
  R(146, F - 15, 3, 1, "#d6452e");
  R(7, BT + 5, 12, 10, "#17130f");
  R(8, BT + 6, 10, 8, "#7a1f1a");
  n.disc(13, BT + 10, 2, "#e8dcc0");
  R(8, BT + 12, 10, 2, "#1b1b22");
  for (let i = 0; i < 28; i++) R(60 + i, F - 1, 1, 1, i % 4 < 2 ? "#7a3f36" : "#9a7a4c");
  return { id: "personal", ...p, inn: n, wheels, glow, stack: [32, BT - 14], thin: true,
    live(d, ox, oy, T) { const a = T * 0.8; d(ox + 121 + Math.round(Math.sin(a) * 2), oy + BT + 9 - Math.round(Math.cos(a) * 2), 1, 1, "#211d1b"); d(ox + 121, oy + BT + 9, 1, 1, "#211d1b"); if (hash(Math.floor(T * 8), 180) > 0.4) d(ox + 25 + (hash(Math.floor(T * 8), 181) * 5 | 0), oy + BB - 2 - 7, 1, 1, "#fff0b0"); } };
}
function caboose() {
  /* contact: the last one. A lookout on the roof, a mast that still transmits, a red lamp on the tail */
  const p = pen(132), { r, text, disc, plate, rivets, grime, streaks, len } = p;
  const hull = "#5a3b33", dark = "#432c27";
  plate(12, BT, len - 22, 32, hull);
  for (let i = 0; i < len - 22; i += 5) r(12 + i, BT + 2, 1, 28, dark);
  r(8, BT - 3, len - 14, 3, "#2b2221");
  r(8, BT - 3, len - 14, 1, "#453635");
  plate(46, BT - 13, 30, 11, hull);
  r(44, BT - 15, 34, 2, "#2b2221");
  const glow = [];
  for (const wx of [49, 59, 69]) { r(wx, BT - 11, 6, 6, "#181413"); r(wx + 1, BT - 10, 4, 4, "#b88a45"); glow.push([wx + 1, BT - 10, 4, 4, "#ffe9b0"]); }
  for (const wx of [22, 88]) { r(wx, BT + 6, 12, 9, "#181413"); r(wx + 1, BT + 7, 10, 7, "#b88a45"); r(wx + 1, BT + 7, 10, 2, "#d0a55c"); r(wx + 6, BT + 7, 1, 7, "#181413"); glow.push([wx + 1, BT + 7, 10, 7, "#ffe9b0"]); }
  plate(50, BT + 4, 22, 27, "#4b322c");
  r(54, BT + 14, 14, 3, "#181413");
  r(55, BT + 15, 12, 1, "#8f8a80");
  text(54, BT + 20, "MAIL", "#d8c8aa");
  rivets(14, BT + 29, len - 26, 5, hull);
  r(2, BB - 1, 12, 1, "#1c1e22");
  r(2, BT + 14, 1, 18, "#1c1e22");
  r(2, BT + 14, 10, 1, "#1c1e22");
  r(6, BT + 14, 1, 18, "#1c1e22");
  r(2, BT + 22, 10, 1, "#1c1e22");
  r(100, BT - 27, 1, 25, "#1c1a1a");
  r(97, BT - 20, 7, 1, "#1c1a1a");
  r(98, BT - 24, 5, 1, "#1c1a1a");
  r(28, BT - 9, 4, 7, "#211d1b");
  disc(12, BT + 8, 2, "#201413");
  grime(12, BT, len - 22, 32, 80, "#3a2622", "#694a40", 0.11);
  streaks(12, BT + 1, len - 22, 10, 81, "#33211d");
  const wheels = under(p, [18, len - 36]);

  /* inside: pigeonholes for the mail, a radio that is still on, a bunk, a stove */
  const n = pen(len), R = n.r, F = BB - 2;
  shell(n, 12, len - 10, "#4a3229", "#5a4030");
  R(16, BT + 5, 38, 20, "#2a1d17");
  for (let j = 0; j < 4; j++) for (let i = 0; i < 7; i++) { R(17 + i * 5 + 1, BT + 6 + j * 5, 4, 4, "#17100c"); if (hash(i + j * 9, 190) > 0.45) { R(17 + i * 5 + 1, BT + 8 + j * 5, 3, 2, "#e8dcc0"); if (hash(i + j * 9, 191) > 0.6) R(17 + i * 5 + 3, BT + 8 + j * 5, 1, 1, "#a8493a"); } }
  R(20, F - 6, 9, 6, "#8a7a5a");
  R(21, F - 8, 7, 2, "#8a7a5a");
  R(23, F - 9, 3, 1, "#5a4d38");
  R(60, F - 10, 24, 1, "#7d6a45");
  R(61, F - 9, 1, 9, "#3a2a1c");
  R(82, F - 9, 1, 9, "#3a2a1c");
  R(62, F - 18, 14, 8, "#22252a");
  R(62, F - 18, 14, 1, "#3d4147");
  R(64, F - 16, 6, 3, "#c9a257");
  n.disc(73, F - 14, 1, "#9aa3a7");
  R(77, F - 26, 1, 16, "#17181b");
  R(78, F - 12, 4, 2, "#e8dcc0");
  person(R, 68, F - 15 - 10, "#5a4a3c", false);
  R(90, F - 8, 28, 2, "#3a2a1c");
  R(90, F - 12, 28, 4, "#7a6a5a");
  R(90, F - 12, 6, 3, "#d6d0c0");
  R(90, F - 20, 28, 1, "#3a2a1c");
  R(90, F - 24, 28, 4, "#5a6a7a");
  R(117, F - 24, 1, 24, "#3a2a1c");
  R(100, BT + 2, 1, 6, "#17130f");
  R(98, BT + 8, 5, 3, "#f0c860");
  return { id: "contact", ...p, inn: n, wheels, glow, blink: [[100, BT - 28, "#e0c36a", 1.6], [12, BT + 8, "#d6452e", 0.9]],
    live(d, ox, oy, T) { if (Math.sin(T * 5) > 0) d(ox + 72, oy + BB - 2 - 17, 1, 1, "#7fd08a"); d(ox + 64 + Math.round(fract(T * 0.3) * 5), oy + BB - 2 - 16, 1, 3, "#7a1f1a"); } };
}

/* front of the train first. Each one names the section of the page it carries. */
const CARS = [locomotive, recorder, boxcar, flatcar, saloon, caboose].map((make) => make());
let u = 0;
for (const car of CARS) {
  car.late.forEach((f) => f());
  if (car.inn) car.inn.late.forEach((f) => f());
  if (car.always) { car.x.drawImage(car.inn.c, 0, 0); car.show = car.live; car.inn = null; }
  car.open = 0;
  car.u0 = u;
  car.mid = u + car.len / 2;
  u += car.len + 2;
  /* where snow can lie: the top pixel of each column, if there is something solid under it */
  const d = car.x.getImageData(0, 0, car.len, SH).data, tops = [];
  for (let i = 0; i < car.len; i++) { let y = 0; while (y < SH && !d[(y * car.len + i) * 4 + 3]) y++; tops.push(y < BT + 6 && d[((y + 3) * car.len + i) * 4 + 3] && d[((y + 1) * car.len + (i ? i - 1 : 1)) * 4 + 3] ? y : -1); }
  car.tops = tops;
}

/* ── clouds: painted once on a strip that wraps, in neutral tones, and laid over whatever sky the season gives ── */
const CW = 1024, CH = 96;
function cloudStrip(seed, scale, cover) {
  const c = document.createElement("canvas");
  c.width = CW;
  c.height = CH;
  const x = c.getContext("2d"), im = x.createImageData(CW, CH), d = im.data;
  const per = Math.round(CW * scale);
  const pn = (a, b, s) => { const i = Math.floor(a), j = Math.floor(b), f = a - i, h = b - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h), k = (ii, jj) => hash(mod(ii, per) + jj * 57.3, s); return (k(i, j) * (1 - u) + k(i + 1, j) * u) * (1 - v) + (k(i, j + 1) * (1 - u) + k(i + 1, j + 1) * u) * v; };
  for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) {
    const v = pn(i * scale, j * scale * 3.2, seed) * 0.6 + pn(i * scale * 2, j * scale * 6.4, seed + 1) * 0.28 + pn(i * scale * 4, j * scale * 12.8, seed + 2) * 0.12;
    const thr = cover + (j / CH) * 0.22, o = (j * CW + i) * 4;
    if (v < thr || (v < thr + 0.02 && ((i + j) & 1))) continue;
    /* lit on top, heavy underneath */
    const under = pn(i * scale, (j + 5) * scale * 3.2, seed) * 0.6 + pn(i * scale * 2, (j + 5) * scale * 6.4, seed + 1) * 0.28 < thr + 0.03 - 0.12 * 0.5;
    const t = under ? 96 : v > thr + 0.1 ? 232 : v > thr + 0.05 || ((i + j) & 1) ? 204 : 178;
    d[o] = t; d[o + 1] = t + 2; d[o + 2] = t + 6; d[o + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  return c;
}
const CLOUDS = [cloudStrip(300, 0.02, 0.52), cloudStrip(310, 0.035, 0.56)];

/* ── the page around it ── */
const panels = [...document.querySelectorAll("[data-car]")], stops = [...document.querySelectorAll(".stops button")], sheet = document.querySelector(".manifest");
let cam = CARS[0].mid, want = cam, sel = -1, idle = 0, zoom = 0;
function show(i) {
  sel = i;
  panels.forEach((p) => { p.hidden = p.dataset.car !== CARS[i].id; });
  stops.forEach((b, k) => b.setAttribute("aria-current", String(k === i)));
  document.body.dataset.at = CARS[i].id;
  sheet.scrollTop = 0;
  more();
  if (sheet.animate && !calm) sheet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: "ease-out" });
}
/* the text fades out at its lower edge for as long as there is more of it */
function more() { sheet.toggleAttribute("data-more", sheet.scrollTop + sheet.clientHeight < sheet.scrollHeight - 6); }
sheet.addEventListener("scroll", more, { passive: true });
addEventListener("resize", more);
const lo = CARS[0].mid, hi = CARS[CARS.length - 1].mid;
const heading = () => { let b = 0; CARS.forEach((c, i) => { if (Math.abs(c.mid - want) < Math.abs(CARS[b].mid - want)) b = i; }); return b; };
const go = (i) => { want = CARS[clamp(i, 0, CARS.length - 1)].mid; };
stops.forEach((b, i) => b.addEventListener("click", () => go(i)));
/* the wheel moves one carriage per gesture. A trackpad keeps sending the tail of a swipe long after the fingers
   have left, so after a step nothing more is taken until the wheel has been quiet for a moment. */
let wheelSum = 0, wheelAt = 0, wheelHold = false, sheetAt = 0;
addEventListener("wheel", (e) => {
  /* over the text, the wheel reads the text for as long as there is more of it that way */
  if (e.target.closest && e.target.closest(".manifest") && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
    const more = e.deltaY > 0 ? sheet.scrollTop + sheet.clientHeight < sheet.scrollHeight - 1 : sheet.scrollTop > 0;
    if (more) { sheetAt = performance.now(); return; }
    /* at the end of the text the same swipe must not carry on into the train: it takes a fresh one, after a pause */
    if (performance.now() - sheetAt < 700) { sheetAt = performance.now(); e.preventDefault(); return; }
  }
  e.preventDefault();
  const now = performance.now(), quiet = now - wheelAt;
  wheelAt = now;
  if (wheelHold && e.deltaMode !== 1) { if (quiet < 160) return; wheelHold = false; wheelSum = 0; }
  if (quiet > 300) wheelSum = 0;
  const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? -e.deltaX : e.deltaY;
  /* a mouse wheel turns in notches, each a large whole step: every notch is a carriage, a quick spin is several */
  if (e.deltaMode === 1 || (Math.abs(delta) >= 90 && Number.isInteger(delta) && quiet > 90)) { go(heading() + Math.sign(delta)); wheelSum = 0; return; }
  wheelSum += delta;
  if (Math.abs(wheelSum) > 36) { go(heading() + Math.sign(wheelSum)); wheelSum = 0; wheelHold = true; }
}, { passive: false });
/* arrows walk the train, unless the reader is in the text, where up and down belong to the text */
addEventListener("keydown", (e) => {
  const inText = e.target.closest && e.target.closest(".manifest, input, textarea, select");
  const step = e.key === "ArrowLeft" ? 1 : e.key === "ArrowRight" ? -1 : inText ? 0 : e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
  if (!step || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  go(heading() + step);
});
/* dragging holds the train under the finger. Let go and it carries on a little the way it was thrown, then settles
   on the nearest carriage. Past either end it gives, and comes back. */
let dragX = null, dragV = 0, dragT = 0;
const perPx = () => 1 / (scale * (1 + zoom * (ZOOM - 1)));
const endDrag = () => { if (dragX == null) return; dragX = null; want = clamp(cam + dragV * 0.22, lo, hi); };
cv.addEventListener("pointerdown", (e) => { if (e.button) return; dragX = e.clientX; dragV = 0; dragT = performance.now(); cv.setPointerCapture(e.pointerId); });
cv.addEventListener("pointermove", (e) => {
  if (dragX == null) return;
  const d = (e.clientX - dragX) * perPx(), now = performance.now(), over = want + d < lo || want + d > hi;
  want += over ? d * 0.35 : d;
  dragV = dragV * 0.6 + (d / Math.max(0.008, (now - dragT) / 1000)) * 0.4;
  dragX = e.clientX;
  dragT = now;
});
for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) cv.addEventListener(ev, endDrag);

/* the canvas is drawn for the wide view. Closing in on a carriage is the same picture, enlarged about the rail. */
let W = 0, H = 0, R = 0, HZ = 0, scale = 2, ZOOM = 1.5, side = false;
function resize() {
  scale = Math.max(2, Math.round(innerHeight / 400));
  W = cv.width = Math.ceil(innerWidth / scale);
  const VH = Math.ceil(innerHeight / scale);           // what the window shows; the canvas carries a third more ground below it
  H = cv.height = VH + Math.ceil(VH * 0.34);
  cv.style.width = W * scale + "px";
  cv.style.height = H * scale + "px";
  R = Math.round(VH * 0.6);                        // the rail: low in the wide view
  HZ = R - 30;                                       // the horizon, a little above it
  side = innerWidth >= 1100;                         // room for the text beside the carriage
  /* close enough that the longest carriage fills the room it has, and still a whole number of screen pixels each */
  ZOOM = Math.max(scale, Math.min(scale * 2, Math.floor((innerWidth * (side ? 0.56 : 0.98)) / 216))) / scale;
  document.body.classList.toggle("side", side);
  g.imageSmoothingEnabled = false;
}
addEventListener("resize", resize);
resize();

let out = g;                                           // where rect() draws: the picture, or for a moment one of the strips below
const rect = (x, y, w, h, c) => { out.fillStyle = c; out.fillRect(x, y, w, h); };

/* The far layers hardly change from one frame to the next: the land there moves a pixel every so often, and the light
   turns over minutes. So each is kept on a strip of its own, as wide as the picture and wrapped round. Only the columns
   that have just come into view are drawn, and a few of the old ones every frame, to keep up with the season. */
const strips = {};
function strip(name, off, h, column) {
  let s = strips[name];
  if (!s || s.c.width !== W || s.c.height !== h) { const c = document.createElement("canvas"); c.width = W; c.height = h; s = strips[name] = { c, x: c.getContext("2d"), at: null, turn: 0 }; }
  const col = (wx) => { const x = mod(wx, W); s.x.clearRect(x, 0, 1, h); column(wx, x); };
  const fresh = s.at === null || Math.abs(off - s.at) >= W, a = fresh || off < s.at ? off : s.at + W, b = fresh || off >= s.at ? off + W : s.at;
  out = s.x;
  for (let wx = a; wx < b; wx++) col(wx);
  for (let i = Math.ceil(W / 50); i > 0; i--) { s.turn = (s.turn + 1) % W; col(off + s.turn); }
  out = g;
  s.at = off;
  const x0 = mod(off, W);
  g.drawImage(s.c, x0, 0, W - x0, h, 0, 0, W - x0, h);
  if (x0) g.drawImage(s.c, 0, 0, x0, h, W - x0, 0, x0, h);
}

/* ── the lake ──
   The line runs along the shore of one. Two textures for its surface, drawn once and slid along a row at a time, the
   near rows faster: what lies on the ice (blown snow, cracks) and what moves on open water (short bright and dark dashes). */
const LW = 1024, LH = 340;
function lakeSkin(kind) {
  const c = document.createElement("canvas");
  c.width = LW;
  c.height = LH;
  const x = c.getContext("2d"), px = (a, b, w, col) => { x.fillStyle = col; x.fillRect(mod(a, LW), b, w, 1); };
  const wrap = (v, y, cells, sd) => { const u = v / LW * cells, i = Math.floor(u), f = u - i, e = f * f * (3 - 2 * f), j = Math.floor(y), k = y - j, w = k * k * (3 - 2 * k), at = (a, b) => hash(mod(a, cells) + b * 57, sd); return (at(i, j) * (1 - e) + at(i + 1, j) * e) * (1 - w) + (at(i, j + 1) * (1 - e) + at(i + 1, j + 1) * e) * w; };
  if (kind === "ice") {
    for (let y = 0; y < LH; y++) {
      const t = y / LH, v = Math.pow(t, 0.62) * 15;                // rows bunch up towards the far shore
      for (let i = 0; i < LW; i++) {
        const k = wrap(i, v, 9, 300) * 0.6 + wrap(i, v * 2.1, 23, 301) * 0.28 + wrap(i, v * 4.3, 61, 302) * 0.12, d = k - 0.555;
        if (d > 0.03 || (d > 0 && ((i + y) & 1) === 0)) px(i, y, 1, d > 0.1 ? "rgba(236,240,244,.9)" : "rgba(222,228,234,.7)");
        else if (d < -0.2 && hash(i * 3 + y * 131, 303) > 0.985) px(i, y, 2, "rgba(236,240,244,.35)");
      }
    }
    for (let k = 0; k < 26; k++) {                                  // cracks: long, flat, forking once
      let a = hash(k, 310) * LW, b = 6 + Math.pow(hash(k, 311), 1.5) * (LH - 20), run = 60 + hash(k, 312) * 160, dy = (hash(k, 313) - 0.5) * 0.5;
      for (let i = 0; i < run; i++) { if (hash(i >> 3, 314 + k) > 0.7) dy = (hash(i >> 3, 350 + k) - 0.5) * 0.9; b += dy; if (b < 2 || b > LH - 2) break; px(a + i | 0, b | 0, 1, "rgba(24,32,42,.5)"); if (i & 1) px(a + i | 0, (b | 0) + 1, 1, "rgba(240,244,248,.4)"); }
    }
  } else for (let y = 1; y < LH; y++) {
    const n = 26 - 14 * (y / LH);
    for (let k = 0; k < n; k++) { const h1 = hash(k * 7 + y * 91, 320), w = 1 + (hash(k, y) * (2 + y * 0.05) | 0); px(h1 * LW | 0, y, w, hash(k + y * 13, 321) > 0.45 ? `rgba(226,232,236,${0.16 + 0.3 * hash(k, 322 + y)})` : "rgba(12,16,20,.28)"); }
  }
  return c;
}
let ICE = null, WAVES = null;
const mirror = document.createElement("canvas"), mg = mirror.getContext("2d");
/* what somebody left out there: a boat, a landing stage, a line of posts, a fishing hut with its lamp on */
function lakeThing(kind, x, y, ice, k) {
  const wood = "#3a322b", woodL = "#5d5145", dark = "#1b1a1a";
  if (kind === 0) {
    rect(x - 11, y - 4, 23, 1, woodL); rect(x - 10, y - 3, 21, 1, wood); rect(x - 8, y - 2, 17, 1, wood); rect(x - 6, y - 1, 13, 1, dark);
    rect(x - 12, y - 5, 2, 1, woodL); rect(x + 11, y - 5, 2, 1, woodL); rect(x - 2, y - 5, 5, 1, dark); rect(x + 4, y - 7, 9, 1, woodL);
    if (ice > 0.4) { rect(x - 9, y - 5, 6, 1, "#e4e7ea"); rect(x + 4, y - 5, 5, 1, "#d3d8dd"); }
  } else if (kind === 1) {
    for (let i = 0; i < 7; i++) { rect(x - 24 + i * 8, y - 6, 2, 8 + (hash(k, 330 + i) * 3 | 0), dark); if (i !== 4) { rect(x - 25 + i * 8, y - 7, 9, 2, wood); rect(x - 25 + i * 8, y - 7, 9, 1, ice > 0.4 ? "#dfe3e7" : woodL); } }
    rect(x + 23, y - 14, 1, 8, dark); rect(x + 21, y - 15, 4, 2, "#2b2623"); rect(x + 22, y - 13, 2, 2, "#e8c46a");
  } else if (kind === 2) for (let i = 0; i < 9; i++) { const h = 3 + (hash(k, 340 + i) * 6 | 0); rect(x - 32 + i * 8, y - h, 1, h + 1, dark); if (ice > 0.4) rect(x - 32 + i * 8, y - h - 1, 1, 1, "#e4e7ea"); }
  else if (ice > 0.6) {
    rect(x - 7, y - 13, 15, 13, wood); for (let i = 0; i < 15; i += 3) rect(x - 7 + i, y - 13, 1, 13, "#2d2621");
    for (let i = 0; i < 5; i++) rect(x - 9 + i, y - 14 - i, 19 - i * 2, 1, i < 2 ? "#cfd5da" : "#e4e7ea");
    rect(x - 4, y - 9, 4, 4, "#f0c860"); rect(x - 2, y - 9, 1, 4, wood); rect(x + 3, y - 9, 3, 9, dark); rect(x + 4, y - 22, 1, 5, dark);
    rect(x - 7, y, 8, 1, "#d9b965");
  }
}
/* What a billboard still shows: five faded pictures, 32 by 16, one for each world there is to visit. */
const BOARD = [
  (i, j) => { const d = (i - 22) ** 2 + (j - 6) ** 2; return j > 10 ? (((i * 3 + j * 5) % 7) < 2 ? "#a8876a" : "#3f4a5c") : j > 8 - 3 * Math.abs(Math.sin(i * 0.33)) ? "#4a4150" : d < 11 ? "#e6c08a" : j < 4 ? "#6b6f8c" : "#b08a78"; },        // dusk over water
  (i, j) => (j % 3 === 1 && i > 2 && i < 5 + (hash(j, 360) * 22 | 0) ? (j === 4 ? "#d8c94a" : "#5f9a78") : j === 13 && i > 2 && i < 6 ? "#d8c94a" : "#14191a"),          // a terminal
  (i, j) => { const w = 7 - Math.abs(j - 8) * 0.9; return Math.abs(i - 16) < w * 0.6 ? (i < 15 ? "#bfe0e6" : i < 17 ? "#86b6cc" : "#4f7fa6") : i === 1 || i === 30 || j === 1 || j === 14 ? "#c6cad6" : j < 8 ? "#28346e" : "#1c2450"; },   // a crystal in a blue window
  (i, j) => { const y = 8 + Math.round(Math.sin(i * 0.55) * 4.4 * Math.exp(-((i - 16) ** 2) / 120)); return j === y ? "#f0a53c" : j === 8 && i % 2 ? "#7a2c20" : i % 8 === 0 || j % 5 === 3 ? "#2a1d1a" : "#170f0e"; },   // a waveform
  (i, j) => (j > 12 ? "#8d9296" : j === 12 ? "#2a2c30" : j > 6 && j < 12 && i > 5 && i < 28 ? (j === 8 && i % 5 < 2 ? "#e0b84a" : "#3c4046") : (i > 23 && i < 26 && j > 3) ? "#2a2c30" : i < 24 && j < 5 && i > 8 && hash(i + j * 9, 361) > 0.4 ? "#6b6d72" : "#a9adb0"),   // a train
];

/* the line is cut into stretches. Some have a tunnel in them, some a bridge over water, some nothing. */
const STRETCH = 5200;
function featureNear(wx) {
  const s = Math.floor(wx / STRETCH);
  for (const k of [s - 1, s, s + 1]) {
    const forced = k === 0 && (q.has("tunnel") ? "tunnel" : q.has("bridge") ? "bridge" : null), pick = hash(k, 9);
    const type = forced || (pick < 0.3 ? null : pick < 0.66 ? "tunnel" : "bridge");
    if (!type) continue;
    const a = k * STRETCH + (forced ? 300 : 1700 + Math.floor(hash(k, 10) * 1500)), b = a + 700 + Math.floor(hash(k, 11) * 1000);
    if (wx > a - 900 && wx < b + 900) return { type, a, b };
  }
  return null;
}

const smoke = [], spray = [], fall = [];
for (let i = 0; i < 320; i++) fall.push([Math.random(), Math.random(), 0.5 + Math.random() * 0.5, Math.random()]);
let last = performance.now(), dist = 0, T = 0;

/* things that stand in the middle distance: what people built and left */
function relic(kind, x, by, col, colL, k) {
  if (kind === 0) {                                   // a pylon, and the lines sagging to the next
    for (let i = 0; i < 26; i++) { const w = 1 + ((26 - i) / 7 | 0); rect(x - w, by - i, 1, 1, col); rect(x + w, by - i, 1, 1, col); if (i % 5 === 0) rect(x - w, by - i, w * 2 + 1, 1, col); else if (i % 5 === 2) rect(x, by - i, 1, 1, col); }
    rect(x - 6, by - 22, 13, 1, col);
    rect(x - 4, by - 26, 9, 1, col);
  } else if (kind === 1) {                            // a wind turbine that lost a blade
    rect(x, by - 24, 1, 24, colL);
    rect(x - 1, by - 25, 3, 2, colL);
    for (let i = 1; i < 10; i++) { rect(x + i, by - 24 - (i * 0.7 | 0), 1, 1, colL); if (i < 6) rect(x - (i * 0.5 | 0), by - 24 + i, 1, 1, colL); }
  } else if (kind === 2) {                            // a water tower
    rect(x - 4, by - 18, 9, 7, col);
    rect(x - 5, by - 19, 11, 1, colL);
    rect(x - 3, by - 11, 1, 11, col);
    rect(x + 3, by - 11, 1, 11, col);
    for (let i = 0; i < 10; i += 3) rect(x - 2 + (i % 2), by - 9 + i, 5, 1, col);
  } else if (kind === 3) {                            // a house with half a roof
    rect(x - 6, by - 7, 13, 7, col);
    for (let i = 0; i < 7; i++) rect(x - 6 + i, by - 8 - i + (i > 4 ? 2 : 0), 1, 1 + i, col);
    rect(x + 4, by - 12, 2, 5, col);
    rect(x - 3, by - 4, 2, 2, colL);
  } else {                                            // chimneys of a works, one of them broken
    rect(x - 5, by - 22, 3, 22, col);
    rect(x + 2, by - 14 - (hash(k, 71) * 6 | 0), 3, 20, col);
    rect(x - 8, by - 6, 16, 6, col);
    rect(x - 5, by - 22, 3, 1, colL);
  }
}

function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);       // the first frame can carry a time from before the script ran
  last = now;
  T += dt;
  dist += SPEED * dt;
  const p = yearAt(T), sky = mix(p.top, p.bot, 0.7);
  /* weather drifts on its own clock: how thick the air is, how much cloud, how hard it is coming down */
  const haze = 0.2 + 0.5 * n1(T * 0.03, 40), heavy = clamp(n1(T * 0.045, 41) * 1.5 - 0.2) * p.fallAmt, cloud = 0.35 + 0.6 * n1(T * 0.02, 42);
  const veil = (c, depth) => css(mix(c, sky, clamp(haze * depth)));

  /* the camera along the train, and how far it has closed in */
  idle += dt;
  if (dragX == null) want += (CARS[heading()].mid - want) * Math.min(1, dt * 14);
  /* held, the train is under the finger; let go, it walks: unhurried, a platform's pace. Reduced motion: it is just there */
  cam = dragX != null || calm ? want : cam + (want - cam) * Math.min(1, dt * 2.6);
  let here = 0;
  CARS.forEach((c, i) => { if (Math.abs(c.mid - cam) < Math.abs(CARS[here].mid - cam)) here = i; });
  if (here !== sel) show(here);
  const near = clamp((cam - lo) / (CARS[1].mid - lo));
  zoom = calm ? ease(near) : zoom + (ease(near) - zoom) * Math.min(1, dt * 3);
  const z = 1 + zoom * (ZOOM - 1), fx = 0.5 + zoom * ((side ? 0.33 : 0.5) - 0.5), fy = R * scale / innerHeight + zoom * ((side ? 0.6 : 0.45) - R * scale / innerHeight);
  cv.style.transform = `translate(${Math.round(innerWidth * fx - (W / 2) * scale * z)}px, ${Math.round(innerHeight * fy - R * scale * z)}px) scale(${z})`;
  CARS.forEach((c, i) => { const t = i === here && i > 0 && Math.abs(c.mid - cam) < 30 && zoom > 0.8 ? 1 : 0; c.open += (t - c.open) * Math.min(1, dt * (t ? 2.2 : 6)); });
  /* world x under screen column 0, at the depth of the track. Walking the camera back along the train also moves the land. */
  const X0 = Math.floor(dist - cam);
  const feat = featureNear(X0 + W / 2), fa = feat ? feat.a - X0 : 0, fb = feat ? feat.b - X0 : -1;
  const tunnel = feat && feat.type === "tunnel", bridge = feat && feat.type === "bridge";

  /* sky: bands, each row nudged so the steps break up */
  for (let y = 0; y <= HZ; y++) rect(0, y, W, 1, css(mix(p.top, p.bot, Math.round(clamp(y / HZ + ((y & 1) - 0.5) * 0.06) * 13) / 13)));
  /* a sun that never quite gets through */
  const sx = Math.round(W * 0.74), sy = Math.round(HZ * 0.3);
  for (let dy = -11; dy <= 11; dy++) for (let dx = -11; dx <= 11; dx++) { const d = dx * dx + dy * dy; if (d < 34 || (d < 78 && ((dx + dy) & 1) === 0) || (d < 124 && ((dx & 1) === 0 && (dy & 1) === 0))) rect(sx + dx, sy + dy, 1, 1, css(mix(p.bot, [255, 244, 214], d < 34 ? 0.55 : d < 78 ? 0.26 : 0.14))); }
  /* two decks of cloud, the nearer one faster */
  CLOUDS.forEach((c, i) => {
    const off = mod(Math.floor(X0 * (0.012 + i * 0.012) + T * (2 + i * 3)), CW), y = i ? Math.round(HZ * 0.14) : -6;
    g.globalAlpha = clamp(cloud * (i ? 0.5 : 0.75));
    for (let x = -off; x < W; x += CW) g.drawImage(c, x, y);
    g.globalAlpha = 1;
  });

  /* two ranges of mountains. Light comes from the right: a slope falling to the right is lit, the other is in shade.
     Snow lies above a line that comes down in winter, and thins to nothing along its lower edge. */
  for (const [f, sc, base, amp, seed, depth] of [[0.022, 0.0052, 34, 78, 1, 1.0], [0.045, 0.0085, 14, 58, 5, 0.62]]) {
    const off = Math.floor(X0 * f), col = seed === 1 ? p.far : p.rock, ridge = (v, sd) => 1 - Math.abs(2 * n1(v, sd) - 1), big = (wx) => base + amp * (0.55 * ridge(wx * sc, seed) + 0.3 * ridge(wx * sc * 2.3 + 7, seed + 1) + 0.15 * ridge(wx * sc * 5.1, seed + 2)), hOf = (wx) => big(wx) + 3 * n1(wx * 0.09, seed + 3);
    const line = (seed === 1 ? 92 : 66) - (seed === 1 ? 46 : 38) * p.snow;
    const snowL = veil(WHITE, depth * 0.8), snowD = veil(mix(WHITE, col, 0.42), depth * 0.8), rockL = veil(mix(col, [255, 250, 240], 0.12), depth), rockD = veil(mix(col, INK, 0.2), depth);
    strip("range" + seed, off, HZ + 1, (wx, x) => {
      /* which way a face looks is read from the broad shape of the range, a little further along for every step
         down the slope: that is what makes the shade run diagonally off each summit, the way spurs do */
      const h = hOf(wx), top = Math.round(HZ - h);
      const steep = Math.abs(big(wx + 4) - big(wx - 4)) > 3;
      const snowH = Math.round(h - line + 9 * n1(wx * 0.045, seed + 7) - (steep ? 6 : 0));
      for (let d = 0; top + d <= HZ; d += 3) {
        const sx = wx - d * 0.9, lit = big(sx + 4) - big(sx - 4) < -0.3, inSnow = d < snowH || (d < snowH + 4 && ((wx + d) & 1) === 0);
        rect(x, top + d, 1, Math.min(3, HZ - top - d + 1), inSnow ? (lit ? snowL : snowD) : lit ? rockL : rockD);
      }
    });
  }
  /* what is left of a city, a long way off: blocks with their windows out, a few towers, a crane nobody lowered */
  {
    const off = Math.floor(X0 * 0.075), col = veil(p.city, 0.85), colD = veil(mix(p.city, INK, 0.25), 0.8), colL = veil(mix(p.city, sky, 0.3), 0.8);
    strip("city", off, HZ + 1, (wx, x) => {
      const cell = Math.floor(wx / 7), cx = wx - cell * 7, zone = clamp(n1(cell * 0.02, 5) * 3.6 - 2.0);
      if (zone <= 0 || cx === 6) return;
      let h = Math.round((7 + 44 * hash(cell, 6) * hash(cell, 61) + (hash(cell, 65) > 0.93 ? 26 : 0)) * zone);
      if (hash(cell, 7) > 0.55) h -= Math.round(cx * hash(cell, 8) * 2.4);           // a broken top
      if (h < 3) return;
      const top = HZ - h;
      rect(x, top, 1, h + 1, cx === 0 ? colL : cx === 5 ? colD : col);
      if (cx % 2 === 1) for (let y = top + 2; y < HZ - 1; y += 3) { const lit = hash(cell * 31 + cx * 7 + y, 62); rect(x, y, 1, 1, lit > 0.985 ? "#d0a85c" : lit > 0.3 ? colD : col); }
      if (hash(cell, 64) > 0.94 && cx === 3) rect(x, top - 10, 1, 10, colD);         // a mast
      if (hash(cell, 66) > 0.965 && zone > 0.5) { if (cx === 2) rect(x, top - 16, 1, 16, colD); rect(x, top - 16, 1, 1, colD); if (cx === 5) rect(x, top - 15, 1, 5, colD); }   // a crane
    });
  }
  /* hills, with what was built on them */
  {
    const off = Math.floor(X0 * 0.16), col = veil(p.mid, 0.55), relCol = veil(mix(p.mid, INK, 0.45), 0.5), relL = veil(mix(p.mid, INK, 0.25), 0.5);
    const hOf = (wx) => 7 + 26 * fbm(wx * 0.013, 12);
    for (let k = Math.floor((off - 20) / 96); k <= Math.floor((off + W + 20) / 96); k++) {
      if (hash(k, 70) < 0.45) continue;
      const wx = k * 96 + Math.floor(hash(k, 72) * 60), kind = Math.floor(hash(k, 73) * 5);
      relic(kind, wx - off, Math.round(HZ - hOf(wx)) + 1, relCol, relL, k);
      if (kind === 0 && hash(k + 1, 70) >= 0.45 && Math.floor(hash(k + 1, 73) * 5) === 0) { const wx2 = (k + 1) * 96 + Math.floor(hash(k + 1, 72) * 60), y1 = HZ - hOf(wx) - 21, y2 = HZ - hOf(wx2) - 21; for (let i = 0; i < wx2 - wx; i += 2) { const f = i / (wx2 - wx); rect(wx - off + i, Math.round(y1 + (y2 - y1) * f + Math.sin(f * Math.PI) * 6), 1, 1, relCol); } }
    }
    const colD = veil(mix(p.mid, INK, 0.1), 0.55), snow = veil(WHITE, 0.45), fleck = veil(mix(p.mid, INK, 0.16), 0.5);
    strip("hills", off, HZ + 3, (wx, x) => {
      const h = hOf(wx), top = Math.round(HZ - h), lit = hOf(wx + 2) < h;
      rect(x, top, 1, HZ - top + 2, lit ? col : colD);
      if (p.snow > 0.3 && hash(wx, 13) < p.snow * 0.6) rect(x, top, 1, 1 + (hash(wx, 14) > 0.6 ? 1 : 0), snow);
      if (hash(wx, 17) > 0.9) rect(x, top + 2 + (hash(wx, 18) * 5 | 0), 1, 1, fleck);
    });
  }
  /* a line of trees, some of them only trunks */
  {
    const off = Math.floor(X0 * 0.3), col = veil(p.wood, 0.32), colD = veil(mix(p.wood, INK, 0.2), 0.3);
    const snow = veil([214, 218, 222], 0.3);
    strip("trees", off, HZ + 4, (wx, x) => {
      const cell = Math.floor(wx / 7), ph = (wx - cell * 7) / 7, base = Math.round(3 + 8 * fbm(wx * 0.03, 14)), kind = hash(cell, 15);
      const spike = kind > 0.3 ? Math.round((1 - Math.abs(ph - 0.5) * 2) * (5 + 9 * hash(cell, 16))) : kind > 0.12 && wx - cell * 7 === 3 ? 6 + (hash(cell, 19) * 8 | 0) : 0, top = HZ - base - spike;
      rect(x, top, 1, HZ - top + 3, ph > 0.5 ? colD : col);
      if (p.snow > 0.3 && spike > 3 && ph > 0.5 && ((wx + top) & 1)) rect(x, top + 1, 1, 2, snow);
    });
  }
  /* the ground, lighter far off, with furrows and patches that keep their place */
  for (let y = HZ + 2; y < R + 2; y++) { const t = (y - HZ - 2) / (R - HZ); rect(0, y, W, 1, veil(mix(p.ground, p.near, t), 0.25 - 0.2 * t)); }
  for (let y = HZ + 4; y < R; y += 3) {
    const t = (y - HZ) / (R - HZ), off = Math.floor(X0 * (0.34 + 0.6 * t));
    for (let x = 0; x < W; x++) { const k = hash((x + off) * 0.37 | 0, 80 + y); if (k > 0.82) rect(x, y, 1, 1, veil(mix(p.ground, k > 0.93 ? INK : p.leaf, 0.3), 0.2)); else if (p.snow > 0.4 && k < 0.05) rect(x, y, 2, 1, veil(mix(p.near, INK, 0.12), 0.2)); }
  }
  /* trees near the line */
  {
    const f = 0.62, off = Math.floor(X0 * f);
    for (let k = Math.floor((off - 30) / 46); k <= Math.floor((off + W + 30) / 46); k++) {
      if (hash(k, 20) < 0.42) continue;
      const wxk = k * 46 + Math.floor(hash(k, 21) * 30), x = wxk - off, by = R - 7 - (hash(k, 22) * 10 | 0), th = 18 + (hash(k, 23) * 22 | 0), kind = hash(k, 24);
      if (bridge && x + off * (1 / f - 1) > fa - 40 && x < fb + 40 && x > fa - 30) continue;
      const trunk = css(mix(p.wood, INK, 0.5)), leaf = css(mix(p.leaf, p.wood, hash(k, 25) * 0.4)), leafD = css(mix(mix(p.leaf, p.wood, 0.5), INK, 0.2));
      if (kind < 0.4) {
        rect(x, by - th, 1, th, trunk);
        if (th > 26) rect(x + 1, by - (th >> 1), 1, th >> 1, trunk);
        for (let b = 0; b < 5; b++) { const yy = by - th + 3 + b * 4, dir = b & 1 ? 1 : -1, bl = 3 + (hash(k, 26 + b) * 6 | 0); for (let i = 1; i <= bl; i++) { rect(x + dir * i, yy - (i >> 1), 1, 1, trunk); if (i === bl - 1 && bl > 5) rect(x + dir * i, yy - (i >> 1) - 2, 1, 2, trunk); } }
      } else if (kind < 0.75) {
        rect(x, by - 4, 1, 4, trunk);
        for (let i = 0; i < th - 3; i++) { const w = 1 + ((i % 6) * 0.9 + i * 0.12 | 0); rect(x - w, by - th + i, w * 2 + 1, 1, css(mix(p.wood, [16, 22, 20], 0.25))); rect(x + 1, by - th + i, w, 1, css(mix(p.wood, [10, 14, 13], 0.45))); if (p.snow > 0.4 && i % 6 === 0) rect(x - w, by - th + i, w + 1, 1, "#d7dadd"); }
      } else {
        rect(x, by - (th >> 1), 1, th >> 1, trunk);
        rect(x - 1, by - 2, 3, 2, trunk);
        const full = clamp(1.2 - p.snow * 1.4);
        for (let dy = -7; dy <= 5; dy++) for (let dx = -8; dx <= 8; dx++) if (dx * dx * 0.6 + dy * dy < 34 && hash(dx * 7 + dy * 31 + k * 3, 27) < 0.22 + full * 0.72) rect(x + dx, by - (th >> 1) - 3 + dy, 1, 1, full > 0.2 ? (dx > 1 || dy > 2 ? leafD : leaf) : trunk);
      }
    }
  }
  /* poles along the line, the wire they still carry, and now and then something bigger */
  {
    const POLE = 168;
    for (let k = Math.floor((X0 - 20) / POLE); k <= Math.floor((X0 + W + 20) / POLE) + 1; k++) {
      const x = k * POLE - X0, lean = hash(k, 30) > 0.8 ? 1 : 0;
      if (feat && k * POLE > feat.a - 30 && k * POLE < feat.b + 30) continue;
      for (let i = 0; i < 46; i++) rect(x + (lean ? (i / 12 | 0) : 0), R - 4 - i, 1, 1, i % 9 === 8 ? "#3d3a36" : "#2c2a28");
      rect(x - 4 + lean * 3, R - 47, 9, 1, "#2c2a28");
      rect(x - 3 + lean * 3, R - 43, 7, 1, "#2c2a28");
      for (const ix of [-4, 4]) rect(x + ix + lean * 3, R - 49, 1, 2, "#6f7a78");
      if (hash(k, 31) > 0.12 && !(feat && (k + 1) * POLE > feat.a - 30 && (k + 1) * POLE < feat.b + 30)) for (let i = 0; i < POLE; i++) { const f = i / POLE, sag = Math.round(Math.sin(f * Math.PI) * 9); rect(x + lean * 3 + i, R - 47 + sag, 1, 1, i & 1 ? "#34312e" : "#4a4642"); if (i % 3 === 0) rect(x + lean * 3 + i, R - 43 + Math.round(Math.sin(f * Math.PI) * 7), 1, 1, "#3a3734"); }
    }
    const BIG = 610;
    for (let k = Math.floor((X0 - 60) / BIG); k <= Math.floor((X0 + W + 60) / BIG); k++) {
      const wxk = k * BIG + 90 + Math.floor(hash(k, 110) * 300), x = wxk - X0, kind = Math.floor(hash(k, 111) * 5);
      if (hash(k, 112) < 0.25 || (feat && wxk > feat.a - 80 && wxk < feat.b + 80)) continue;
      const st = "#2b2d30", stL = "#474a4f";
      if (kind === 0) {                                // a signal gantry across the line
        rect(x - 14, R - 82, 2, 80, st); rect(x + 26, R - 82, 2, 80, st); rect(x - 14, R - 82, 42, 2, st); rect(x - 14, R - 76, 42, 1, st);
        for (let i = 0; i < 40; i += 4) { rect(x - 13 + i, R - 80 + (i % 8 ? 2 : 0), 2, 1, stL); }
        for (const sx2 of [x - 2, x + 12]) { rect(sx2, R - 75, 5, 11, "#17181a"); rect(sx2 + 2, R - 73, 1, 1, Math.sin(T * 2 + k) > 0.2 ? "#d6452e" : "#4a1d16"); rect(sx2 + 2, R - 69, 1, 1, "#2c3a2c"); }
      } else if (kind === 1) {                         // a signal mast
        rect(x, R - 58, 2, 56, st); rect(x - 2, R - 60, 6, 12, "#17181a"); rect(x, R - 58, 2, 2, Math.sin(T * 1.6 + k) > 0 ? "#e0b84a" : "#4a3d18"); rect(x, R - 53, 2, 2, "#1f2a1f");
        for (let i = 0; i < 50; i += 5) rect(x + 2, R - 8 - i, 2, 1, stL);
      } else if (kind === 2) {                         // a water tower for engines that no longer stop
        rect(x - 9, R - 74, 20, 16, "#4a3f36"); rect(x - 10, R - 76, 22, 2, "#2b2623"); for (let i = 0; i < 20; i += 3) rect(x - 9 + i, R - 73, 1, 14, "#3a312a"); rect(x - 9, R - 66, 20, 1, "#2b2623");
        for (const lx of [-7, 8]) rect(x + lx, R - 58, 2, 56, st); for (let i = 0; i < 52; i += 9) { for (let j = 0; j < 14; j++) rect(x - 6 + j, R - 56 + i + (j * 0.6 | 0), 1, 1, st); }
        rect(x + 11, R - 62, 12, 1, st); rect(x + 22, R - 62, 1, 8, st);
      } else if (kind === 3) {                         // the frame of a billboard
        rect(x, R - 60, 2, 58, st); rect(x + 30, R - 60, 2, 58, st); rect(x - 2, R - 78, 36, 20, "#34363a");
        const pic = BOARD[Math.floor(hash(k, 113) * BOARD.length)];
        for (let j = 0; j < 16; j++) for (let i = 0; i < 32; i++) { const worn = hash(i * 3 + j * 41 + k, 114); if (worn > 0.07 + 0.3 * hash((i >> 3) + (j >> 2) * 5 + k, 115) ** 3) rect(x + i, R - 76 + j, 1, 1, pic(i, j)); }
        rect(x - 2, R - 78, 36, 1, stL);
      } else {                                         // a light tower over a yard that is gone
        rect(x, R - 88, 2, 86, st); for (let i = 0; i < 84; i += 6) { rect(x - 2, R - 4 - i, 6, 1, stL); } rect(x - 6, R - 90, 14, 3, "#17181a"); for (const lx of [-5, -1, 3]) rect(x + lx, R - 87, 3, 1, hash(k + lx, 115) > 0.6 ? "#e8dba8" : "#3a3a36");
      }
    }
  }

  /* a tunnel: the hill it goes through, and the dark inside */
  if (tunnel) {
    const rock = css(mix(p.wood, [28, 28, 30], 0.6)), rockL = css(mix(p.mid, [40, 40, 42], 0.4)), rockD = css(mix(p.wood, [12, 12, 14], 0.75));
    for (let x = Math.max(0, fa - 420); x < Math.min(W, fb + 420); x++) {
      const wx = x + X0, out = x < fa ? (fa - x) / 420 : x > fb ? (x - fb) / 420 : 0;
      if (out > 0) {
        const top = Math.round((R + 12) * Math.pow(out, 0.62) - 12 + 6 * n1(wx * 0.05, 33));
        rect(x, top, 1, R + 2 - top, rock);
        rect(x, top, 1, 2, p.snow > 0.3 ? "#cfd3d6" : rockL);
        for (let y = top + 4; y < R; y += 7) { const k = hash(wx * 0.5 | 0, 34 + y); if (k > 0.55) rect(x, y + (k * 5 | 0), 1, 1 + (k > 0.85 ? 2 : 0), k > 0.8 ? rockL : rockD); }
      } else rect(x, 0, 1, R + 2, "#0b0c0f");
    }
    for (const e of [fa, fb]) if (e > -8 && e < W + 8) { rect(e - 3, R - 66, 7, 68, "#3a3936"); rect(e - 3, R - 68, 7, 2, "#55524d"); for (let y = R - 64; y < R; y += 6) rect(e - 3, y, 7, 1, "#2a2927"); }
  }
  /* a bridge: the ground falls away to water, and the line crosses on a girder set on stone piers */
  if (bridge) {
    const xa = Math.max(0, fa), xb = Math.min(W, fb);
    if (xb > xa) {
      for (let y = R - 10; y < H; y++) { const t = (y - R + 10) / (H - R + 10); rect(xa, y, xb - xa, 1, css(mix(mix(p.water, sky, 0.45 - 0.35 * t), INK, 0.12 + 0.3 * t))); }
      for (let y = R - 8; y < H; y += 2) { const off = Math.floor(X0 * (0.5 + (y - R + 8) / 60)); for (let x = xa; x < xb; x++) { const k = hash(((x + off) / 3 | 0) + y * 91, 120); if (k > 0.9) rect(x, y, 1, 1, css(mix(p.water, sky, 0.75))); else if (k < 0.06) rect(x, y, 1, 1, css(mix(p.water, INK, 0.4))); } }
      rect(xa, R - 11, xb - xa, 1, css(mix(p.ground, INK, 0.3)));
      for (let x = xa; x < xb; x++) {
        const wx = x + X0, m = mod(wx - feat.a, 18);
        rect(x, R + 2, 1, 3, "#2a2d31");
        rect(x, R + 16, 1, 2, "#2a2d31");
        if (m === 0) rect(x, R + 5, 1, 11, "#34383d");
        else { const d1 = Math.round(m * 11 / 18), d2 = 11 - d1; rect(x, R + 5 + d1, 1, 1, "#3d4147"); rect(x, R + 5 + d2, 1, 1, "#2f3338"); }
        const pm = mod(wx - feat.a - 60, 126);
        if (pm < 10) { rect(x, R + 18, 1, H - R - 18, pm < 2 ? "#6a665f" : pm > 7 ? "#3f3c38" : "#55514b"); if (pm === 0) rect(x - 1, R + 18, 12, 2, "#75716a"); }
      }
      for (const e of [fa, fb]) if (e > -8 && e < W + 8) { rect(e - 4, R + 2, 8, H - R, "#4b4843"); rect(e - 4, R + 2, 8, 1, "#6a665f"); }
    }
  }

  /* the track: ballast, sleepers with their plates, two rails */
  for (let y = R + 1; y < R + 9; y++) { if (bridge) { if (fa > 0) rect(0, y, Math.min(W, fa), 1, css(mix(p.near, [58, 56, 54], 0.72))); if (fb < W) rect(Math.max(0, fb), y, W - Math.max(0, fb), 1, css(mix(p.near, [58, 56, 54], 0.72))); } else rect(0, y, W, 1, css(mix(p.near, [58, 56, 54], 0.72 + (y - R) * 0.02))); }
  for (let x = 0; x < W; x++) {
    const wx = x + X0, onBridge = bridge && x >= fa && x < fb;
    if (mod(wx, 7) < 2) { rect(x, R + 1, 1, onBridge ? 1 : 3, "#2a2623"); if (mod(wx, 7) === 0) rect(x, R + 1, 1, 1, "#57534e"); }
    if (onBridge) continue;
    const k = hash(wx * 3.3, 36);
    if (k < 0.3) rect(x, R + 4 + (k * 16 | 0), 1, 1, k < 0.12 ? "#2f2d2b" : "#7b7772");
    if (p.snow > 0.3 && hash(wx, 37) < p.snow * 0.55) rect(x, R + 2 + (hash(wx, 38) * 6 | 0), 2, 1, "#d5d8db");
  }
  rect(0, R, W, 1, "#9a9ea3");
  rect(0, R + 1, W, 1, "#3b3d41");

  /* the train */
  const d = rect, relit = [];
  for (const car of CARS) {
    const ox = Math.round(W / 2 - (car.u0 + car.len - cam)), oy = R - RY + (Math.sin(T * 9 + car.u0) > 0.93 ? 1 : 0);
    if (ox > W || ox + car.len < 0) continue;
    const off = Math.round(car.open * 32);
    if (off > 0 && car.inn) {
      /* the wall rolls up under the roof and the inside is there */
      g.drawImage(car.inn.c, ox, oy);
      car.live(d, ox, oy, T);
      g.drawImage(car.c, 0, 0, car.len, BT, ox, oy, car.len, BT);
      if (off < 32) g.drawImage(car.c, 0, BT + off, car.len, 32 - off, ox, oy + BT, car.len, 32 - off);
      if (off < 32) rect(ox + 3, oy + BT + 32 - off, car.len - 6, 1, "#0b0c0e");
      g.drawImage(car.c, 0, BB, car.len, SH - BB, ox, oy + BB, car.len, SH - BB);
    } else g.drawImage(car.c, ox, oy);
    if (car.show) car.show(d, ox, oy, T);
    for (const [wx, wy, wr] of car.wheels) { const a = (dist / (wr + 1.5)) + wx; rect(ox + wx + Math.round(Math.cos(a) * wr), oy + wy + Math.round(Math.sin(a) * wr), 1, 1, "#8b9097"); rect(ox + wx - Math.round(Math.cos(a) * wr), oy + wy - Math.round(Math.sin(a) * wr), 1, 1, "#5b6067"); }
    if (car.rods) { const a = dist / 6.5, dx = Math.round(Math.cos(a) * 3), dy = Math.round(Math.sin(a) * 3); rect(ox + car.rods[0] + dx, oy + car.rods[2] + dy, car.rods[1] - car.rods[0], 2, "#70757c"); rect(ox + car.rods[0] + dx, oy + car.rods[2] + dy + 2, car.rods[1] - car.rods[0], 1, "#2c2f33"); for (let i = 0; i < 6; i++) rect(ox + car.rods[0] + i * 17 + dx - 1, oy + car.rods[2] + dy - 1, 3, 3, "#8b9097"); }
    /* windows breathe a little; lamps blink */
    if (car.glow && off < 4) for (const [a, b, w, h, col] of car.glow) { if (hash(a * 7 + Math.floor(T * 3), 45) > 0.93) { g.globalAlpha = 0.25; rect(ox + a, oy + b, w, h, col); g.globalAlpha = 1; } relit.push([ox + a, oy + b, w, h, col]); }
    if (car.blink) for (const [a, b, col, rate] of car.blink) if (Math.sin(T * 6.283 / rate) > 0.2) { rect(ox + a, oy + b, 1, 1, col); g.globalAlpha = 0.35; rect(ox + a - 1, oy + b - 1, 3, 3, col); g.globalAlpha = 1; relit.push([ox + a - 1, oy + b - 1, 3, 3, col]); }
    /* snow lies on whatever is flat */
    if (p.snow > 0.25) for (let i = 0; i < car.len; i++) { const ty = car.tops[i]; if (ty < 0) continue; const th = Math.round(p.snow * (1.2 + 1.8 * hash(i * 0.5 | 0, 46 + car.u0))); if (th > 0) { rect(ox + i, oy + ty - th + 1, 1, th, hash(i, 47) > 0.8 ? "#c3c8cd" : "#e4e7ea"); if (hash(i, 147) > 0.93) rect(ox + i, oy + ty + 1, 1, 1 + (hash(i, 148) * 2 | 0), "#d5d9dc"); } }
    /* the lamp at the front throws a wedge of light into whatever is falling */
    if (car.lamp) { const lx = ox + car.lamp[0], ly = oy + car.lamp[1]; for (let i = 2; i < 84; i++) { const hh = 1 + (i * 0.17 | 0); for (let j = -hh; j <= hh; j++) if (((i + j) & 3) === 0 && hash(i * 31 + j, 48) > i / 104) rect(lx + i, ly + j, 1, 1, i < 30 ? "#f6ebbc" : "#d9cf9f"); } relit.push([lx - 7, ly - 1, 7, 3, "#f1e2a8"]); }
    if (!calm) {
      if (car.stack && Math.random() < (car.thin ? 7 : 45) * dt) smoke.push({ x: car.u0 + car.len - car.stack[0] - Math.random() * 6, y: car.stack[1], vy: -(9 + Math.random() * 12), age: 0, life: car.thin ? 1.6 : 3.4 + Math.random() * 1.4, s: car.thin ? 1 : 3, d: dist, k: Math.random() });
      if (car.stack2 && Math.random() < 18 * dt) smoke.push({ x: car.u0 + car.len - car.stack2[0], y: car.stack2[1], vy: -(14 + Math.random() * 8), age: 0, life: 1.2, s: 1, d: dist, k: Math.random(), steam: true });
      if (car.plough && p.snow > 0.5 && Math.random() < 48 * dt) spray.push({ x: car.u0 + car.len - car.plough[0], y: car.plough[1], vx: 20 + Math.random() * 50, vy: -(20 + Math.random() * 46), age: 0 });
    }
  }
  /* smoke is left behind: it belongs to the air, not to the train. Three tones, and it thins as it goes */
  for (let i = smoke.length - 1; i >= 0; i--) {
    const s = smoke[i];
    s.age += dt;
    if (s.age > s.life) { smoke.splice(i, 1); continue; }
    s.y += s.vy * dt;
    s.vy *= 0.982;
    const k = s.age / s.life, sz = Math.round(s.s + k * (s.s * 4.5)), x = Math.round(W / 2 - (s.x - (dist - s.d) * 0.62 - cam)) - Math.round((dist - s.d) * 1), y = Math.round(R - RY + s.y);
    const base = s.steam ? [200, 204, 208] : mix([40, 40, 44], [78, 76, 78], s.k);
    if (x + sz < 0 || x - sz > W) continue;
    const tones = [0.12, 0, -0.1].map((o) => css(mix(base, sky, 0.15 + k * 0.6 + o)));
    for (let a = 0; a < sz; a++) for (let b = 0; b < sz; b++) { const rr = (a - sz / 2 + 0.5) ** 2 + (b - sz / 2 + 0.5) ** 2; if (rr <= (sz * sz) / 4 + 0.5 && hash(a * 5 + b * 11 + ((s.d * 7) | 0), 49) > k * 0.95) rect(x + a - (sz >> 1), y + b - (sz >> 1), 1, 1, tones[b < sz * 0.35 ? 0 : b > sz * 0.7 ? 2 : 1]); }
  }
  for (let i = spray.length - 1; i >= 0; i--) {
    const s = spray[i];
    s.age += dt;
    if (s.age > 0.9) { spray.splice(i, 1); continue; }
    s.vy += 130 * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.y < RY + 2) rect(Math.round(W / 2 - (s.x - cam)), Math.round(R - RY + s.y), s.age < 0.3 ? 2 : 1, 1, s.age < 0.5 ? "#f1f3f5" : "#c9cdd1");
  }

  /* the bank on this side of the line: dead grass, a fence that keeps nothing in, stones, drifts */
  const dark0 = tunnel ? Math.max(0, fa) : 0, dark1 = tunnel ? Math.min(W, fb) : -1;
  const S = R + 21, ice = ease(clamp((p.snow - 0.35) / 0.45));
  {
    const segs = bridge ? [[0, Math.min(W, fa)], [Math.max(0, fb), W]] : [[0, W]];
    for (const [a, b] of segs) if (b > a) for (let y = R + 9; y < S; y++) rect(a, y, b - a, 1, css(mix(p.near, [34, 32, 30], 0.3 + 0.3 * (y - R - 9) / (S - R - 9))));
    const X1 = Math.floor(X0 * 1.45);
    for (let x = 0; x < W; x++) {
      if (bridge && x >= fa && x < fb) continue;
      const wx = x + X1, k = hash(wx, 50);
      if (k > 0.7) rect(x, R + 9 - ((k * 10 % 4) | 0), 1, 3 + ((k * 30 % 3) | 0), css(mix(p.leaf, [30, 28, 26], 0.5)));
      if (hash(wx >> 2, 53) > 0.9) rect(x, R + 12 + (hash(wx >> 2, 54) * (S - R - 14) | 0), 1, 1, css(mix(p.near, WHITE, 0.25)));
      if (hash(wx, 55) > 0.9) { const rh = 2 + (hash(wx, 56) * 6 | 0); rect(x, S - rh, 1, rh + 1, css(mix(p.leaf, [22, 20, 18], 0.55))); if (rh > 5) rect(x, S - rh - 1, 1, 2, "#3b2c20"); }
      if (p.snow > 0.3) { const dd = Math.round(3 * n1(wx * 0.05, 51) * p.snow); if (dd > 0) rect(x, R + 9 - dd + 2, 1, dd + 1, "#d9dcdf"); }
      const fm = mod(wx, 58);
      if (hash(Math.floor(wx / 58), 52) > 0.25) { if (fm < 2) rect(x, R + 3, 1, 15, "#27221f"); else if (hash(Math.floor(wx / 58) + 1, 52) > 0.25) { rect(x, R + 6 + Math.round(Math.sin(fm / 58 * Math.PI) * 2), 1, 1, "#3a3531"); if (fm % 2) rect(x, R + 11 + Math.round(Math.sin(fm / 58 * Math.PI) * 2), 1, 1, "#3a3531"); } }
    }
  }
  /* the lake. It holds the whole picture upside down: broken into moving rows while the water is open, still and dim under
     the ice. Only the rows the window can see are drawn. */
  {
    const seen = Math.min(H, Math.ceil((innerHeight - (innerHeight * fy - R * scale * z)) / (scale * z)) + 1), D = Math.min(seen - S, LH);
    if (D > 0) {
      ICE ||= lakeSkin("ice");
      WAVES ||= lakeSkin("waves");
      if (mirror.width !== W || mirror.height < D) { mirror.width = W; mirror.height = LH; }
      const hgt = Math.min(D, S);
      mg.setTransform(1, 0, 0, -1, 0, hgt);
      mg.drawImage(cv, 0, S - hgt, W, hgt, 0, 0, W, hgt);
      const deep = mix(mix(p.water, INK, 0.3), mix(p.near, [70, 84, 102], 0.6), ice), shallow = mix(mix(p.water, sky, 0.35), mix(p.near, [132, 146, 160], 0.45), ice), open = 1 - ice;
      if (open < 0.02) g.drawImage(mirror, 0, 0, W, hgt, 0, S, W, hgt);
      else for (let y = 0; y < hgt; y++) {
        const amp = open * (0.6 + y * 0.022), dx = Math.round(Math.sin(y * 0.62 - T * 2.1 + Math.sin(y * 0.17 + T * 0.7) * 2) * amp);
        g.drawImage(mirror, 0, y, W, 1, dx, S + y, W, 1);
        if (dx > 0) g.drawImage(mirror, 0, y, dx, 1, 0, S + y, dx, 1); else if (dx < 0) g.drawImage(mirror, W + dx, y, -dx, 1, W + dx, S + y, -dx, 1);
      }
      for (let y = 0; y < D; y += 4) { const t = y / 160; g.globalAlpha = clamp((0.3 + 0.38 * t) * (1 - ice) + (0.42 + 0.3 * t) * ice, 0, 0.86); rect(0, S + y, W, Math.min(4, D - y), css(mix(shallow, deep, clamp(t)))); }
      const skin = (tex, amt, slip) => {
        if (amt < 0.02) return;
        g.globalAlpha = amt;
        for (let y = 0; y < D; y += 2) {
          const o = Math.floor(mod(X0 * (1.45 + y * 0.012) + (slip ? Math.sin(T * 0.9 + y) * 3 : 0), LW)), a = Math.min(W, LW - o);
          g.drawImage(tex, o, y, a, 2, 0, S + y, a, 2);
          if (a < W) g.drawImage(tex, 0, y, W - a, 2, a, S + y, W - a, 2);
        }
      };
      skin(ICE, ice, false);
      skin(WAVES, open, true);
      g.globalAlpha = 1;
      rect(0, S, W, 1, css(ice > 0.5 ? [226, 231, 236] : mix(p.water, INK, 0.55)));
      if (ice > 0.5) for (let x = 0; x < W; x++) { const k = n1((x + Math.floor(X0 * 1.45)) * 0.07, 57); if (k > 0.4) rect(x, S + 1, 1, 1 + (k * 3 | 0), "#dde2e7"); }
      /* and now and then something out on it */
      for (const [every, y, sd] of [[620, 30, 400], [930, 62, 410]]) {
        if (y > D) continue;
        const o = Math.floor(X0 * (1.45 + y * 0.012));
        for (let k = Math.floor((o - 60) / every); k <= Math.floor((o + W + 60) / every); k++) if (hash(k, sd) > 0.25) lakeThing(Math.floor(hash(k, sd + 1) * 4), k * every + Math.floor(hash(k, sd + 2) * (every - 120)) - o, S + y, ice, k);
      }
    }
  }
  /* inside the tunnel everything is half lost; then a lamp goes by overhead and for a moment it is not */
  if (dark1 > dark0) {
    g.globalAlpha = 0.66;
    rect(dark0, 0, dark1 - dark0, H, "#06070a");
    g.globalAlpha = 1;
    for (const [a, b, w, h, col] of relit) if (a >= dark0 && a < dark1) { g.globalAlpha = 0.85; rect(a, b, w, h, col); g.globalAlpha = 1; }
    for (let k = Math.ceil((dark0 + X0) / 120); k * 120 - X0 < dark1; k++) {
      const x = k * 120 - X0;
      if (x < dark0 + 2) continue;
      rect(x - 1, R - 72, 3, 2, "#f0cf82");
      rect(x - 2, R - 74, 5, 2, "#2a2927");
      for (let i = 0; i < 9; i++) { g.globalAlpha = 0.11 - i * 0.011; rect(x - 3 - i * 3, R - 70 + i * 8, 7 + i * 6, 8, "#e9c16b"); }
      g.globalAlpha = 1;
    }
  }

  /* whatever is falling this time of year */
  const nFall = Math.round(fall.length * clamp(0.12 + heavy));
  for (let i = 0; i < nFall; i++) {
    const f = fall[i], kind = p.fall;
    const vx = (kind === "rain" ? 1.5 : kind === "snow" ? 0.75 : kind === "leaves" ? 0.5 : 0.9) * f[2], vy = (kind === "rain" ? 2.6 : kind === "snow" ? 0.34 : kind === "leaves" ? 0.22 : 0.05) * f[2];
    f[0] = fract(f[0] - vx * dt * (calm ? 0.2 : 1) + 1);
    f[1] = fract(f[1] + vy * dt + (kind === "leaves" || kind === "dust" ? Math.sin(T * 2 + i) * 0.0015 : 0) + 1);
    const x = f[0] * W | 0, y = f[1] * H | 0;
    if (x >= dark0 && x < dark1) continue;
    if (kind === "rain") { rect(x, y, 1, 1, "#aeb7bd"); rect(x + 1, y - 1, 1, 1, "#8d979d"); rect(x + 2, y - 2, 1, 1, "#6e787e"); }
    else if (kind === "snow") rect(x, y, f[3] > 0.8 ? 2 : 1, 1, f[3] > 0.4 ? "#eef0f2" : "#c8ccd0");
    else if (kind === "leaves") { if (i % 3 === 0) rect(x, y, 2, 1, f[3] > 0.5 ? "#a8642c" : "#7c4a25"); }
    else if (i % 2 === 0) rect(x, y, 1, 1, "#b9a77f");
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
