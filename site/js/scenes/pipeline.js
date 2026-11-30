// How the OpenReplay tracker works: the live page, the tracker's stages and the player, stacked top
// to bottom with data streaming down a bus on their left. The page sets `focus` (the stage the reader
// is on, or -1 for the overview) and `region` (the part of the screen the pipeline may use); the
// focused stage opens into a detailed animation while the others fold to a single line.
// `regionY` does the same vertically (phones keep the bottom of the screen for the text).
import { HUE, G, clamp, smooth, hash1 } from "../engine/util.js";
import { stepStream, drawStream, DOT_HUES } from "./pipeline-stream.js";

const STAGES = [
  { label: "THE PAGE", sub: "MutationObserver · event listeners · Proxy" },
  { label: "MESSAGES", sub: "typed binary messages · masked in the page" },
  { label: "BATCHES", sub: "versioned binary batches, split into lanes" },
  { label: "WEB WORKER", sub: "gzip · FIFO sender · heuristics on-device" },
  { label: "THE WIRE", sub: "HTTPS · offline buffer · conditional start" },
  { label: "INGEST", sub: "Go pipeline" },
  { label: "STORAGE", sub: "session files in object storage" },
  { label: "THE PLAYER", sub: "decode · rebuild in a sandboxed iframe" },
];
const N = STAGES.length;
const GAP = 2; // rows of bare bus between stages
const FOLDED = 3; // a folded stage: top border, one line, bottom border
const HEX = "0123456789ABCDEF";
const EVT = ["•", "◆", "◇", "▪"].map(G);
const MSG_TYPES = [
  ["MouseMove", 5, () => `x=${rnd(1400)} y=${rnd(800)}`],
  ["MouseClick", 2, () => `id=${rnd(400)} label="Place order"`],
  ["SetNodeAttribute", 3, () => `id=${rnd(400)} class`],
  ["CreateElementNode", 2, () => `id=${400 + rnd(99)} <li>`],
  ["RemoveNode", 1, () => `id=${rnd(400)}`],
  ["SetInputValue", 2, () => `id=77 value=***`],
  ["SetViewportScroll", 2, () => `y=${rnd(2400)}`],
  ["ConsoleLog", 1, () => `level=warn`],
  ["NetworkRequest", 1, () => `POST /api/cart 200`],
];
const MSG_W = MSG_TYPES.reduce((s, m) => s + m[1], 0);
let seed = 1;
const rnd = (n) => Math.floor(hash1(seed++) * n);

let st = null;

function reset() {
  st = {
    h: new Float32Array(N).fill(FOLDED + 4),
    parts: [],
    spawnT: 0,
    batch: { fill: 0, flash: 0, lanes: [0.2, 0.5, 0.1] },
    gzip: 0,
    net: { offline: false, nextFlip: 9, held: 0 },
    store: { count: 3, pullT: 0, files: [0.6, 0.3, 0.8] },
    player: { feed: 0 },
    log: [],
    alerts: [0, 0, 0, 0],
    seq: 41,
  };
}

/** stage rects for this frame: bus x, and each stage's top and height (eased) */
function layout(S, focus, region, regionY, dt) {
  const x0 = Math.round(S.cols * region[0]);
  const x1 = Math.round(S.cols * region[1]);
  const y0 = Math.round(S.rows * regionY[0]) + 1, y1 = Math.round(S.rows * regionY[1]) - 2;
  const avail = y1 - y0 - (N - 1) * GAP;
  const open = focus >= 0 ? avail - (N - 1) * FOLDED : 0;
  const even = Math.max(FOLDED, Math.floor(avail / N));
  const k = 1 - Math.exp(-dt * 5);
  let y = y0;
  const rects = [];
  for (let i = 0; i < N; i++) {
    const target = focus < 0 ? even : i === focus ? Math.max(FOLDED, open) : FOLDED;
    st.h[i] += (target - st.h[i]) * k;
    const h = Math.max(FOLDED, Math.round(st.h[i]));
    rects.push({ x: x0, y, w: x1 - x0, h, open: clamp((h - FOLDED) / Math.max(1, (focus >= 0 ? open : even) - FOLDED)) });
    y += h + GAP;
  }
  return { bus: x0 + 3, rects, x0, x1, cols: S.cols, rows: S.rows, ax: S.ax, content: [] };
}

/** segment geometry: even = inside stage i (from its top to bottom), odd = the gap after it */
function segSpan(L, seg) {
  const r = L.rects[seg >> 1];
  if (seg % 2 === 0) return [r.y, r.y + r.h - 1];
  return [r.y + r.h - 1, L.rects[(seg >> 1) + 1].y];
}

function spawn(kind, seg, u, extra = {}) {
  st.parts.push({ kind, seg, u, g: kind === "evt" ? EVT[rnd(EVT.length)] : -1, hex: HEX[rnd(16)] + HEX[rnd(16)], ...extra });
}

function logMessage(t) {
  let r = hash1(seed++) * MSG_W;
  let m = MSG_TYPES[0];
  for (const x of MSG_TYPES) if ((r -= x[1]) < 0) {
    m = x;
    break;
  }
  st.log.push({ t, type: m[0], args: m[2](), ts: ((t * 1000) | 0) & 0xffff });
  if (st.log.length > 60) st.log.shift();
}

/** a stage's bus position crossed into stage `i` */
function enter(p, i, t) {
  if (i === 1) {
    p.kind = "msg";
    logMessage(t);
  } else if (i === 2) {
    p.dead = true;
    if (++st.batch.fill >= 10) {
      st.batch.fill = 0;
      st.batch.flash = 1;
      spawn("pkt", 4, 0.62, { n: st.seq++ });
    }
  } else if (i === 3 && p.kind === "pkt") {
    p.kind = "gz";
    st.gzip = 1;
  } else if (i === 5 && p.kind === "gz") {
    p.kind = "file";
    spawn("file", 10, 0.05);
  } else if (i === 6 && p.kind === "file") {
    p.dead = true;
    st.store.count = Math.min(40, st.store.count + 1);
  }
}

function step(L, t, dt) {
  // the page keeps producing events; a click is a small burst
  st.spawnT -= dt;
  if (st.spawnT <= 0) {
    st.spawnT = 0.14 + hash1(seed++) * 0.22;
    spawn("evt", 0, 0.35 + hash1(seed++) * 0.3);
  }
  // going offline holds batches on the wire, then sends them in order
  const net = st.net;
  if (t > net.nextFlip) {
    net.offline = !net.offline;
    net.nextFlip = t + (net.offline ? 3.2 : 11 + hash1(seed++) * 5);
  }
  // the player streams files back out of storage
  st.store.pullT -= dt;
  if (st.store.pullT <= 0 && st.store.count > 0) {
    st.store.pullT = 0.75;
    st.store.count--;
    spawn("play", 12, 0.75);
  }
  for (const p of st.parts) {
    const [a, b] = segSpan(L, p.seg);
    const len = Math.max(1, b - a);
    let v = p.kind === "gz" || p.kind === "pkt" ? 16 : 13;
    const stage = p.seg >> 1;
    if (stage === 4 && p.seg % 2 === 0) v *= 2.2;
    if (stage === 4 && p.seg % 2 === 0 && net.offline && p.u > 0.45) continue; // buffered while offline
    p.u += (v * dt) / len;
    while (p.u >= 1 && !p.dead) {
      p.u -= 1;
      p.seg++;
      if (p.seg > 2 * N - 2) {
        p.dead = true;
        break;
      }
      if (p.seg % 2 === 0) enter(p, p.seg >> 1, t);
    }
    // the player takes files in halfway down its stage
    if (p.kind === "play" && p.seg === 14 && p.u > 0.4) {
      p.dead = true;
      st.player.feed++;
    }
  }
  st.parts = st.parts.filter((p) => !p.dead);
  net.held = st.parts.filter((p) => p.seg === 8 && p.u > 0.45).length;
  st.batch.flash = Math.max(0, st.batch.flash - dt * 1.6);
  st.gzip = Math.max(0, st.gzip - dt * 0.9);
  for (let i = 0; i < 4; i++) st.alerts[i] = Math.max(0, st.alerts[i] - dt * 0.8);
  if (hash1(seed++) < dt * 0.5) st.alerts[rnd(4)] = 1;
}

/* ───────────────────────── drawing ───────────────────────── */

const dim = (v, a) => v * (0.35 + 0.65 * a);

/** solid text: its spaces blank the border underneath and keep the dot stream from showing through */
const SPACE = G(" ");
function label(f, x, y, str, hue, val) {
  let cx = Math.round(x);
  for (const ch of str) f.set(cx++, y, ch === " " ? 0.3 : val, hue, ch === " " ? SPACE : G(ch));
}

function drawStageFrame(f, r, i, focused, detail) {
  const hue = focused ? HUE.main : HUE.fg;
  f.box(r.x, r.y, r.w, r.h, hue, focused ? 1 : 0.5, focused);
  const n = String(i + 1).padStart(2, "0");
  label(f, r.x + 6, r.y, ` ${n} · ${STAGES[i].label} `, focused ? HUE.main : HUE.white, focused ? 1 : 0.75);
  // folded stages (and the overview) say what they do in one line
  if (!detail) label(f, r.x + 7, r.y + 1 + (r.h > 4 ? 1 : 0), STAGES[i].sub, HUE.fg, focused ? 0.85 : 0.5);
}

/** a small browser window; the player draws the same page a few seconds late */
function miniPage(f, box, tt, a, opts = {}) {
  if (box.h < 7 || box.w < 26) return;
  const v = (x) => dim(x, a);
  f.box(box.x, box.y, box.w, box.h, opts.player ? HUE.alt : HUE.fg, v(0.55));
  const r = { x: box.x + 2, y: box.y + 1, w: box.w - 4, h: box.h - 2 };
  f.text(r.x, r.y, "●", HUE.hot, v(0.9));
  f.text(r.x + 2, r.y, "●", HUE.main, v(0.9));
  f.text(r.x + 4, r.y, "●", HUE.alt, v(0.9));
  f.text(r.x + 7, r.y, opts.player ? "replay · sandboxed iframe" : "app.example/checkout", HUE.fg, v(0.6));
  for (let x = 0; x < r.w; x++) f.set(r.x + x, r.y + 1, v(0.25), HUE.fg, G("─"));
  const cy = r.y + 2, ch = r.h - (opts.player ? 4 : 2);
  // page body: a header bar, a cart list that grows and shrinks, an email field and a button
  const rows = [];
  rows.push(["▀".repeat(Math.min(r.w - 2, 48)), HUE.fg, 0.35]);
  rows.push([""]);
  const items = 2 + (Math.floor(tt / 3.1) % 4);
  for (let k = 0; k < items; k++) {
    const fresh = k === items - 1 && tt % 3.1 < 0.6;
    rows.push([`▪ item ${k + 1}  ${"─".repeat(6 + ((k * 5) % 9))}  ${(12 + k * 7) % 50}.00`, fresh ? HUE.alt : HUE.fg, fresh ? 0.95 : 0.5]);
  }
  rows.push([""]);
  rows.push([`email  [ ${opts.player ? "*****************" : "a.user@example.com"} ]`, opts.player ? HUE.hot : HUE.fg, 0.6]);
  rows.push([""]);
  rows.push(["[ Place order ]", HUE.main, 0.75]);
  const sp = ch >= rows.length * 2 ? 2 : 1;
  if (opts.player) st.replaySpans = [];
  for (let k = 0; k < rows.length && k * sp < ch; k++) {
    if (!rows[k][0]) continue;
    const y = cy + Math.round(k * sp);
    f.text(r.x + 2, y, rows[k][0], rows[k][1], v(rows[k][2]));
    // dots settle just under each replayed row, as if drawing it
    if (opts.player) st.replaySpans.push([r.x + 2, r.x + 2 + rows[k][0].length, y + 0.55]);
  }
  // the cursor wanders and clicks every couple of seconds
  const mx = r.x + 2 + (r.w - 6) * (0.5 + 0.42 * Math.sin(tt * 0.63));
  const my = cy + (ch - 1) * (0.5 + 0.45 * Math.sin(tt * 0.97 + 1.3));
  const ph = tt % 2.4;
  if (ph < 0.45) {
    const rr = ph * 7;
    for (let k = 0; k < 10; k++) {
      const an = (k / 10) * Math.PI * 2;
      f.plot(mx + Math.cos(an) * rr, my + Math.sin(an) * rr * 0.5, v(0.7 * (1 - ph / 0.45)), HUE.alt, G("·"));
    }
  }
  f.set(mx, my, v(1), HUE.white, G("↖"));
  if (!opts.player) {
    st.pageCursor = { x: mx, y: my };
    st.clickAge = ph;
  }
  if (opts.player) {
    // scrub bar: played, playhead, the rest
    const y = r.y + r.h - 1, bw = Math.max(8, r.w - 16);
    const total = 190, cur = (opts.clock || 0) % total;
    const head = Math.round((cur / total) * bw);
    f.text(r.x, y, "▶", HUE.main, v(1));
    for (let x = 0; x < bw; x++) f.set(r.x + 2 + x, y, v(x < head ? 0.85 : 0.3), x < head ? HUE.main : HUE.fg, G(x === head ? "●" : x < head ? "═" : "─"));
    const mm = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
    f.text(r.x + 3 + bw, y, `${mm(cur)} / ${mm(total)}`, HUE.fg, v(0.7));
  }
}

function drawMessages(f, r, t, a) {
  const v = (x) => dim(x, a);
  const idle = Math.floor(t * 2) % 5;
  f.text(r.x, r.y, "requestIdleCallback", HUE.fg, v(0.55));
  for (let k = 0; k < 4; k++) f.set(r.x + 21 + k * 2, r.y, v(k < idle ? 0.9 : 0.3), HUE.alt, G(k < idle ? "■" : "□"));
  const lines = Math.max(0, r.h - 2);
  const shown = st.log.slice(-lines);
  shown.forEach((m, k) => {
    const y = r.y + 2 + (lines - shown.length) + k;
    const age = t - m.t;
    const fresh = age < 0.35;
    f.text(r.x, y, m.ts.toString(16).padStart(4, "0"), HUE.fg, v(0.4));
    f.text(r.x + 6, y, m.type, fresh ? HUE.white : HUE.alt, v(fresh ? 1 : 0.75));
    const masked = m.args.endsWith("***");
    f.text(r.x + 25, y, masked ? m.args.slice(0, -3) : m.args, HUE.fg, v(0.55));
    if (masked) {
      f.text(r.x + 25 + m.args.length - 3, y, "***", HUE.hot, v(0.95));
      if (r.w > 64) f.text(r.x + 46, y, "← masked before it leaves the page", HUE.hot, v(0.6));
    }
  });
}

function drawBatches(f, r, t, a) {
  const v = (x) => dim(x, a);
  const b = st.batch;
  f.text(r.x, r.y, "batch v3", HUE.white, v(0.85));
  f.text(r.x + 10, r.y, "· the player reads v1, v2 and v3", HUE.fg, v(0.5));
  const lanes = ["player", "assets", "devtools", "analytics"];
  const bw = Math.max(6, Math.min(44, r.w - 16));
  const fills = [b.fill / 10, ...b.lanes.map((l, k) => (l + t * (0.05 + k * 0.03)) % 1)];
  lanes.forEach((name, k) => {
    const y = r.y + 2 + k * 2;
    if (y >= r.y + r.h - 1) return;
    f.text(r.x, y, name.padEnd(10), HUE.fg, v(0.6));
    const n = Math.round(fills[k] * bw);
    for (let x = 0; x < bw; x++) f.set(r.x + 11 + x, y, v(x < n ? 0.85 : 0.22), k === 0 ? HUE.main : HUE.alt, G(x < n ? "█" : "░"));
  });
  if (b.flash > 0 && r.h > 11) f.text(r.x + 11, r.y + 10, "flush → worker", HUE.main, v(b.flash));
}

function drawWorker(f, r, t, a) {
  const v = (x) => dim(x, a);
  const w = Math.max(10, Math.min(56, r.w - 14));
  // main thread stays mostly free; the worker carries the load
  f.text(r.x, r.y, "main thread", HUE.fg, v(0.55));
  for (let x = 0; x < w; x++) {
    const busy = hash1(Math.floor(t * 6 - x * 0.7) + 991) < 0.12;
    f.set(r.x + 13 + x, r.y, v(busy ? 0.6 : 0.18), HUE.fg, G(busy ? "▪" : "·"));
  }
  f.text(r.x, r.y + 1, "worker", HUE.alt, v(0.85));
  const tasks = ["batch", "gzip", "send"];
  for (let x = 0; x < w; x++) {
    const k = Math.floor((x + t * 9) / 7) % 3;
    f.set(r.x + 13 + x, r.y + 1, v(0.75), k === 1 ? HUE.main : HUE.alt, G(k === 1 ? "▓" : "█"));
  }
  tasks.forEach((s, k) => f.text(r.x + 13 + k * 14, r.y + 2, s, HUE.fg, v(0.5)));
  if (r.h < 9) return;
  // gzip: a wide block squeezes down, over and over
  const ph = (t * 0.45) % 1;
  const gw = Math.round(30 - 20 * smooth(0.2, 0.7, ph));
  f.text(r.x, r.y + 4, "gzip", HUE.main, v(0.85));
  for (let x = 0; x < gw; x++) f.set(r.x + 13 + x, r.y + 4, v(0.8), HUE.main, G(gw < 15 ? "▓" : "█"));
  // FIFO: batches leave strictly in order
  f.text(r.x, r.y + 6, "send FIFO", HUE.fg, v(0.6));
  // a train of batches moving right, oldest in front, a new one joining at the back
  const step = 9, n = Math.max(1, Math.floor((w - 4) / step));
  const off = (t * 7) % step, lead = Math.floor((t * 7) / step);
  for (let k = 0; k < n; k++) {
    const x = r.x + 13 + k * step + off;
    if (x + 4 < r.x + 13 + w) f.text(x, r.y + 6, `#${40 + lead + (n - 1 - k)}`, HUE.white, v(0.7));
  }
  if (r.h < 14) return;
  // heuristics now run here, not on the backend
  f.text(r.x, r.y + 9, "on-device heuristics", HUE.fg, v(0.6));
  ["rage click", "dead click", "cpu", "memory"].forEach((s, k) => {
    const on = st.alerts[k];
    const x = r.x + k * 16;
    f.set(x, r.y + 11, v(on > 0 ? 1 : 0.3), on > 0 ? HUE.hot : HUE.fg, G(on > 0 ? "◉" : "○"));
    f.text(x + 2, r.y + 11, s, on > 0 ? HUE.hot : HUE.fg, v(on > 0 ? 0.95 : 0.5));
    if (on > 0.5) f.text(x + 2 + s.length + 1, r.y + 11, "!", HUE.hot, v(1));
  });
}

function drawWire(f, r, t, a) {
  const v = (x) => dim(x, a);
  const net = st.net;
  f.text(r.x, r.y, net.offline ? "○ offline · buffering" : "● online", net.offline ? HUE.hot : HUE.alt, v(0.95));
  if (net.offline) f.text(r.x + 23, r.y, `${net.held} held, sent in order when back`, HUE.fg, v(0.55));
  const y = r.y + Math.min(3, r.h - 1);
  const w = Math.max(10, r.w - 18);
  f.text(r.x, y, "browser", HUE.fg, v(0.6));
  for (let x = 0; x < w; x++) f.set(r.x + 9 + x, y, v(0.3), HUE.fg, G("═"));
  f.text(r.x + 10 + w, y, "ingest", HUE.fg, v(0.6));
  if (!net.offline) for (let k = 0; k < 5; k++) {
    const x = r.x + 9 + ((k * w) / 5 + t * 34) % w;
    f.text(x, y, "▒▒", HUE.main, v(0.9));
  }
  else for (let k = 0; k < Math.min(net.held, 6); k++) f.text(r.x + 9 + k * 3, y, "▒▒", HUE.main, v(0.6));
  if (r.h > 7) f.text(r.x, y + 2, "conditional recording: starts only when a rule matches", HUE.fg, v(0.45));
}

function drawIngest(f, r, t, a) {
  const v = (x) => dim(x, a);
  const w = Math.max(10, Math.min(50, r.w - 14));
  for (let k = 0; k < 3; k++) {
    const y = r.y + k * 2;
    if (y >= r.y + r.h - 1) break;
    f.text(r.x, y, `go ${k + 1}`, HUE.alt, v(0.75));
    for (let x = 0; x < w; x++) f.set(r.x + 6 + x, y, v(0.22), HUE.fg, G("─"));
    const x = (t * (14 + k * 3) + k * 11) % w;
    f.text(r.x + 6 + x, y, "■", HUE.alt, v(0.95));
  }
  if (r.h > 8) f.text(r.x, r.y + 7, "parse · split by kind · write", HUE.fg, v(0.5));
}

function drawStorage(f, r, t, a) {
  const v = (x) => dim(x, a);
  const files = ["dom.mob", "devtools.mob", "assets"];
  files.forEach((name, k) => {
    const y = r.y + k * 2;
    if (y >= r.y + r.h - 1) return;
    f.text(r.x, y, "■", HUE.alt, v(0.8));
    f.text(r.x + 2, y, `sessions/7c1e/${name}`.padEnd(26), HUE.fg, v(0.65));
    const bw = Math.max(4, Math.min(30, r.w - 32));
    const n = Math.round((((st.store.files[k] + t * 0.03 * (k + 1)) % 1) * 0.8 + 0.2) * bw);
    for (let x = 0; x < bw; x++) f.set(r.x + 30 + x, y, v(x < n ? 0.75 : 0.2), HUE.alt, G(x < n ? "█" : "░"));
  });
  if (r.h > 8) f.text(r.x, r.y + 7, `${st.store.count} files queued for the player`, HUE.fg, v(0.5));
}

// [preferred width, preferred height, draw]: each detail sits centred in its open stage
const DETAIL = [
  [66, 22, (f, r, t, a) => miniPage(f, r, t, a)],
  [96, 26, drawMessages],
  [64, 12, drawBatches],
  [72, 14, drawWorker],
  [80, 7, drawWire],
  [64, 8, drawIngest],
  [72, 8, drawStorage],
  [66, 22, (f, r, t, a) => miniPage(f, r, t - 3.5, a, { player: true, clock: 42 + st.player.feed * 0.75 })],
];
const fit = (r, w, h) => {
  const cw = Math.min(r.w, w), ch = Math.min(r.h, h);
  return { x: r.x + Math.floor((r.w - cw) / 2), y: r.y + Math.floor((r.h - ch) / 2), w: cw, h: ch };
};

function drawPart(f, L, p) {
  const [a, b] = segSpan(L, p.seg);
  const y = Math.round(a + (b - a) * p.u);
  const x = L.bus;
  // a short trail above
  f.plot(x, y - 1, 0.35, HUE.fg, G("·"));
  if (p.kind === "evt") f.set(x, y, 0.95, HUE.alt, p.g);
  else if (p.kind === "msg") f.text(x, y, p.hex, HUE.white, 0.9);
  else if (p.kind === "pkt") f.text(x - 1, y, "▓▓▓", HUE.main, 1);
  else if (p.kind === "gz") f.text(x, y, "▒▒", HUE.main, 0.95);
  else if (p.kind === "file") f.set(x, y, 0.95, HUE.alt, G("■"));
  else f.set(x, y, 0.95, HUE.white, G("■"));
}

export default {
  id: "pipeline",
  title: "TRACKER_PIPELINE",
  focus: -1,
  dotHues: DOT_HUES,
  region: [0.04, 0.96],
  regionY: [0, 1],

  init() {
    if (!st) reset();
  },

  frame(f, t, dt, S, input) {
    f.clear();
    dt = Math.min(dt, 0.1);
    const focus = this.focus;
    const L = layout(S, focus, this.region, this.regionY, dt);
    // where each open stage's detail sits: the stream detours around it
    for (let i = 0; i < N; i++) {
      const r = L.rects[i];
      if (r.h >= (focus < 0 ? 9 : 7) && r.open > 0.25) L.content[i] = fit({ x: r.x + 7, y: r.y + 2, w: r.w - 10, h: r.h - 3 }, DETAIL[i][0], DETAIL[i][1]);
    }
    // the open batch stage: where its lane bars are, for messages sorting into them
    L.lanes = null;
    const bc = L.content[2];
    if (bc && focus === 2) {
      const bw = Math.max(6, Math.min(44, bc.w - 16));
      L.lanes = { x: bc.x + 11, w: bw, ys: [0, 1, 2, 3].map((k) => bc.y + 2 + k * 2), fill: [Math.max(0.15, st.batch.fill / 10), 0.6, 0.8, 0.5] };
    }
    L.shelfX = L.rects[6].x + 7 + STAGES[6].sub.length + 3;
    if (focus !== 0) st.pageCursor = null;
    if (focus !== 7) st.replaySpans = null;
    step(L, t, dt);
    stepStream(L, t, dt, input, focus, st);
    // the bus: one line down the left, through every stage
    const top = L.rects[0].y, bot = L.rects[N - 1].y + L.rects[N - 1].h - 1;
    for (let y = top; y <= bot; y++) f.set(L.bus, y, 0.22, HUE.fg, G("│"));
    for (let i = 0; i < N; i++) {
      const r = L.rects[i];
      const focused = i === focus;
      // a stage opens into its detail once it has room (in the overview, every stage gets a little)
      const detail = !!L.content[i];
      drawStageFrame(f, r, i, focused, detail);
      f.set(L.bus, r.y, 0.5, focused ? HUE.main : HUE.fg, G("┼"));
      f.set(L.bus, r.y + r.h - 1, 0.5, focused ? HUE.main : HUE.fg, G("┼"));
      if (detail) {
        const draw = DETAIL[i][2];
        const c = L.content[i];
        draw(f, c, t, focused ? r.open : r.open * 0.6);
        // a tap from the bus into the detail, with data running along it
        const ty = c.y + Math.min(1, c.h - 1);
        for (let x = L.bus + 1; x < c.x - 1; x++) f.plot(x, ty, 0.3, HUE.fg, G("─"));
        f.plot(L.bus + 1 + ((t * 12) % Math.max(1, c.x - L.bus - 2)), ty, 0.9, HUE.alt, G("•"));
      }
    }
    for (const p of st.parts) drawPart(f, L, p);
    drawStream(f);
  },
};
