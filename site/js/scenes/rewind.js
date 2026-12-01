// ENTROPY_REWIND: a word dissolves into a gas of punctuation and, on rewind, condenses back out
// of it exactly. The gas is a reversible block cellular automaton (Margolus neighbourhood,
// "Critters" rule), so every generation can be undone bit for bit: scrolling down plays time
// forward, scrolling up replays it backwards. Cursor strokes are recorded as XOR events keyed by
// generation, so rewinding un-does them and playing forward again replays them, like a session
// recording. The page sets `scroll` (px); the scene turns scroll movement into generations.
import { HUE, G, clamp, smooth, rng, hash1 } from "../engine/util.js";

/* ── 5×7 font, rows top → bottom ── */
const FONT = {
  A: ".###.#...##...#######...##...##...#", B: "####.#...##...#####.#...##...#####.", C: ".###.#...##....#....#....#...#.###.",
  D: "####.#...##...##...##...##...#####.", E: "######....#....####.#....#....#####", I: ".###...#....#....#....#....#...###.",
  L: "#....#....#....#....#....#....#####", M: "#...###.###.#.##.#.##...##...##...#", N: "#...##...###..##.#.##..###...##...#",
  O: ".###.#...##...##...##...##...#.###.", P: "####.#...##...#####.#....#....#....", R: "####.#...##...#####.#.#..#..#.#...#",
  S: ".#####....#.....###.....#....#####.", T: "#####..#....#....#....#....#....#..", U: "#...##...##...##...##...##...#.###.",
  W: "#...##...##...##.#.##.#.##.#.#.#.#.", Y: "#...##...#.#.#...#....#....#....#..", V: "#...##...##...##...##...#.#.#...#..",
  "7": "#####....#...#...#...#....#....#...",
};
const WORDS = ["REPLAY", "ENTROPY", "DELIRIUM", "REWIND", "SESSION"];

// 2×2 sub-cell patterns → glyph (bits: TL 1, TR 2, BL 4, BR 8)
const QUAD = [" ", "`", "'", '"', ",", "[", "/", "P", ".", "\\", "]", "7", "_", "L", "J", "#"].map((c) => (c === " " ? -1 : G(c)));

const rot180 = (s) => ((s & 1) << 3) | ((s & 2) << 1) | ((s & 4) >> 1) | ((s & 8) >> 3);
const pop = (s) => (s & 1) + ((s >> 1) & 1) + ((s >> 2) & 1) + ((s >> 3) & 1);
// Critters: two live cells → unchanged; otherwise complement, and a block of three also turns 180°
const FWD = new Uint8Array(16), BWD = new Uint8Array(16);
for (let s = 0; s < 16; s++) {
  const c = pop(s);
  FWD[s] = c === 2 ? s : c === 3 ? rot180(~s & 15) : ~s & 15;
}
for (let s = 0; s < 16; s++) BWD[FWD[s]] = s;

const PLAY_RATE = 22; // generations per second, idle playback
const REW_RATE = 90;
const MAX_STEPS = 8; // per frame, so a fast scroll can't spike the frame time
const SCROLL_K = 0.3; // generations per scrolled px
const SPARK = [[0, 0], [1, 0], [0, 1], [2, 1], [1, 2], [2, 2], [3, 1]]; // XOR'd at the cursor

let st = null;

function build(S) {
  const W = S.cols * 2, H = S.rows * 2;
  st = {
    W, H, s: new Uint8Array(W * H), gen: 0, goal: 0, word: -1, phase: "show", holdT: 2, peak: 380,
    events: new Map(), nEvt: 0, marks: [], lastScroll: null, recT: 0, dir: 0, dirS: 0, scrubT: 0,
    cnt: new Float32Array(S.cols * S.rows), tmp: new Float32Array(S.cols * S.rows), glow: new Float32Array(S.cols * S.rows),
    prev: new Uint8Array(S.cols * S.rows), ent: 0, entSmooth: 0,
  };
  nextWord();
}

function nextWord() {
  const { W, H, s } = st;
  st.word = (st.word + 1) % WORDS.length;
  st.events.clear();
  st.nEvt = 0;
  st.gen = 0;
  st.goal = 0;
  s.fill(0);
  const word = WORDS[st.word];
  // font pixels are square on screen: sites are 0.6 as wide as tall… per cell 2×2 sites keep the cell aspect
  const n = word.length, fw = n * 6 - 1;
  // font pixels in whole cells (2×2 sites), roughly square on screen (a cell is 0.6 as wide as tall)
  const syMax = 2 * Math.max(1, Math.floor((H * 0.25) / 7));
  let sx, sy;
  if (W >= 260) {
    const ky = Math.max(1, Math.min(syMax / 2, Math.floor((W * 0.4 * 0.6) / fw)));
    (sy = 2 * ky), (sx = 2 * Math.max(1, Math.round(ky / 0.6)));
  } else {
    // a narrow band (phones): the word fills the width, in pixels a little taller than square (a pixel
    // may then straddle a cell, which the 2×2 sub-cell glyphs draw fine)
    sx = Math.max(1, Math.floor((W * 0.94) / fw));
    sy = Math.max(2, Math.min(syMax, Math.round(sx * 0.6 * 1.5)));
  }
  const x0 = 2 * Math.floor((W - fw * sx) / 4), y0 = 2 * Math.floor((H - 7 * sy) / 4);
  const r = rng(1000 + st.word * 77);
  for (let k = 0; k < n; k++) {
    const glyph = FONT[word[k]] || "";
    for (let gy = 0; gy < 7; gy++)
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy * 5 + gx] !== "#") continue;
        for (let yy = 0; yy < sy; yy++)
          for (let xx = 0; xx < sx; xx++) {
            const X = x0 + (k * 6 + gx) * sx + xx, Y = y0 + gy * sy + yy;
            // near-solid letters (a figlet banner in #) with pinholes: grid-aligned solid shapes are
            // still lifes under Critters, the holes are where the letters start to sublimate
            if (r() < 0.975) s[Y * W + X] = 1;
          }
      }
  }
  st.peak = 300 + ((r() * 220) | 0);
}

/** one generation over the partition `off`, with the forward or inverse block table */
function blocks(T, off) {
  const { W, H, s } = st;
  for (let by = off; by < H + off; by += 2) {
    const r0 = (by % H) * W, r1 = ((by + 1) % H) * W;
    for (let bx = off; bx < W + off; bx += 2) {
      const x0 = bx % W, x1 = (bx + 1) % W;
      const a = s[r0 + x0] | (s[r0 + x1] << 1) | (s[r1 + x0] << 2) | (s[r1 + x1] << 3);
      const b = T[a];
      if (b === a) continue;
      s[r0 + x0] = b & 1;
      s[r0 + x1] = (b >> 1) & 1;
      s[r1 + x0] = (b >> 2) & 1;
      s[r1 + x1] = (b >> 3) & 1;
    }
  }
}

function xorEvent(e, replay) {
  const { W, H, s } = st;
  // the stored state alternates complement on odd generations; XOR is the same either way
  for (const [dx, dy] of SPARK) {
    const X = (e.x + dx + W) % W, Y = (e.y + dy + H) % H;
    s[Y * W + X] ^= 1;
  }
  if (replay !== undefined) st.marks.push({ x: e.x >> 1, y: e.y >> 1, t: 0, replay });
}

function forward() {
  const ev = st.events.get(st.gen);
  if (ev) for (const e of ev) xorEvent(e, true);
  blocks(FWD, st.gen & 1);
  st.gen++;
}
function backward() {
  st.gen--;
  blocks(BWD, st.gen & 1);
  const ev = st.events.get(st.gen);
  if (ev) for (const e of ev) xorEvent(e, false);
}

export default {
  id: "rewind",
  title: "ENTROPY_REWIND",
  scroll: 0,

  init(f, S) {
    build(S);
  },

  frame(f, t, dt, S, input) {
    const { cols, rows } = S;
    if (!st || st.W !== cols * 2 || st.H !== rows * 2) build(S);

    // ── timeline: idle playback, scroll scrubbing, the cycle of words ──
    const sc = this.scroll ?? 0;
    // the page held the band still for a while: scrolling done meanwhile doesn't count
    if (this.resync) (st.lastScroll = null), (this.resync = false);
    const dScroll = st.lastScroll === null ? 0 : sc - st.lastScroll;
    st.lastScroll = sc;
    if (st.phase === "play") {
      // the word crumbles slowly at first, then the gas gets going
      st.goal += PLAY_RATE * dt * (0.15 + 0.85 * smooth(0, 120, st.gen));
      if (st.gen >= st.peak) st.phase = "rew";
    } else if (st.phase === "rew") {
      st.goal -= REW_RATE * dt * smooth(0, 60, st.gen + 8);
      if (st.gen === 0 && st.goal <= 0) {
        st.phase = "hold";
        st.holdT = 2.6;
      }
    } else if (st.phase === "hold") {
      // the word is back, bit for bit: hold it, then decode-cut to the next one
      st.holdT -= dt;
      if (st.holdT <= 0) {
        if (st.gen === 0) {
          nextWord();
          this.cut = true;
          st.phase = "show";
          st.holdT = 1.8;
        } else st.phase = "rew";
      }
    } else {
      st.holdT -= dt;
      if (st.holdT <= 0) st.phase = "play";
    }
    st.goal = Math.max(0, st.goal + dScroll * SCROLL_K);
    const g0 = st.gen;
    for (let k = 0; k < MAX_STEPS && st.gen < Math.floor(st.goal); k++) forward();
    for (let k = 0; k < MAX_STEPS && st.gen > Math.ceil(st.goal); k++) backward();
    if (st.phase === "rew" && st.gen === 0 && st.goal < 0.5) st.goal = 0;
    st.dir = st.gen > g0 ? 1 : st.gen < g0 ? -1 : 0;
    // transport light: smoothed, so slow playback doesn't flicker between PLAY and HOLD
    st.dirS += (st.dir - st.dirS) * Math.min(1, dt * 4);
    st.scrubT = Math.abs(dScroll) > 0.5 ? 0.4 : Math.max(0, st.scrubT - dt);

    // ── cursor strokes become recorded events (only while time runs forward) ──
    st.recT -= dt;
    if (input.inside && st.dir > 0 && st.recT <= 0 && Math.abs(input.vx) + Math.abs(input.vy) > 0.4 && st.nEvt < 96) {
      const e = { x: Math.round(input.x * 2), y: Math.round(input.y * 2) };
      xorEvent(e);
      if (!st.events.has(st.gen)) st.events.set(st.gen, []);
      st.events.get(st.gen).push(e);
      st.nEvt++;
      st.recT = 0.08;
    }

    // ── draw: each cell shows its 2×2 sites as one glyph; local density sets brightness ──
    const { W, s, cnt, tmp, glow, prev } = st;
    const inv = st.gen & 1; // Critters complements the whole field on odd generations
    for (let y = 0, i = 0; y < rows; y++) {
      const r0 = 2 * y * W, r1 = r0 + W;
      for (let x = 0; x < cols; x++, i++) {
        let q = s[r0 + 2 * x] | (s[r0 + 2 * x + 1] << 1) | (s[r1 + 2 * x] << 2) | (s[r1 + 2 * x + 1] << 3);
        if (inv) q ^= 15;
        prev[i] = q;
        cnt[i] = pop(q) * 0.25;
      }
    }
    // separable box blur (radius 2 × 1) → coarse density; its entropy is the HUD's S
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        let a = 0;
        for (let k = -2; k <= 2; k++) a += cnt[y * cols + ((x + k + cols) % cols)];
        tmp[y * cols + x] = a / 5;
      }
    let ent = 0;
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const d = (tmp[i] + tmp[((y + 1) % rows) * cols + x] + tmp[((y - 1 + rows) % rows) * cols + x]) / 3;
        const q = prev[i];
        glow[i] = q ? Math.min(1, glow[i] * 0.86 + 0.1) : glow[i] * 0.8;
        const p = clamp(d, 0.001, 0.999);
        ent += -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p));
        if (!q) {
          f.v[i] = 0;
          continue;
        }
        const dense = smooth(0.18, 0.5, d);
        f.v[i] = 0.32 + 0.62 * dense;
        f.h[i] = dense > 0.75 ? HUE.white : dense > 0.25 ? HUE.main : HUE.alt;
        f.g[i] = QUAD[q];
      }
    let tot = 0;
    for (let i = 0; i < cols * rows; i++) tot += cnt[i];
    const pm = clamp(tot / (cols * rows), 0.001, 0.5);
    st.ent = ent / (cols * rows) / -(pm * Math.log2(pm) + (1 - pm) * Math.log2(1 - pm));
    st.entSmooth += (st.ent - st.entSmooth) * Math.min(1, dt * 6);

    // replayed / undone events flash where they happened
    for (let k = st.marks.length - 1; k >= 0; k--) {
      const m = st.marks[k];
      m.t += dt;
      if (m.t > 0.7) {
        st.marks.splice(k, 1);
        continue;
      }
      const v = 1 - m.t / 0.7;
      f.set(m.x, m.y, v, m.replay ? HUE.white : HUE.hot, G(m.replay ? "◆" : "◇"));
    }

    // ── the player's timeline: played part, playhead, recorded events as ticks ──
    const tl0 = 1, tl1 = cols - 2, span = Math.max(st.peak, st.gen, 1);
    for (let x = tl0; x <= tl1; x++) f.set(x, rows - 2, x - tl0 <= ((st.gen / span) * (tl1 - tl0)) ? 0.5 : 0.22, HUE.fg, G(x - tl0 <= ((st.gen / span) * (tl1 - tl0)) ? "═" : "─"));
    for (const g of st.events.keys()) f.set(tl0 + Math.round((g / span) * (tl1 - tl0)), rows - 2, 0.8, HUE.hot, G("┼"));
    f.set(tl0 + Math.round((st.gen / span) * (tl1 - tl0)), rows - 2, 1, HUE.white, G("●"));

    // ── HUD: transport, generation, coarse-grained entropy ──
    const scrub = st.scrubT > 0;
    const mode = st.dirS > 0.15 ? (scrub ? "▶▶ SCRUB" : "▶ PLAY") : st.dirS < -0.15 ? (scrub ? "◀◀ SCRUB" : "◀◀ REW") : "■ HOLD";
    const rec = st.nEvt ? `  ● ${st.nEvt} evt` : "";
    const hud = `${mode}  gen ${String(st.gen).padStart(5, "0")}${rec}`;
    for (let x = 0; x < hud.length + 2; x++) f.set(x, rows - 1, 0);
    f.text(1, rows - 1, hud, st.dirS < -0.15 ? HUE.hot : HUE.fg, 0.75);
    const bw = 16, fill = Math.round(clamp(st.entSmooth) * bw);
    const bar = `S/k ${"█".repeat(fill)}${"░".repeat(bw - fill)} ${st.entSmooth.toFixed(2)}`;
    for (let x = cols - bar.length - 2; x < cols; x++) f.set(x, rows - 1, 0);
    f.text(cols - bar.length - 1, rows - 1, bar, HUE.fg, 0.6);
  },
};
