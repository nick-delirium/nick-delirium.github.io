/* Draws the two typefaces of this world and writes them as fonts. There is not one curve in them. Slot: strict capitals of
   straight strokes with a slot of light where two parts would meet.
   Crest: an old hand for the same letters, heavy slabs hung in hairline frames, with single grains and worn, stepped tails.
   Everything is worked out here; nothing is traced from another face.
   node type/build.mjs  ->  fonts/slot-*.woff, fonts/crest.woff */
import { writeFileSync } from "node:fs"; import { deflateSync } from "node:zlib"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url";
const out = join(dirname(fileURLToPath(import.meta.url)), "..", "oil/nomad/fonts"), H = 700, D2R = Math.PI / 180;

/* ── shapes: each returns closed contours of [x, y, on the curve?] ── */
const poly = (...p) => [p.map(([x, y]) => [x, y, 1])], box = (x0, y0, x1, y1) => poly([x0, y0], [x0, y1], [x1, y1], [x1, y0]);
/* a line of even width through points, with sharp corners */
function line(w, ...p) {
  const L = [], R = [], h = w / 2, dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  p.forEach((q, i) => { const a = i ? dir(p[i - 1], q) : dir(q, p[1]), b = i < p.length - 1 ? dir(q, p[i + 1]) : a, nx = -(a[1] + b[1]), ny = a[0] + b[0], k = h * 2 / (nx * nx + ny * ny) ; L.push([q[0] + nx * k, q[1] + ny * k]); R.push([q[0] - nx * k, q[1] - ny * k]); });
  return poly(...L, ...R.reverse());
}

/* ── Slot ── */
function slot(s) {
  const g = s * 1.1, h = s / 2, m = H / 2, top = H - h, x1 = s + g, G = {}, set = (c, w, ...parts) => { G[c] = { w, c: parts.flat() }; }, l = (...p) => line(s, ...p);
  const stem = (x, y0 = 0, y1 = H) => box(x, y0, x + s, y1), flat = (x0, x1, y) => box(x0, y - h, x1, y + h);
  const slant = (xb, xt, y0 = 0, y1 = H) => { const k = s * Math.hypot(1, (xt - xb) / (y1 - y0)) / 2; return poly([xb - k, y0], [xt - k, y1], [xt + k, y1], [xb + k, y0]); };
  /* the square bowl of a B, P or R, which starts after the slot; k is how much of its corners is cut */
  const bowl = (x, w, y0, y1, k0 = 0, k1 = 0) => l([x, y1], ...(k1 ? [[w - h - k1, y1], [w - h, y1 - k1]] : [[w - h, y1]]), ...(k0 ? [[w - h, y0 + k0], [w - h - k0, y0]] : [[w - h, y0]]), [x, y0]);
  /* a closed square in one stroke: outside, and back round the inside. Of two halves the seam would show */
  const ring = (w) => poly([0, 0], [0, H], [w, H], [w, 0], [0, 0], [s, s], [w - s, s], [w - s, H - s], [s, H - s], [s, s]);
  /* square everywhere; only the D keeps a small cut, so that it is not an O */
  set("A", 620, l([h, 0], [h, top], [620 - h, top], [620 - h, 0]), flat(x1, 620 - x1, m - 60));
  set("B", 600, stem(0), bowl(x1, 550, m, top), bowl(x1, 600, h, m));
  set("C", 590, l([590, top], [h, top], [h, h], [590, h]));
  set("D", 640, stem(0), bowl(x1, 640, h, top, 0, 150));
  set("E", 540, flat(0, 540, top), flat(0, 540, m), flat(0, 540, h));
  set("F", 520, flat(0, 520, top), stem(0, 0, m + h), flat(x1, 460, m));
  set("G", 630, l([620, top], [h, top], [h, h], [630 - h, h], [630 - h, m], [330, m]));
  set("H", 620, stem(0), stem(620 - s), flat(x1, 620 - x1, m));
  set("I", s + 44, stem(22));
  set("J", 460, l([460 - h, H], [460 - h, h], [0, h]));
  set("K", 580, stem(0), slant(x1 + h, 552, m, H), slant(552, x1 + h, 0, m));
  set("L", 430, stem(0), flat(x1, 430, h));
  set("M", 820, l([h, 0], [h, top], [820 - h, top], [820 - h, 0]), stem(410 - h, 250, H - s - g));
  set("N", 640, stem(0), stem(640 - s), slant(640 - s - g - h * 1.2, s + g + h * 1.2));
  set("O", 640, ring(640));
  set("P", 580, stem(0), bowl(x1, 580, m - 40, top));
  set("Q", 640, ring(640), box(440, -120, 440 + s, 190));
  set("R", 600, stem(0), bowl(x1, 580, m - 30, top), slant(568, 370, 0, m - 30 - h - g * .8));
  set("S", 570, l([560, top], [h, top], [h, m], [570 - h, m], [570 - h, h], [10, h]));
  set("T", 600, flat(0, 600, top), stem(300 - h, 0, H - s - g));
  set("U", 630, l([h, H], [h, h], [630 - h, h], [630 - h, H]));
  set("V", 640, slant(320 - g * .5, 22), slant(320 + g * .5, 618));
  set("W", 820, l([h, H], [h, h], [820 - h, h], [820 - h, H]), stem(410 - h, s + g, 450));
  set("X", 620, slant(26, 594), slant(594, 310 + g * .8, 0, m - g * .9), slant(310 - g * .8, 26, m + g * .9, H));
  set("Y", 620, l([h, H], [h, m], [620 - h, m], [620 - h, H]), stem(310 - h, 0, m - h - g));
  set("Z", 590, flat(0, 590, top), flat(0, 590, h), slant(54, 536, s + g * .7, H - s - g * .7));
  const dot = s * 1.25; set(".", dot, box(0, 0, dot, dot)); set(",", dot, poly([0, dot], [dot, dot], [dot, 0], [dot * .3, -dot * 1.1], [0, -dot * 1.1], [dot * .35, 0], [0, 0])); set("'", s, stem(0, H - 170, H)); set("-", 240, flat(0, 240, m)); set(":", dot, box(0, 0, dot, dot), box(0, 380, dot, 380 + dot));
  set("?", 430, l([0, top], [430 - h, top], [430 - h, m + 30], [215, m + 30], [215, 170]), box(215 - dot / 2, 0, 215 + dot / 2, dot)); set("&", 560, l([560, 0], [120, 560], [120, top], [380, top], [380, 470], [h, 300], [h, h], [400, h], [530, 300]));
  set("0", 520, ring(520)); set("1", 200, stem(200 - s), flat(0, 200 - s - g, top)); set("2", 500, l([0, top], [500 - h, top], [500 - h, m], [h, m], [h, h], [500, h]));
  { const w = 520, r = w - h, on = (c, ...p) => set(c, w, ...p);
    on("3", l([0, top], [r, top], [r, h], [0, h]), flat(130, w - s - g, m)); on("4", l([h, H], [h, m], [w - s - g, m]), stem(w - s)); on("5", l([w - 10, top], [h, top], [h, m], [r, m], [r, h], [0, h])); on("6", l([w - 20, top], [h, top], [h, h], [r, h], [r, m], [x1, m]));
    on("7", l([0, top], [r, top], [r, 0])); on("8", ring(w), flat(x1, w - x1, m)); on("9", l([20, h], [r, h], [r, top], [h, top], [h, m], [w - s - g, m])); }
  return G;
}

/* ── Crest ── */
function crest() {
  const G = {}, set = (c, w, ...parts) => { G[c] = { w, c: parts.flat() }; }, T = 148, t = 36;
  const slab = (x, y0, y1, a = 0, b = 0, w = T) => poly([x, y0], [x, y1], [x + w, y1 + a], [x + w, y0 + b]);          // an upright; a, b: how its ends are cut
  const bar = (x0, x1, y, w = T * .82) => box(x0, y - w / 2, x1, y + w / 2), hair = (...p) => line(t, ...p), grain = (x, y, r = 40) => poly([x, y + r], [x + r, y], [x, y - r], [x - r, y]);
  /* a flag of ink where the pen starts, and a tail worn into steps */
  const flag = (x, y, d = 1, k = 1) => poly([x, y], [x, y - 62 * k], [x - 74 * d * k, y - 62 * k], [x - 118 * d * k, y - 150 * k], [x - 118 * d * k, y]);
  const worn = (x, y0, y1, w = T) => { const p = [[x, y0], [x + w, y0]], n = Math.max(2, Math.round((y0 - y1) / 52)), d = (y0 - y1) / n; for (let i = 0; i < n; i++) p.push([x + w + 20, y0 - d * (i + .5)], [x + w - 6, y0 - d * (i + 1)]); for (let i = n; i > 0; i--) p.push([x + 6, y0 - d * i], [x - 20, y0 - d * (i - .5)]); return poly(...p); };
  set("A", 560, slab(206, 0, 700, 60), hair([0, 500], [0, 682], [206, 682]), hair([354, 400], [542, 400], [542, 18], [354, 18]), grain(450, 210));
  set("B", 600, hair([18, 0], [18, 682], [430, 682]), slab(430, -110, 700, 0, 70), bar(18, 300, 60), grain(180, 420), grain(300, 420));
  set("C", 560, slab(0, 0, 700, -70), hair([148, 612], [542, 612], [542, 420]), bar(148, 560, 60), worn(412, 119, -120, 130));
  set("D", 660, slab(0, 0, 700, -70), hair([148, 682], [642, 682], [642, 330]), bar(300, 660, 330, 96), hair([318, 290], [318, 18], [600, 18]), grain(480, 160), grain(390, 510, 48));
  set("E", 600, bar(60, 600, 640), hair([118, 600], [118, 330], [600, 330]), slab(452, -110, 312, 0, 60), bar(0, 452, 60, 90), grain(330, 470), grain(270, 200));
  set("F", 520, slab(150, -130, 700, 70, 60), hair([298, 682], [502, 682], [502, 470]), bar(0, 298, 330, 80));
  set("G", 620, slab(0, 0, 640, 60), hair([148, 682], [602, 682], [602, 18], [148, 18]), slab(300, 160, 520, 0, 0, 130), hair([430, 340], [602, 340]));
  set("H", 600, slab(0, 0, 560, 60), bar(0, 600, 60), hair([250, 120], [250, 682], [582, 682], [582, 200]), grain(416, 450), grain(416, 320));
  set("I", 360, slab(60, -40, 640, 60), hair([208, 622], [342, 622], [342, 380]), worn(60, -39, -160), grain(306, 240, 38));
  set("J", 520, bar(0, 520, 640), slab(150, 200, 580), hair([298, 218], [502, 218], [502, -80], [18, -80], [18, 100]), grain(400, 400), grain(260, 60));
  set("K", 620, slab(206, -120, 700, 60), hair([206, 500], [18, 500], [18, 200]), bar(354, 620, 400, 100), hair([602, 350], [602, 18], [440, 18]), grain(480, 190), grain(110, 360, 34));
  set("L", 560, slab(412, 0, 760, 60), hair([412, 682], [18, 682], [18, 240], [260, 240]), bar(100, 412, 60), grain(215, 460, 46));
  set("M", 840, bar(0, 840, 60), slab(0, 60, 600, 60), slab(692, 60, 700, 60), hair([148, 440], [520, 440], [520, 682], [300, 682]), grain(300, 250), grain(420, 250), grain(540, 250));
  set("N", 620, slab(0, 200, 700, 70), bar(0, 340, 200), hair([148, 682], [602, 682], [602, 420], [340, 420]), slab(330, -110, 420, 0, 60), grain(250, 540), grain(540, 200));
  set("O", 620, bar(60, 620, 640), slab(472, 0, 640), bar(0, 472, 60), slab(0, 60, 430, -60, 0), hair([148, 480], [400, 480]), grain(310, 290, 60));
  set("P", 580, hair([18, -100], [18, 682], [420, 682]), slab(420, 140, 700, 60), bar(130, 568, 150), grain(215, 430), hair([200, 90], [200, -60], [420, -60]));
  set("Q", 620, slab(0, 60, 640, 60), hair([148, 682], [472, 682]), slab(472, -20, 700, 0), bar(0, 472, 60), worn(300, 20, -170, 120), grain(310, 390));
  set("R", 660, bar(0, 660, 640), slab(80, 160, 600), hair([80, 178], [642, 178], [642, 480], [400, 480]), slab(340, -130, 170, 0, 60), grain(400, 330), grain(510, 330));
  set("S", 560, hair([18, 360], [18, 682], [542, 682]), bar(18, 560, 380), slab(412, 0, 380), hair([412, 18], [60, 18], [60, 190]), grain(240, 545), grain(250, 170));
  set("T", 620, slab(40, 0, 700, 60), bar(188, 620, 330), slab(472, -140, 330, 0, 60), hair([330, 380], [330, 682], [602, 682]), grain(320, 150), grain(480, 530));
  set("U", 660, bar(0, 660, 340), hair([18, 380], [18, 682], [642, 682], [642, 380]), slab(256, -140, 320, 0, 60), grain(330, 535, 58), hair([18, 300], [18, 60]));
  set("V", 580, slab(0, 180, 700, 60), poly([0, 180], [148, 240], [430, 0], [270, 0]), slab(432, 0, 700, -60), hair([148, 560], [432, 560]), grain(300, 400));
  set("W", 780, slab(0, 0, 700, -60), bar(0, 780, 60), slab(316, 60, 560, 60), slab(632, 60, 700, 60), hair([464, 460], [632, 460]), grain(232, 330), grain(232, 220));
  set("X", 560, bar(0, 560, 640), bar(0, 560, 60), slab(206, 60, 640), hair([18, 480], [18, 220]), hair([542, 480], [542, 220]), grain(118, 350), grain(442, 350));
  set("Y", 600, slab(452, -60, 700, 60), bar(100, 452, 330), slab(0, 330, 640, -60, 0), hair([18, 330], [18, 18], [310, 18]), grain(300, 540));
  set("Z", 600, bar(0, 600, 640), slab(60, 200, 580, 0, 60), hair([208, 260], [582, 260], [582, 480]), bar(180, 600, 60), grain(390, 410));
  return G;
}

/* ── writing a font ── */
class W { constructor() { this.b = []; } u8(v) { this.b.push(v & 255); return this; } u16(v) { return this.u8(v >> 8).u8(v); } u32(v) { return this.u16(v / 65536).u16(v % 65536); } str(s) { for (const c of s) this.u8(c.charCodeAt(0)); return this; } raw(a) { for (const v of a) this.b.push(v); return this; } get n() { return this.b.length; } }
function font(name, G, side, space) {
  const list = [[null, { w: 400, c: box(40, 0, 80, 700) }], [" ", { w: space - 2 * side, c: [] }], ...Object.entries(G)], glyf = new W(), loca = [0], adv = [], lsb = [], map = new Map(); let ptsMax = 0, conMax = 0, X0 = 1e4, Y0 = 1e4, X1 = -1e4, Y1 = -1e4;
  list.forEach(([ch, g], i) => {
    if (ch) { map.set(ch.charCodeAt(0), i); if (/[A-Z]/.test(ch)) map.set(ch.toLowerCase().charCodeAt(0), i); if (ch === "'") map.set(0x2019, i); }
    /* all contours the same way round, so that parts which overlap do not cancel out */
    const cs = g.c.map((c) => c.map(([x, y, on]) => [Math.round(x + side), Math.round(y), on])).map((c) => c.reduce((a, [x, y], i) => a + x * c[(i + 1) % c.length][1] - c[(i + 1) % c.length][0] * y, 0) > 0 ? c.reverse() : c); adv.push(Math.round(g.w + 2 * side));
    if (!cs.length) { lsb.push(0); loca.push(glyf.n); return; }
    const pts = cs.flat(), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), bx = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    X0 = Math.min(X0, bx[0]); Y0 = Math.min(Y0, bx[1]); X1 = Math.max(X1, bx[2]); Y1 = Math.max(Y1, bx[3]); ptsMax = Math.max(ptsMax, pts.length); conMax = Math.max(conMax, cs.length); lsb.push(bx[0]);
    glyf.u16(cs.length); bx.forEach((v) => glyf.u16(v)); let e = -1; cs.forEach((c) => glyf.u16(e += c.length)); glyf.u16(0);
    pts.forEach((p) => glyf.u8(p[2] ? 1 : 0)); let v = 0; xs.forEach((x) => { glyf.u16(x - v); v = x; }); v = 0; ys.forEach((y) => { glyf.u16(y - v); v = y; });
    while (glyf.n % 4) glyf.u8(0); loca.push(glyf.n);
  });
  const n = list.length, T = {}, codes = [...map.keys()].sort((a, b) => a - b), asc = 880, desc = 240;
  { const segs = []; for (const c of codes) { const l = segs[segs.length - 1]; if (l && c === l[1] + 1 && map.get(c) - c === l[2]) l[1] = c; else segs.push([c, c, map.get(c) - c]); } segs.push([0xffff, 0xffff, 1]); const k = segs.length, p = 2 ** Math.floor(Math.log2(k)), s = new W().u16(4).u16(16 + 8 * k).u16(0).u16(2 * k).u16(2 * p).u16(Math.log2(p)).u16(2 * k - 2 * p); segs.forEach((x) => s.u16(x[1])); s.u16(0); segs.forEach((x) => s.u16(x[0])); segs.forEach((x) => s.u16(x[2])); segs.forEach(() => s.u16(0)); T.cmap = new W().u16(0).u16(1).u16(3).u16(1).u32(12).raw(s.b); }
  T.glyf = glyf; T.loca = loca.reduce((w, x) => w.u32(x), new W());
  T.head = new W().u32(0x10000).u32(0x10000).u32(0).u32(0x5f0f3cf5).u16(3).u16(1000).u32(0).u32(3.8e9).u32(0).u32(3.8e9).u16(X0).u16(Y0).u16(X1).u16(Y1).u16(0).u16(8).u16(2).u16(1).u16(0);
  T.hhea = new W().u32(0x10000).u16(asc).u16(-desc).u16(0).u16(Math.max(...adv)).u16(Math.min(...lsb)).u16(0).u16(X1).u16(1).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(n);
  T.hmtx = adv.reduce((w, a, i) => w.u16(a).u16(lsb[i]), new W()); T.maxp = new W().u32(0x10000).u16(n).u16(ptsMax).u16(conMax).u16(0).u16(0).u16(1).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0);
  T["OS/2"] = new W().u16(4).u16(600).u16(400).u16(5).u16(0).u16(650).u16(600).u16(0).u16(75).u16(650).u16(600).u16(0).u16(350).u16(50).u16(300).u16(0).raw(Array(10).fill(0)).u32(1).u32(0).u32(0).u32(0).str("DLRM").u16(64).u16(32).u16(0x2019).u16(asc).u16(-desc).u16(0).u16(asc).u16(desc).u32(1).u32(0).u16(700).u16(700).u16(0).u16(32).u16(1);
  { const v = { 1: name, 2: "Regular", 3: name, 4: name, 6: name.replace(/ /g, "") }, s = new W(), r = new W(); Object.entries(v).forEach(([id, t]) => { r.u16(3).u16(1).u16(0x409).u16(+id).u16(t.length * 2).u16(s.n); for (const c of t) s.u16(c.charCodeAt(0)); }); T.name = new W().u16(0).u16(5).u16(6 + r.n).raw(r.b).raw(s.b); }
  T.post = new W().u32(0x30000).u32(0).u16(-75).u16(50).u32(0).u32(0).u32(0).u32(0).u32(0);
  const tags = Object.keys(T).sort(), sum = (b) => { let t = 0; for (let i = 0; i < b.length; i += 4) t = (t + ((b[i] << 24 >>> 0) + ((b[i + 1] || 0) << 16) + ((b[i + 2] || 0) << 8) + (b[i + 3] || 0))) >>> 0; return t; };
  /* the checksum over the whole font goes into head */
  let at = 12 + 16 * tags.length, k = 2 ** Math.floor(Math.log2(tags.length)); const dir = new W().u32(0x10000).u16(tags.length).u16(16 * k).u16(Math.log2(k)).u16(16 * (tags.length - k)); const body = [];
  tags.forEach((t) => { const b = T[t].b; dir.str(t).u32(sum(b)).u32(at).u32(b.length); at += (b.length + 3) & ~3; body.push(...b, ...Array((4 - b.length % 4) % 4).fill(0)); });
  const all = (0xb1b0afba - sum([...dir.b, ...body]) + 2 ** 32) % 2 ** 32, hd = T.head.b, before = sum(hd); [24, 16, 8, 0].forEach((q, i) => { hd[8 + i] = Math.floor(all / 2 ** q) & 255; });
  const packs = tags.map((t) => { const b = Buffer.from(T[t].b), z = deflateSync(b, { level: 9 }); return z.length < b.length ? z : b; }), w = new W(); let off = 44 + 20 * tags.length, total = off + packs.reduce((a, p) => a + ((p.length + 3) & ~3), 0);
  w.str("wOFF").u32(0x10000).u32(total).u16(tags.length).u16(0).u32(at).u16(1).u16(0).u32(0).u32(0).u32(0).u32(0).u32(0);
  tags.forEach((t, i) => { w.str(t).u32(off).u32(packs[i].length).u32(T[t].n).u32(t === "head" ? before : sum(T[t].b)); off += (packs[i].length + 3) & ~3; });
  packs.forEach((p) => { w.raw(p); while (w.n % 4) w.u8(0); }); return Buffer.from(w.b);
}
for (const [file, name, G, side, space] of [["slot-300", "Slot Light", slot(38), 92, 440], ["slot-500", "Slot Medium", slot(66), 84, 420], ["crest", "Crest", crest(), 34, 420]]) { const f = font(name, G, side, space); writeFileSync(join(out, file + ".woff"), f); console.log(file, f.length); }
