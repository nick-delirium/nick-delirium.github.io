// The tracker pipeline's data, as a dense stream of dots: every particle is one sub-cell dot,
// coloured by the kind of message it carries. Particles ride the pipeline's route under spring
// physics with a little turbulence and shy away from the cursor. They leave the live page where it
// is clicked, detour through whichever stage is open, and get packed: the batcher stacks them into
// tidy bricks of dots that gzip halves (two dots to a slot), ingest unpacks them into three lanes,
// storage packs them again into big file blocks, and the player lifts a whole block down the bus and
// bursts it back into dots that settle into the replayed page. Behind them drifts a faint dust
// of dots on a turbulent flow field, which parts around the cursor anywhere on the pipeline.
import { HUE, clamp, noise2, hash1, dotGlyph } from "../engine/util.js";

// [hue, weight]: hue indexes the theme hues, then DOT_HUES (scene dotHues start at index 5)
const KINDS = [
  [HUE.main, 0.3], // mouse
  [HUE.alt, 0.28], // DOM mutations
  [5, 0.14], // scroll
  [HUE.hot, 0.08], // inputs (masked)
  [6, 0.11], // network
  [HUE.white, 0.09], // console
];
export const DOT_HUES = ["#b18cff", "#5ef2a0"];
const KIND_CDF = KINDS.reduce((a, [, w]) => (a.push((a.at(-1) || 0) + w), a), []);
const pickKind = (r) => KIND_CDF.findIndex((c) => r * KIND_CDF.at(-1) <= c);

const FLOW = 0, EMERGE = 1, PACKET = 2, STORED = 3, REBUILD = 4, SORT = 5;
// the batch lane each kind of message lands in: player, assets, devtools, analytics
const LANE_OF = [0, 0, 3, 0, 2, 2];
const PACKET_SIZE = 48; // a batch brick: 8 dots across, 6 down
const BLOCK = 192; // a stored file block

let P = null; // particle arrays
let D = null; // dust
let packets = [], nextPacket = 1, pullT = 0, storedQ = [];
const storedPos = [];
let seed = 7;
const rand = () => hash1(seed++);

function alloc(n) {
  P = {
    n,
    x: new Float32Array(n), y: new Float32Array(n), vx: new Float32Array(n), vy: new Float32Array(n),
    mode: new Uint8Array(n), kind: new Uint8Array(n), stage: new Int8Array(n), u: new Float32Array(n),
    orbit: new Uint8Array(n), lane: new Float32Array(n), speed: new Float32Array(n), pk: new Int32Array(n),
    ox: new Float32Array(n), oy: new Float32Array(n), timer: new Float32Array(n), sx: new Float32Array(n), sy: new Float32Array(n),
  };
  packets = [];
  storedQ = [];
}

/* ── the route: each stage owns the stretch from its top to the next stage's top ── */

/** polyline a particle follows through stage i: straight down the bus, or around the open panel */
function stagePath(L, i, orbit) {
  const r = L.rects[i];
  const yEnd = i < L.rects.length - 1 ? L.rects[i + 1].y : r.y + r.h - 1;
  const c = L.content[i];
  if (!orbit || !c) return [[L.bus, r.y], [L.bus, yEnd]];
  const left = c.x - 2, right = Math.min(L.x1 - 2, c.x + c.w + 1), top = c.y - 1, bot = c.y + c.h;
  return [[L.bus, r.y], [L.bus, top], [right, top], [right, bot], [left, bot], [L.bus, bot], [L.bus, yEnd]];
}

const pathCache = new Map();
function pathOf(L, i, orbit) {
  const key = i * 2 + (orbit ? 1 : 0);
  let p = pathCache.get(key);
  if (!p) {
    const pts = stagePath(L, i, orbit);
    const cum = [0];
    // lengths measured with rows stretched to the cell's real height, so speed looks even
    for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], (pts[k][1] - pts[k - 1][1]) / L.ax));
    p = { pts, cum, len: Math.max(1, cum.at(-1)) };
    pathCache.set(key, p);
  }
  return p;
}

/** point and direction at fraction u of a stage path */
function along(path, u) {
  const d = clamp(u) * path.len;
  const { pts, cum } = path;
  let k = 1;
  while (k < cum.length - 1 && cum[k] < d) k++;
  const a = pts[k - 1], b = pts[k];
  const seg = Math.max(1e-6, cum[k] - cum[k - 1]);
  const f = clamp((d - cum[k - 1]) / seg);
  const dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1;
  return [a[0] + dx * f, a[1] + dy * f, dx / m, dy / m];
}

/* ── lifecycle ── */

function respawn(i, L, st, t) {
  P.kind[i] = pickKind(rand());
  P.stage[i] = 0;
  P.orbit[i] = 0;
  P.pk[i] = 0;
  P.speed[i] = 9 + rand() * 9;
  P.lane[i] = rand() * 2 - 1;
  const c = L.content[0];
  if (c && st.pageCursor) {
    // the live page is open: data leaves it where the visitor acts, then heads for the bus
    const cur = st.pageCursor;
    const burst = st.clickAge < 0.35;
    const spread = burst ? 1.5 : 6;
    P.x[i] = P.ox[i] = clamp(cur.x + (rand() - 0.5) * spread * 2, c.x + 1, c.x + c.w - 2);
    P.y[i] = P.oy[i] = clamp(cur.y + (rand() - 0.5) * spread, c.y + 1, c.y + c.h - 2);
    P.vx[i] = P.vy[i] = 0;
    P.mode[i] = EMERGE;
    P.timer[i] = 0;
  } else {
    const r = L.rects[0];
    P.mode[i] = FLOW;
    P.u[i] = rand() * 0.2;
    P.x[i] = L.bus + (rand() - 0.5) * 2;
    P.y[i] = r.y;
    P.vx[i] = P.vy[i] = 0;
  }
}

function enterStage(i, s, L, focus) {
  P.stage[i] = s;
  P.u[i] = 0;
  // an open stage pulls about half the stream through its panel
  P.orbit[i] = s === focus && s > 0 && s < 7 && L.content[s] && rand() < 0.55 ? 1 : 0;
}

function openPacket(L) {
  let pk = packets.find((p) => p.state === "filling");
  if (!pk) {
    pk = { id: nextPacket++, kind: "batch", state: "filling", stage: 2, u: 0.35, members: 0, cols: 8, cap: PACKET_SIZE, squeeze: 1, born: 0, orbit: 0 };
    packets.push(pk);
  }
  return pk;
}

/** a particle takes the next free slot of a packet: slots fill row by row, like bytes in a buffer */
function join(i, pk) {
  P.mode[i] = PACKET;
  P.pk[i] = pk.id;
  P.ox[i] = pk.members++;
}

/** where slot k of a packet sits relative to its centre (cells) */
function slotOffset(pk, k) {
  const kk = Math.floor(k / pk.squeeze);
  const cols = pk.cols, rows = Math.ceil(pk.cap / pk.squeeze / cols);
  return [(kk % cols) * 0.5 - cols * 0.25 + 0.25, Math.floor(kk / cols) * 0.25 - rows * 0.125 + 0.125];
}

export function stepStream(L, t, dt, input, focus, st) {
  const want = clamp(Math.round((L.cols * L.rows) / 4), 600, 3000);
  const wantDust = clamp(Math.round((L.cols * L.rows) / 8), 300, 1500);
  if (!D || D.n !== wantDust) {
    D = { n: wantDust, x: new Float32Array(wantDust), y: new Float32Array(wantDust), vx: new Float32Array(wantDust), vy: new Float32Array(wantDust), a: new Float32Array(wantDust) };
    for (let i = 0; i < D.n; i++) {
      D.x[i] = L.x0 + rand() * (L.x1 - L.x0);
      D.y[i] = L.rects[0].y + rand() * (L.rows - L.rects[0].y);
      D.a[i] = rand();
    }
  }
  if (!P || P.n !== want) {
    alloc(want);
    // start spread over the whole route so the page never opens on an empty pipeline
    for (let i = 0; i < P.n; i++) {
      respawn(i, L, {}, t);
      const s = Math.floor(rand() * 2);
      P.stage[i] = s;
      P.u[i] = rand();
      const [x, y] = along(pathOf(L, s, 0), P.u[i]);
      P.x[i] = x;
      P.y[i] = y;
    }
  }
  pathCache.clear();
  const NS = L.rects.length;

  /* packets: fill in the batch stage, ride down as one clump, squeezed by gzip */
  for (const pk of packets) {
    if (pk.state === "filling") {
      pk.born += dt;
      if (pk.members >= PACKET_SIZE || (pk.born > 2.2 && pk.members > 8)) pk.state = "moving";
      continue;
    }
    if (pk.state !== "moving") continue;
    const plen = pathOf(L, pk.stage, pk.orbit).len;
    // a detour through an open panel takes about as long as any other stage
    let v = Math.max(pk.kind === "cargo" ? 11 : 15, plen / 4.5);
    if (pk.stage === 4) v *= 2.4;
    if (pk.stage === 4 && st.net.offline && pk.u > 0.4) v = 0; // the wire is down: hold
    pk.u += (v * dt) / plen;
    if (pk.stage === 3 && pk.u > 0.45) pk.squeeze = 2; // gzip: two dots to a slot, half the brick
    if (pk.u >= 1) {
      pk.u -= 1;
      pk.stage++;
      pk.orbit = pk.kind === "batch" && pk.stage === focus && L.content[pk.stage] ? 1 : 0;
      if (pk.stage === 3) st.gzip = 1;
    }
    // ingest unpacks a batch into three lanes; the player unpacks a file block into dots
    if ((pk.kind === "batch" && pk.stage >= 5) || (pk.kind === "cargo" && pk.stage >= 7)) pk.state = "done";
  }

  // the player lifts whole file blocks off the shelf, oldest first (faster when the shelf is full)
  pullT -= dt;
  if (pullT <= 0 && storedQ.length >= Math.min(BLOCK, 40)) {
    pullT = storedQ.length > BLOCK * 5 ? 0.35 : 1.3;
    const pk = { id: nextPacket++, kind: "cargo", state: "moving", stage: 6, u: 0.82, members: 0, cols: 24, cap: BLOCK, squeeze: 1, born: 0, orbit: 0 };
    packets.push(pk);
    for (const i of storedQ.splice(0, BLOCK)) join(i, pk);
  }
  storedPos.length = 0;
  storedQ.forEach((i, q) => (storedPos[i] = q));
  // the shelf: below the open storage panel, or along its one line when folded
  const sr = L.rects[6], sc = L.content[6];
  let shelfY = sr.y + 1, shelfRows = Math.max(1, sr.h - 2);
  if (sc) {
    const below = sr.y + sr.h - 2 - (sc.y + sc.h + 1);
    if (below >= 2) (shelfY = sc.y + sc.h + 1), (shelfRows = below);
    else (shelfY = sr.y + 1), (shelfRows = Math.max(1, sc.y - sr.y - 2));
  }
  const blockRows = clamp(shelfRows * 4, 4, 8), blockCols = BLOCK / blockRows, blockW = blockCols / 2 + 2;
  // folded, the shelf starts after the stage's one-line description
  const shelfX = sc ? L.bus + 3 : L.shelfX ?? L.bus + 3;
  const perBand = Math.max(1, Math.floor((L.x1 - shelfX - 3) / blockW));

  const inside = input && input.inside;
  const mx = input?.x, my = input?.y;
  const R = 10;
  for (let i = 0; i < P.n; i++) {
    let tx, ty, k = 38, c = 8.5;
    const mode = P.mode[i];
    if (mode === EMERGE) {
      // from the click towards the bus, along the row it started on
      P.timer[i] += dt;
      const f = clamp(P.timer[i] / 0.9);
      const e = f * f * (3 - 2 * f);
      tx = P.ox[i] + (L.bus - P.ox[i]) * e;
      ty = P.oy[i];
      if (f >= 1) {
        P.mode[i] = FLOW;
        const r0 = L.rects[0];
        P.u[i] = clamp((P.oy[i] - r0.y) / Math.max(1, (L.rects[1]?.y ?? r0.y + r0.h) - r0.y));
      }
    } else if (mode === FLOW) {
      const s = P.stage[i];
      const path = pathOf(L, s, P.orbit[i]);
      let v = P.orbit[i] ? Math.max(P.speed[i], (path.len / 4.5) * (P.speed[i] / 13)) : P.speed[i];
      if (s === 4) v *= 2.2;
      P.u[i] += (v * dt) / path.len;
      if (P.u[i] >= 1) {
        if (s + 1 >= NS) {
          respawn(i, L, st, t);
          continue;
        }
        enterStage(i, s + 1, L, focus);
        if (s + 1 === 2 && L.lanes) {
          // the batch stage is open: each message flies to its lane's bar first
          const ln = L.lanes, lane = rand() < 0.12 && P.kind[i] === 1 ? 1 : LANE_OF[P.kind[i]];
          P.mode[i] = SORT;
          P.ox[i] = ln.x + rand() * ln.w * ln.fill[lane];
          // the free row under the bar: bar cells are text, and dots pass behind text
          P.oy[i] = ln.ys[lane] + 1.1 + rand() * 0.75;
          P.timer[i] = 0.5 + rand() * 0.5;
          continue;
        }
        if (s + 1 === 2) {
          // batching: the next free slot of the open brick
          join(i, openPacket(L));
          continue;
        }
        if (s + 1 === 6) {
          P.mode[i] = STORED;
          storedQ.push(i);
          continue;
        }
        if (s + 1 === 7 && L.content[7] && st.replaySpans?.length) {
          // the player is open: settle into the replayed page for a moment
          const sp = st.replaySpans[(rand() * st.replaySpans.length) | 0];
          P.mode[i] = REBUILD;
          P.ox[i] = sp[0] + rand() * (sp[1] - sp[0]);
          P.oy[i] = sp[2] + rand() * 0.9;
          P.timer[i] = 1.2 + rand() * 1.6;
          continue;
        }
      }
      const [px, py, dx, dy] = along(pathOf(L, P.stage[i], P.orbit[i]), P.u[i]);
      // a ribbon: each particle keeps its own side of the line
      const w = P.orbit[i] ? 2 : s === 0 ? 2.4 : s === 5 ? 3.2 : 1.9;
      tx = px - dy * P.lane[i] * w;
      ty = py + dx * P.lane[i] * w * L.ax;
    } else if (mode === PACKET) {
      const pk = packets.find((p) => p.id === P.pk[i]);
      if (pk && pk.state === "done" && pk.kind === "cargo") {
        // the player unpacks a file block: its dots burst out and settle into the replayed page
        if (L.content[7] && st.replaySpans?.length) {
          const sp = st.replaySpans[(rand() * st.replaySpans.length) | 0];
          P.mode[i] = REBUILD;
          P.ox[i] = sp[0] + rand() * (sp[1] - sp[0]);
          P.oy[i] = sp[2] + rand() * 0.9;
          P.timer[i] = 1.4 + rand() * 1.8;
        } else {
          P.mode[i] = FLOW;
          P.stage[i] = 7;
          P.u[i] = 0.05;
          P.lane[i] = rand() * 2 - 1;
        }
        P.vx[i] += (rand() - 0.5) * 30;
        P.vy[i] += (rand() - 0.5) * 18;
        tx = P.x[i];
        ty = P.y[i];
      } else if (!pk || pk.state === "done") {
        // ingest unpacks a batch: three lanes, then on to storage
        P.mode[i] = FLOW;
        P.stage[i] = 5;
        P.u[i] = 0.3;
        P.lane[i] = (Math.floor(rand() * 3) - 1) * 0.9 + (rand() - 0.5) * 0.3;
        tx = P.x[i];
        ty = P.y[i];
      } else {
        const [px, py] = along(pathOf(L, pk.stage, pk.orbit), pk.u);
        const [ox, oy] = slotOffset(pk, P.ox[i]);
        tx = px + ox;
        ty = py + oy;
        k = 90;
        c = 14;
      }
    } else if (mode === SORT) {
      tx = P.ox[i];
      ty = P.oy[i];
      k = 48;
      P.timer[i] -= dt;
      if (P.timer[i] <= 0) {
        // sorted: into the open brick with everyone else
        join(i, openPacket(L));
      }
    } else if (mode === STORED) {
      // shelved in storage: packed into big file blocks, oldest on the left
      const q = storedPos[i] ?? 0;
      const b = Math.floor(q / BLOCK), kq = q % BLOCK;
      const band = Math.floor(b / perBand) % Math.max(1, Math.floor(shelfRows / (blockRows / 4 + 0.5)));
      tx = shelfX + (b % perBand) * blockW + (kq % blockCols) * 0.5 + 0.25;
      ty = shelfY + band * (blockRows / 4 + 0.5) + Math.floor(kq / blockCols) * 0.25 + 0.125;
      k = 45;
      c = 11;
    } else {
      // REBUILD: part of the replayed page, then back to the start
      tx = P.ox[i];
      ty = P.oy[i];
      P.timer[i] -= dt;
      if (P.timer[i] <= 0) {
        respawn(i, L, st, t);
        continue;
      }
      k = 60;
    }
    // spring towards the target, damping, a little turbulence, and the cursor pushing through
    let ax_ = k * (tx - P.x[i]) - c * P.vx[i];
    let ay_ = k * (ty - P.y[i]) - c * P.vy[i];
    if (mode !== PACKET && mode !== STORED) {
      const nz = noise2(P.x[i] * 0.09 + t * 0.21, P.y[i] * 0.15 - t * 0.17);
      ax_ += Math.cos(nz * 6.283) * 7;
      ay_ += Math.sin(nz * 6.283) * 4;
    }
    if (inside) {
      const dx = P.x[i] - mx, dy = (P.y[i] - my) / L.ax;
      const d = Math.hypot(dx, dy);
      if (d < R && d > 0.01) {
        const f = (1 - d / R) ** 2 * 1400;
        ax_ += (dx / d) * f;
        ay_ += ((dy / d) * f) * L.ax;
      }
    }
    P.vx[i] += ax_ * dt;
    P.vy[i] += ay_ * dt;
    P.x[i] += P.vx[i] * dt;
    P.y[i] += P.vy[i] * dt;
  }
  packets = packets.filter((p) => p.state !== "done");

  const top = L.rects[0].y, bot = L.rects.at(-1).y + L.rects.at(-1).h;
  for (let i = 0; i < D.n; i++) {
    const n1 = noise2(D.x[i] * 0.035 + t * 0.05, D.y[i] * 0.06 + D.a[i] * 3);
    const ang = n1 * 6.283;
    // drift downstream like the data, curling through the field
    let fx = Math.cos(ang) * 3.2 - D.vx[i] * 1.6;
    let fy = Math.sin(ang) * 1.6 + 0.7 - D.vy[i] * 1.6;
    if (inside) {
      const dx = D.x[i] - mx, dy = (D.y[i] - my) / L.ax;
      const d = Math.hypot(dx, dy);
      if (d < R * 1.4 && d > 0.01) {
        const f = (1 - d / (R * 1.4)) ** 2 * 260;
        fx += (dx / d) * f;
        fy += (dy / d) * f * L.ax;
      }
    }
    D.vx[i] += fx * dt;
    D.vy[i] += fy * dt;
    D.x[i] += D.vx[i] * dt;
    D.y[i] += D.vy[i] * dt;
    if (D.y[i] > bot) D.y[i] = top + rand() * 2;
    if (D.y[i] < top) D.y[i] = bot - 1;
    if (D.x[i] < L.x0 + 1) D.x[i] = L.x1 - 2;
    if (D.x[i] > L.x1 - 1) D.x[i] = L.x0 + 2;
  }
}

/** rasterise: up to eight particles share a cell as sub-cell dots; the commonest kind colours it */
let bits = null, count = null, votes = null;
export function drawStream(f) {
  if (!P) return;
  const n = f.cols * f.rows;
  if (!bits || bits.length !== n) {
    bits = new Uint8Array(n);
    count = new Uint8Array(n);
    votes = new Uint8Array(n * KINDS.length);
  } else {
    bits.fill(0);
    count.fill(0);
    votes.fill(0);
  }
  const { cols, rows } = f;
  // dust first: it only sets dots, the stream's kinds decide the colour wherever they pass
  if (D) for (let i = 0; i < D.n; i++) {
    const x = D.x[i], y = D.y[i];
    if (x < 0 || y < 0) continue;
    const cx = x | 0, cy = y | 0;
    if (cx >= cols || cy >= rows) continue;
    const o = cy * cols + cx;
    if (f.v[o] > 0.12) continue;
    bits[o] |= 1 << (((Math.min(3, ((y - cy) * 4) | 0)) << 1) | (x - cx >= 0.5 ? 1 : 0));
    // a short trail, so the field reads as motion rather than stars
    const x2 = x - D.vx[i] * 0.09, y2 = y - D.vy[i] * 0.09;
    const c2 = x2 | 0, r2 = y2 | 0;
    if (x2 < 0 || y2 < 0 || c2 >= cols || r2 >= rows) continue;
    const o2 = r2 * cols + c2;
    if (f.v[o2] <= 0.12) bits[o2] |= 1 << (((Math.min(3, ((y2 - r2) * 4) | 0)) << 1) | (x2 - c2 >= 0.5 ? 1 : 0));
  }
  for (let i = 0; i < P.n; i++) {
    const x = P.x[i], y = P.y[i];
    if (x < 0 || y < 0) continue;
    const cx = x | 0, cy = y | 0;
    if (cx >= cols || cy >= rows) continue;
    const o = cy * cols + cx;
    // text and frames win: the stream passes behind them
    if (f.v[o] > 0.26 && f.g[o] >= 0 && f.g[o] < 1 << 14) continue;
    const b = ((Math.min(3, ((y - cy) * 4) | 0)) << 1) | (x - cx >= 0.5 ? 1 : 0);
    bits[o] |= 1 << b;
    if (count[o] < 255) count[o]++;
    const vi = o * KINDS.length + P.kind[i];
    if (votes[vi] < 255) votes[vi]++;
  }
  for (let o = 0; o < n; o++) {
    if (!bits[o]) continue;
    if (!count[o]) {
      // dust alone: dim and cold
      f.set(o % cols, (o / cols) | 0, 0.2, HUE.fg, dotGlyph(bits[o]));
      continue;
    }
    let best = 0, bv = -1;
    for (let k = 0; k < KINDS.length; k++) {
      const v = votes[o * KINDS.length + k];
      if (v > bv) (bv = v), (best = k);
    }
    f.set(o % cols, (o / cols) | 0, Math.min(1, 0.42 + count[o] * 0.09), KINDS[best][0], dotGlyph(bits[o]));
  }
}
