// How the OpenReplay tracker works: the live page, the tracker's stages and the player, stacked top
// to bottom with the data flowing down a bus on their left. The page sets `focus` (the stage the
// reader is on, or -1 for the overview) and `region` / `regionY` (the part of the screen the
// pipeline may use). The focused stage opens into its detail while the others fold to one line,
// and the data stream (pipeline-stream.js) fills that detail: its log, lanes, queue and files are
// made of the same dots that flow down the bus. The data is one session that keeps pace with the
// reader: it waits at the door of the next stage, and only loops end to end from the player on
// (`focus` 8 is the closing overview, where the loop keeps running).
import { HUE, G, clamp, hash1 } from "../engine/util.js";
import { stepStream, drawStream, KINDS, EXTRA_HUES } from "./pipeline-stream.js";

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
const ARGS = {
  MouseMove: () => `x=${rnd(1400)} y=${rnd(800)}`,
  MouseClick: () => `id=${rnd(400)} label="Place order"`,
  SetNodeAttribute: () => `id=${rnd(400)} class`,
  CreateElementNode: () => `id=${400 + rnd(99)} <li>`,
  RemoveNode: () => `id=${rnd(400)}`,
  SetInputValue: () => `id=77 value=***`,
  SetViewportScroll: () => `y=${rnd(2400)}`,
  ConsoleLog: () => `level=warn`,
  NetworkRequest: () => `POST /api/cart 200`,
};
let seed = 1;
const rnd = (n) => Math.floor(hash1(seed++) * n);

let st = null;

function reset() {
  st = {
    h: new Float32Array(N).fill(FOLDED + 4),
    lines: [],
    net: { offline: false, nextFlip: 9, held: 0 },
    alerts: [0, 0, 0, 0],
    flash: 0,
    gzip: 0,
    queued: [],
    shelved: 0,
    pageSrc: null,
    replay: null,
    // the stream calls this when a message reaches the log
    log(kind, t) {
      const types = KINDS[kind][2];
      const type = types[rnd(types.length)];
      st.lines.push({ t, type, args: ARGS[type](), ts: ((t * 1000) | 0) & 0xffff, hue: KINDS[kind][0] });
      if (st.lines.length > 60) st.lines.shift();
    },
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
  return { bus: x0 + 3, rects, x0, x1, cols: S.cols, rows: S.rows, ax: S.ax, content: [], geo: [] };
}

/** where each open stage's moving parts live: shared by its drawing and by the stream */
function geometry(i, c) {
  const rowsIn = (ys) => ys.filter((y) => y < c.y + c.h - 1);
  switch (i) {
    case 1:
      return { x: c.x + 6, newest: c.y + 2 + Math.max(1, c.h - 2) - 1 };
    case 2:
      return { x: c.x + 11, w: Math.max(6, Math.min(16, c.w - 22)), ys: rowsIn([0, 1, 2, 3].map((k) => c.y + 2 + k * 2)) };
    case 3:
      return { x: c.x + 13, w: Math.max(10, Math.min(56, c.w - 14)), gzipY: c.y + 4, queueY: c.y + 7 };
    case 4:
      return { x0: c.x + 9, x1: c.x + 9 + Math.max(10, c.w - 18), y: c.y + Math.min(3, c.h - 1) };
    case 5:
      return { x0: c.x + 6, x1: c.x + 6 + Math.max(10, Math.min(50, c.w - 14)), ys: rowsIn([0, 1, 2].map((k) => c.y + k * 2)) };
    case 6:
      return { x: c.x + 30, w: Math.max(4, Math.min(30, c.w - 32)), ys: rowsIn([0, 1, 2].map((k) => c.y + k * 2)) };
  }
  return {}; // the page and the player report theirs while drawing
}

function step(t, dt) {
  // going offline holds batches on the wire, then sends them in order
  const net = st.net;
  if (t > net.nextFlip) {
    net.offline = !net.offline;
    net.nextFlip = t + (net.offline ? 3.2 : 11 + hash1(seed++) * 5);
  }
  st.flash = Math.max(0, st.flash - dt * 1.6);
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
/** a faint track the dots fill (dim enough that dots draw over it) */
function track(f, x, y, w, a) {
  for (let k = 0; k < w; k++) f.set(x + k, y, dim(0.16, a), HUE.fg, G("░"));
}

function drawStageFrame(f, r, i, focused, detail) {
  const hue = focused ? HUE.main : HUE.fg;
  f.box(r.x, r.y, r.w, r.h, hue, focused ? 1 : 0.5, focused);
  const n = String(i + 1).padStart(2, "0");
  label(f, r.x + 6, r.y, ` ${n} · ${STAGES[i].label} `, focused ? HUE.main : HUE.white, focused ? 1 : 0.75);
  // folded stages (and the overview) say what they do in one line
  if (!detail) label(f, r.x + 7, r.y + 1 + (r.h > 4 ? 1 : 0), STAGES[i].sub, HUE.fg, focused ? 0.85 : 0.5);
}

/** a small browser window. The live one tells the stream where its events come from; the
 * player's copy is typed back in by the data that arrives (st.replay.reveal) */
function miniPage(f, box, tt, a, opts = {}) {
  if (box.h < 7 || box.w < 26) return;
  const v = (x) => dim(x, a);
  f.box(box.x, box.y, box.w, box.h, opts.player ? HUE.alt : HUE.fg, v(0.55));
  const r = { x: box.x + 2, y: box.y + 1, w: box.w - 4, h: box.h - 2 };
  f.text(r.x, r.y, "●", HUE.hot, v(0.9));
  f.text(r.x + 2, r.y, "●", HUE.main, v(0.9));
  f.text(r.x + 4, r.y, "●", HUE.alt, v(0.9));
  const title = opts.player ? "replay · sandboxed iframe" : "app.example/checkout";
  f.text(r.x + 7, r.y, title, HUE.fg, v(0.6));
  for (let x = 0; x < r.w; x++) f.set(r.x + x, r.y + 1, v(0.25), HUE.fg, G("─"));
  const cy = r.y + 2, ch = r.h - (opts.player ? 4 : 2);
  // page body: a header bar, a cart list that grows and shrinks, an email field and a button
  const rows = [];
  rows.push(["▀".repeat(Math.min(r.w - 2, 48)), HUE.fg, 0.35]);
  rows.push([""]);
  const items = opts.player ? 4 : 2 + (Math.floor(tt / 3.1) % 4);
  let fresh = null;
  for (let k = 0; k < items; k++) {
    const isNew = !opts.player && k === items - 1 && tt % 3.1 < 0.6;
    rows.push([`▪ item ${k + 1}  ${"─".repeat(6 + ((k * 5) % 9))}  ${(12 + k * 7) % 50}.00`, isNew ? HUE.alt : HUE.fg, isNew ? 0.95 : 0.5, "item"]);
  }
  rows.push([""]);
  rows.push([`email  [ ${opts.player ? "*****************" : "a.user@example.com"} ]`, opts.player ? HUE.hot : HUE.fg, 0.6, "email"]);
  rows.push([""]);
  rows.push(["[ Place order ]", HUE.main, 0.75, "button"]);
  const sp = ch >= rows.length * 2 ? 2 : 1;
  const placed = [];
  for (let k = 0; k < rows.length && k * sp < ch; k++) if (rows[k][0]) placed.push([r.x + 2, rows[k][0].length, cy + Math.round(k * sp), k]);

  if (opts.player) {
    // the replay: rows appear character by character as the data lands
    const rp = st.replay;
    if (!rp || rp.rows.length !== placed.length || rp.rows[0][0] !== placed[0][0] || rp.rows[0][2] !== placed[0][2]) {
      st.replay = { rows: placed.map(([x, len, y]) => [x, len, y]), reveal: placed.map(() => 0), pending: placed.map(() => 0), done: 0 };
    }
    const R = st.replay;
    placed.forEach(([x, len, y, k], j) => {
      const n = R.reveal[j];
      if (n > 0) f.text(x, y, rows[k][0].slice(0, n), rows[k][1], v(rows[k][2]));
    });
    const total = R.rows.reduce((s, row) => s + row[1], 0), got = R.reveal.reduce((s, n) => s + n, 0);
    if (got >= total) {
      // fully rebuilt: hold it a moment, then the next session starts from a blank page
      R.done += 1 / 60;
      if (R.done > 2.5) st.replay = null;
    }
    // scrub bar: how much of the session has been rebuilt
    const y = r.y + r.h - 1, bw = Math.max(8, r.w - 16);
    const head = Math.round((got / Math.max(1, total)) * bw);
    f.text(r.x, y, "▶", HUE.main, v(1));
    for (let x = 0; x < bw; x++) f.set(r.x + 2 + x, y, v(x < head ? 0.85 : 0.3), x < head ? HUE.main : HUE.fg, G(x === head ? "●" : x < head ? "═" : "─"));
    const mm = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
    f.text(r.x + 3 + bw, y, `${mm((got / Math.max(1, total)) * 190)} / ${mm(190)}`, HUE.fg, v(0.7));
    if (got / Math.max(1, total) < 0.3) return;
  } else {
    for (const [x, len, y, k] of placed) {
      f.text(x, y, rows[k][0], rows[k][1], v(rows[k][2]));
      if (rows[k][3] === "item" && rows[k][1] === HUE.alt) fresh = [x, x + len, y];
    }
  }
  // the cursor wanders and clicks every couple of seconds (in the replay, the same path)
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
    const pick = (tag) => placed.find((p) => rows[p[3]][3] === tag);
    const item = fresh || (() => {
      const p = placed.filter((q) => rows[q[3]][3] === "item");
      const q = p[rnd(p.length)];
      return q && [q[0], q[0] + q[1], q[2]];
    })();
    const em = pick("email"), bt = pick("button");
    st.pageSrc = {
      cursor: [mx, my],
      fresh: item || [r.x + 2, r.x + 20, cy + 2],
      email: em ? [em[0] + 9, em[0] + em[1] - 2, em[2]] : [r.x + 2, r.x + 20, cy + 4],
      button: bt ? [bt[0], bt[0] + bt[1], bt[2]] : [r.x + 2, r.x + 16, cy + 6],
      title: [r.x + 7, r.x + 7 + title.length, r.y],
      edge: r.x + r.w - 1,
      top: cy,
      bottom: cy + ch - 1,
    };
  }
}

function drawMessages(f, r, t, a) {
  const v = (x) => dim(x, a);
  const idle = Math.floor(t * 2) % 5;
  f.text(r.x, r.y, "requestIdleCallback", HUE.fg, v(0.55));
  for (let k = 0; k < 4; k++) f.set(r.x + 21 + k * 2, r.y, v(k < idle ? 0.9 : 0.3), HUE.alt, G(k < idle ? "■" : "□"));
  const lines = Math.max(0, r.h - 2);
  const shown = st.lines.slice(-lines);
  shown.forEach((m, k) => {
    const y = r.y + 2 + (lines - shown.length) + k;
    const fresh = t - m.t < 0.35;
    f.text(r.x, y, m.ts.toString(16).padStart(4, "0"), HUE.fg, v(0.4));
    // each line takes the colour of the dot that became it
    f.text(r.x + 6, y, m.type, fresh ? HUE.white : m.hue, v(fresh ? 1 : 0.8));
    const masked = m.args.endsWith("***");
    f.text(r.x + 25, y, masked ? m.args.slice(0, -3) : m.args, HUE.fg, v(0.55));
    if (masked) {
      f.text(r.x + 25 + m.args.length - 3, y, "***", HUE.hot, v(0.95));
      if (r.w > 64) f.text(r.x + 46, y, "← masked before it leaves the page", HUE.hot, v(0.6));
    }
  });
}

const LANES = [["player", 1], ["assets", 2], ["devtools", 6], ["analytics", 5]];
function drawBatches(f, r, t, a, g) {
  const v = (x) => dim(x, a);
  f.text(r.x, r.y, "batch v3", HUE.white, v(0.85));
  f.text(r.x + 10, r.y, "· the player reads v1, v2 and v3", HUE.fg, v(0.5));
  g.ys.forEach((y, k) => {
    f.text(r.x, y, LANES[k][0].padEnd(10), LANES[k][1], v(0.75));
    // the bar is a track; the dots that arrive are its fill
    f.text(g.x - 1, y, "[", HUE.fg, v(0.45));
    track(f, g.x, y, g.w, a);
    f.text(g.x + g.w, y, "]", HUE.fg, v(0.45));
  });
  // one or the other: a space does not erase what is under it
  if (st.flash > 0) f.text(g.x + g.w + 3, g.ys[0], "flush → worker", HUE.main, v(st.flash));
  else f.text(g.x + g.w + 3, g.ys[0], "fills, then packs", HUE.fg, v(0.4));
}

function drawWorker(f, r, t, a, g) {
  const v = (x) => dim(x, a);
  const w = g.w;
  // main thread stays mostly free; the worker carries the load
  f.text(r.x, r.y, "main thread", HUE.fg, v(0.55));
  for (let x = 0; x < w; x++) {
    const busy = hash1(Math.floor(t * 6 - x * 0.7) + 991) < 0.12;
    f.set(g.x + x, r.y, v(busy ? 0.6 : 0.18), HUE.fg, G(busy ? "▪" : "·"));
  }
  f.text(r.x, r.y + 1, "worker", HUE.alt, v(0.85));
  for (let x = 0; x < w; x++) {
    const k = Math.floor((x + t * 9) / 7) % 3;
    f.set(g.x + x, r.y + 1, v(0.6), k === 1 ? HUE.main : HUE.alt, G(k === 1 ? "▓" : "█"));
  }
  ["batch", "gzip", "send"].forEach((s, k) => f.text(g.x + k * 14, r.y + 2, s, HUE.fg, v(0.5)));
  // the bricks themselves are dots: gzip squeezes one here, then it joins the send queue
  f.text(r.x, g.gzipY, "gzip", st.gzip > 0 ? HUE.main : HUE.fg, v(0.6 + 0.4 * st.gzip));
  f.text(r.x, g.queueY, "send FIFO", HUE.fg, v(0.6));
  for (const [x, n] of st.queued) f.text(x - 1, g.queueY + 1, `#${n}`, HUE.fg, v(0.5));
  if (r.h < 14) return;
  // heuristics now run here, not on the backend
  f.text(r.x, r.y + 10, "on-device heuristics", HUE.fg, v(0.6));
  ["rage click", "dead click", "cpu", "memory"].forEach((s, k) => {
    const on = st.alerts[k];
    const x = r.x + k * 16;
    f.set(x, r.y + 12, v(on > 0 ? 1 : 0.3), on > 0 ? HUE.hot : HUE.fg, G(on > 0 ? "◉" : "○"));
    f.text(x + 2, r.y + 12, s, on > 0 ? HUE.hot : HUE.fg, v(on > 0 ? 0.95 : 0.5));
    if (on > 0.5) f.text(x + 2 + s.length + 1, r.y + 12, "!", HUE.hot, v(1));
  });
}

function drawWire(f, r, t, a, g) {
  const v = (x) => dim(x, a);
  const net = st.net;
  f.text(r.x, r.y, net.offline ? "○ offline · buffering" : "● online", net.offline ? HUE.hot : HUE.alt, v(0.95));
  if (net.offline) f.text(r.x + 23, r.y, `${net.held} held, sent in order when back`, HUE.fg, v(0.55));
  f.text(r.x, g.y, "browser", HUE.fg, v(0.6));
  // the line is dim enough for the bricks to ride on top of it
  for (let x = g.x0; x < g.x1; x++) f.set(x, g.y, dim(0.22, a), HUE.fg, G("═"));
  f.text(g.x1 + 1, g.y, "ingest", HUE.fg, v(0.6));
  if (r.h > 6) f.text(r.x, g.y + 2, "conditional recording: starts only when a rule matches", HUE.fg, v(0.45));
}

function drawIngest(f, r, t, a, g) {
  const v = (x) => dim(x, a);
  g.ys.forEach((y, k) => {
    f.text(r.x, y, `go ${k + 1}`, HUE.alt, v(0.75));
    for (let x = g.x0; x < g.x1; x++) f.set(x, y, dim(0.2, a), HUE.fg, G("─"));
  });
  if (r.h > 7) f.text(r.x, r.y + 7, "unpack · parse · split by kind · write", HUE.fg, v(0.5));
}

function drawStorage(f, r, t, a, g) {
  const v = (x) => dim(x, a);
  ["dom.mob", "devtools.mob", "assets"].forEach((name, k) => {
    const y = g.ys[k];
    if (y === undefined) return;
    f.text(r.x, y, "■", HUE.alt, v(0.8));
    f.text(r.x + 2, y, `sessions/7c1e/${name}`.padEnd(26), HUE.fg, v(0.65));
    track(f, g.x, y, g.w, a);
  });
  if (r.h > 7) f.text(r.x, r.y + 7, `files fill, then pack into blocks · ${st.shelved} on the shelf`, HUE.fg, v(0.5));
}

// [preferred width, preferred height, draw]: each detail sits centred in its open stage
const DETAIL = [
  [66, 22, (f, r, t, a) => miniPage(f, r, t, a)],
  [96, 26, drawMessages],
  [64, 12, drawBatches],
  [72, 15, drawWorker],
  [80, 7, drawWire],
  [64, 8, drawIngest],
  [72, 8, drawStorage],
  [66, 22, (f, r, t, a) => miniPage(f, r, t - 3.5, a, { player: true })],
];
const fit = (r, w, h) => {
  const cw = Math.min(r.w, w), ch = Math.min(r.h, h);
  return { x: r.x + Math.floor((r.w - cw) / 2), y: r.y + Math.floor((r.h - ch) / 2), w: cw, h: ch };
};

export default {
  id: "pipeline",
  title: "TRACKER_PIPELINE",
  focus: -1,
  extraHues: EXTRA_HUES,
  region: [0.04, 0.96],
  regionY: [0, 1],

  init() {
    if (!st) reset();
  },

  frame(f, t, dt, S, input) {
    f.clear();
    dt = Math.min(dt, 0.1);
    const focus = this.focus;
    // 0–7 open that stage; -1 (intro) and 8 (closing) show the overview
    const open = focus >= 0 && focus < N ? focus : -1;
    const L = layout(S, open, this.region, this.regionY, dt);
    // before the session starts (the intro) the whole loop runs as a dimmed preview
    L.gate = focus < 0 || focus >= N - 1 ? N : focus + 1;
    L.ghost = focus < 0;
    // the open stage's detail, and the geometry its dots fill
    for (let i = 0; i < N; i++) {
      const r = L.rects[i];
      if (i === focus && r.h >= 7 && r.open > 0.25) {
        L.content[i] = fit({ x: r.x + 7, y: r.y + 2, w: r.w - 10, h: r.h - 3 }, DETAIL[i][0], DETAIL[i][1]);
        L.geo[i] = geometry(i, L.content[i]);
      }
    }
    L.shelfX = L.rects[6].x + 7 + STAGES[6].sub.length + 3;
    if (focus !== 0) st.pageSrc = null;
    if (focus !== 7) st.replay = null;
    step(t, dt);
    stepStream(L, t, dt, input, focus, st);
    // the bus: one line down the left, through every stage
    const top = L.rects[0].y, bot = L.rects[N - 1].y + L.rects[N - 1].h - 1;
    for (let y = top; y <= bot; y++) f.set(L.bus, y, 0.22, HUE.fg, G("│"));
    for (let i = 0; i < N; i++) {
      const r = L.rects[i];
      const focused = i === focus;
      const c = L.content[i];
      drawStageFrame(f, r, i, focused, !!c);
      f.set(L.bus, r.y, 0.5, focused ? HUE.main : HUE.fg, G("┼"));
      f.set(L.bus, r.y + r.h - 1, 0.5, focused ? HUE.main : HUE.fg, G("┼"));
      if (c) DETAIL[i][2](f, c, t, r.open, L.geo[i]);
    }
    drawStream(f, L.ghost ? 0.5 : 1);
  },
};
