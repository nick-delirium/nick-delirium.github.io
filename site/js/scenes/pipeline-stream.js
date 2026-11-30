// The tracker pipeline's data as a stream of dots: every particle is one sub-cell dot, coloured by
// the kind of message it carries, and the open stage's graphics are made of these dots rather than
// drawn beside them. Dots leave the live page from whatever produced them (the cursor, a new row,
// the email field), land on the log line they become, fill the batch lanes until a striped brick
// flushes out, get gzipped and queued for sending in the worker, cross the wire (or pile up while
// offline), unpack into the ingest lanes, fill the session files in storage, which pack into big
// blocks on the shelf, and finally ride to the player as a block that bursts back into dots and
// types the replayed page back in. Folded stages just pass the stream (and its bricks) down the
// bus. All of it under spring physics, pushed aside by the cursor.
//
// It is one session, and it keeps pace with the reader: `L.gate` is the first stage the data may
// not enter yet. Data piles up at that door and is let through when the reader opens the stage.
// The page never stops producing, so the open stage keeps working: once the queue at the door is
// full, whatever else reaches it merges in and goes. Before the first stage (`L.ghost`) the whole
// loop runs dimmed, as a preview; from the player on it runs for real. What
// waited at a door is let through with the timing it arrived with (a replay of its arrival), once
// the stage has opened, so a stage that is read late still plays out in full.
import { clamp, noise2, hash1, dotGlyph } from "../engine/util.js";

// kinds: [hue, weight, message types]; hues index the theme hues, then the scene's extraHues (5, 6)
export const KINDS = [
  [1, 0.3, ["MouseMove", "MouseClick"]], // mouse · main
  [2, 0.28, ["SetNodeAttribute", "CreateElementNode", "RemoveNode"]], // DOM · alt
  [5, 0.14, ["SetViewportScroll"]], // scroll · violet
  [3, 0.08, ["SetInputValue"]], // input · hot (masked)
  [6, 0.11, ["NetworkRequest"]], // network · green
  [4, 0.09, ["ConsoleLog"]], // console · white
];
export const EXTRA_HUES = ["#b18cff", "#5ef2a0"];
const CDF = KINDS.reduce((a, k) => (a.push((a.at(-1) || 0) + k[1]), a), []);
const pickKind = (r) => CDF.findIndex((c) => r * CDF.at(-1) <= c);
// batch lanes: player, assets, devtools, analytics. Session files: dom, devtools, assets.
const laneOf = (kind, r) => (kind === 1 && r < 0.15 ? 1 : kind === 4 || kind === 5 ? 2 : kind === 2 ? 3 : 0);
const fileOf = (kind, r) => (kind === 1 && r < 0.15 ? 2 : kind === 4 || kind === 5 ? 1 : 0);

const FLOW = 0, EMERGE = 1, PACKET = 2, STORED = 3, REBUILD = 4, SLOT = 5, DWELL = 6, LANE = 7, HIDDEN = 8, WAIT = 9;
const BRICK = 96; // a brick packed on the bus when the batch stage is folded: 12 dots × 8
const BLOCK = 256; // a stored file block

let P = null;
let packets = [], nextId = 1, seq = 41;
let storedQ = [], workerQ = [], wireQ = [];
const storedPos = [];
let pullT = 0, sendT = 0, lastLog = 0, emitAcc = 0, prevGate = 0, shelfCap = Infinity;
let waitQ = []; // dots queued at the door of the next, unopened stage
let rel = null; // the door that just opened: { t0, a0, k }, its queue leaves at t0 + (arrival - a0) * k
const REPLAY_MAX = 10; // s: however long the queue took to build, it plays back within this
const lanes = { n: [0, 0, 0, 0], members: [] }; // dots sitting in the batch lane bars
const files = { n: [0, 0, 0], members: [] }; // dots sitting in the session file bars
let seed = 7;
const rand = () => hash1(seed++);

function alloc(n) {
  const f = () => new Float32Array(n);
  P = { n, x: f(), y: f(), vx: f(), vy: f(), u: f(), lane: f(), speed: f(), ox: f(), oy: f(), timer: f(),
    mode: new Uint8Array(n), kind: new Uint8Array(n), stage: new Int8Array(n), pk: new Int32Array(n), slot: new Int32Array(n),
    wt: new Float64Array(n) }; // wt: when it reached the door it waits at
  P.mode.fill(HIDDEN); // nothing exists until the session starts
  packets = [];
  storedQ = [];
  workerQ = [];
  wireQ = [];
  waitQ = [];
  lanes.n.fill(0);
  lanes.members = [];
  files.n.fill(0);
  files.members = [];
}

/* ── the bus: each stage owns the stretch from its top to the next stage's top ── */

function busPoint(L, s, u) {
  const r = L.rects[s];
  const yEnd = s < L.rects.length - 1 ? L.rects[s + 1].y : r.y + r.h - 1;
  return [L.bus, r.y + (yEnd - r.y) * clamp(u)];
}
const busLen = (L, s) => {
  const r = L.rects[s];
  return Math.max(1, (s < L.rects.length - 1 ? L.rects[s + 1].y : r.y + r.h - 1) - r.y);
};

/* ── packets: bricks and file blocks, made of their members' dots ── */

function newPacket(kind, cols, extra) {
  const pk = { id: nextId++, kind, members: 0, cols, cap: kind === "cargo" ? BLOCK : BRICK, squeeze: 1, state: "moving", stage: 2, u: 0, at: null, leg: null, timer: 0, born: 0, n: seq++, ...extra };
  packets.push(pk);
  return pk;
}
function join(i, pk) {
  P.mode[i] = PACKET;
  P.pk[i] = pk.id;
  P.slot[i] = pk.members++;
}
function slotOffset(pk, k) {
  const kk = Math.floor(k / pk.squeeze);
  const rows = Math.ceil(pk.cap / pk.squeeze / pk.cols);
  return [(kk % pk.cols) * 0.5 - pk.cols * 0.25 + 0.25, Math.floor(kk / pk.cols) * 0.25 - rows * 0.125 + 0.125];
}
function center(pk, L) {
  return pk.at || busPoint(L, pk.stage, pk.u);
}
/** glide a packet from where it is to (x, y), then run `then` */
function legTo(pk, L, x, y, dur, then) {
  const [x0, y0] = center(pk, L);
  pk.leg = { x0, y0, x1: x, y1: y, t: 0, dur, then };
  pk.state = "leg";
}
function backToBus(pk, L, s) {
  const r = L.rects[s];
  legTo(pk, L, L.bus, r.y + r.h - 1, 0.55, () => {
    pk.at = null;
    pk.state = "moving";
    pk.stage = s;
    pk.u = 0.97;
  });
}

/** a packet arrives at stage s on the bus */
function packetEnters(pk, s, L, st) {
  const g = L.geo[s];
  if (pk.kind === "cargo") {
    if (s >= 7) pk.state = "done";
    return;
  }
  if (s === 3) {
    st.gzip = 1;
    if (g) {
      // the worker: gzip it where everyone can see, then queue it for sending
      legTo(pk, L, g.x + 6, g.gzipY + 0.5, 0.5, () => {
        pk.state = "gzip";
        pk.timer = 0.9;
      });
    }
  } else if (s === 4 && g) {
    legTo(pk, L, g.x0 + 3, g.y + 0.5, 0.45, () => {
      pk.state = "wire";
      pk.at = [g.x0 + 3, g.y + 0.5];
      wireQ.push(pk);
    });
  } else if (s === 5) {
    // ingest unpacks: into the three Go lanes when open, straight down the bus otherwise
    if (g) legTo(pk, L, g.x0 + 2, g.ys[1] ?? g.ys[0], 0.45, () => ((pk.state = "done"), (pk.unpack = "lanes")));
    else (pk.state = "done"), (pk.unpack = "bus");
  }
}

/* ── particles ── */

function respawn(i, L, st) {
  const kind = pickKind(rand());
  P.kind[i] = kind;
  P.stage[i] = 0;
  P.pk[i] = 0;
  P.speed[i] = 10 + rand() * 9;
  P.lane[i] = rand() * 2 - 1;
  P.vx[i] = P.vy[i] = 0;
  const src = st.pageSrc;
  if (L.geo[0] && src) {
    // the live page is open: each message leaves from whatever produced it
    let x, y;
    if (kind === 0) (x = src.cursor[0] + (rand() - 0.5) * 2), (y = src.cursor[1] + (rand() - 0.5));
    else if (kind === 1) (x = src.fresh[0] + rand() * (src.fresh[1] - src.fresh[0])), (y = src.fresh[2] + 0.5);
    else if (kind === 2) (x = src.edge), (y = src.top + rand() * (src.bottom - src.top));
    else if (kind === 3) (x = src.email[0] + rand() * (src.email[1] - src.email[0])), (y = src.email[2] + 0.5);
    else if (kind === 4) (x = src.button[0] + rand() * (src.button[1] - src.button[0])), (y = src.button[2] + 0.5);
    else (x = src.title[0] + rand() * (src.title[1] - src.title[0])), (y = src.title[2] + 0.5);
    P.x[i] = P.ox[i] = x;
    P.y[i] = P.oy[i] = y;
    P.mode[i] = EMERGE;
    P.timer[i] = 0;
  } else {
    P.mode[i] = FLOW;
    P.u[i] = rand() * 0.15;
    [P.x[i], P.y[i]] = busPoint(L, 0, P.u[i]);
  }
}

/** a particle on the bus crosses into stage s */
function enters(i, s, L, st, t) {
  P.stage[i] = s;
  P.u[i] = 0;
  const g = L.geo[s], kind = P.kind[i];
  if (s === 1 && t - lastLog > 0.09) {
    // a few of them become log lines (a full log would scroll too fast to read)
    lastLog = t;
    st.log(kind, t);
    if (g) {
      P.mode[i] = DWELL;
      P.ox[i] = g.x - 10 + rand() * 3;
      P.oy[i] = g.newest + 0.3 + rand() * 0.4;
      P.timer[i] = 0.45;
    }
  } else if (s === 2) {
    if (g) {
      // the batch lanes: each message fills its lane's bar, 2 × 2 dots to a cell
      const lane = Math.min(g.ys.length - 1, laneOf(kind, rand()));
      const k = lanes.n[lane]++;
      P.mode[i] = SLOT;
      P.slot[i] = lane;
      P.ox[i] = g.x + Math.min(g.w - 1, Math.floor(k / 4)) + 0.25 + (k & 1) * 0.5;
      P.oy[i] = g.ys[lane] + 0.375 + ((k >> 1) & 1) * 0.25;
      lanes.members.push(i);
      if (lane === 0 && lanes.n[0] >= g.w * 4) flushLanes(L, st);
    } else {
      // folded: a brick fills on the bus
      let pk = packets.find((p) => p.state === "filling");
      if (!pk) pk = newPacket("batch", 12, { state: "filling", stage: 2, u: 0.35 });
      join(i, pk);
    }
  } else if (s === 6) {
    if (g) {
      // the session files fill, then pack into a block on the shelf
      const file = Math.min(g.ys.length - 1, fileOf(kind, rand()));
      const k = files.n[file]++;
      P.mode[i] = SLOT;
      P.slot[i] = 10 + file;
      P.ox[i] = g.x + Math.min(g.w - 1, Math.floor(k / 4)) + 0.25 + (k & 1) * 0.5;
      P.oy[i] = g.ys[file] + 0.375 + ((k >> 1) & 1) * 0.25;
      files.members.push(i);
      if (files.members.length >= BLOCK || files.n[file] >= g.w * 4) flushFiles();
    } else shelve(i);
  }
}

function shelve(i) {
  // a full shelf (while the player is still closed) takes no more
  if (storedQ.length >= shelfCap) return void (P.mode[i] = HIDDEN);
  P.mode[i] = STORED;
  storedQ.push(i);
}

/** the player lane is full: every lane's dots pack into one striped brick and leave */
function flushLanes(L, st) {
  const ms = lanes.members.sort((a, b) => P.slot[a] - P.slot[b]);
  if (!ms.length) return;
  const g = L.geo[2];
  const pk = newPacket("batch", 12, { cap: ms.length, state: "leg", stage: 2 });
  for (const i of ms) join(i, pk);
  if (g) pk.at = [g.x + g.w / 2, g.ys[0] + 2];
  backToBus(pk, L, 2);
  lanes.members = [];
  lanes.n.fill(0);
  st.flash = 1;
}
function flushFiles() {
  const ms = files.members.sort((a, b) => P.slot[a] - P.slot[b]);
  for (const i of ms) shelve(i);
  files.members = [];
  files.n.fill(0);
}

export function stepStream(L, t, dt, input, focus, st) {
  const want = clamp(Math.round((L.cols * L.rows) / 5.5), 500, 2200);
  if (!P || P.n !== want) alloc(want);
  const NS = L.rects.length;
  const gate = L.gate;
  const loop = gate >= NS;

  /* the gate: data never runs ahead of the reader */
  if (gate < prevGate) prune(gate, L);
  if (gate > prevGate) rel = releaseClock(gate, t);
  prevGate = gate;
  // the door opened: once the stage has opened, what waited there comes in as it once arrived
  const ready = focus < 0 || focus >= NS || L.rects[focus].open > 0.85;
  if (rel && !ready) rel.t0 = t;
  const due = (wt) => ready && (!rel || rel.t0 + (wt - rel.a0) * rel.k <= t);
  for (let k = 0; k < 12 && waitQ.length; k++) {
    const i = waitQ[0];
    if (P.stage[i] >= gate || !due(P.wt[i])) break;
    waitQ.shift();
    P.mode[i] = FLOW;
    enters(i, P.stage[i], L, st, t);
  }
  // the page keeps producing; the queue at the door holds what fits (and leaves room for the stream)
  const door = doorGeometry(L, gate);
  const doorCap = Math.min(door.cap, Math.floor(P.n * 0.45));
  let atDoor = 0;
  for (const i of waitQ) if (P.stage[i] === gate) atDoor++;
  const brickCap = Math.max(2, Math.floor((L.x1 - door.x - 4 - Math.ceil(atDoor / 8) * 0.5) / 7.5));
  if (gate >= 1) {
    emitAcc += dt * (L.ghost ? 120 : 260);
    for (let i = 0; i < P.n && emitAcc >= 1; i++) {
      if (P.mode[i] !== HIDDEN) continue;
      respawn(i, L, st);
      emitAcc--;
    }
    emitAcc = Math.min(emitAcc, 4);
  }
  // stages that just closed hand their dots back to the bus
  if (!L.geo[2] && lanes.members.length) flushLanes(L, st);
  if (!L.geo[6] && files.members.length) flushFiles();

  /* packets */
  sendT -= dt;
  for (const pk of packets) {
    pk.born += dt;
    if (pk.state === "filling") {
      if (pk.members >= pk.cap || (pk.born > 2.2 && pk.members > 8)) pk.state = "moving";
    } else if (pk.state === "leg") {
      const l = pk.leg;
      l.t += dt;
      const f = clamp(l.t / l.dur), e = f * f * (3 - 2 * f);
      pk.at = [l.x0 + (l.x1 - l.x0) * e, l.y0 + (l.y1 - l.y0) * e];
      if (f >= 1) {
        pk.leg = null;
        l.then();
      }
    } else if (pk.state === "gzip") {
      pk.timer -= dt;
      if (pk.timer < 0.45) pk.squeeze = 2; // two dots to a slot: half the brick
      if (pk.timer <= 0 || !L.geo[3]) {
        pk.state = "queue";
        workerQ.push(pk);
      }
    } else if (pk.state === "moving") {
      if (pk.waiting) {
        if (pk.stage + 1 >= gate || !due(pk.wt)) continue;
        pk.waiting = false;
        pk.at = null;
      }
      let v = Math.max(13, busLen(L, pk.stage) / 4);
      if (pk.stage === 4) v *= 2.2;
      if (pk.stage === 4 && st.net.offline && pk.u > 0.4) v = 0; // folded wire, offline: hold
      if (pk.stage === 3 && pk.u > 0.45) pk.squeeze = 2;
      pk.u += (v * dt) / busLen(L, pk.stage);
      if (pk.u >= 1 && pk.stage + 1 >= gate && pk.stage + 1 < NS) {
        // a full row of bricks at the door: this one merges in and goes
        if (packets.filter((p) => p.waiting && p.stage === pk.stage).length >= brickCap) {
          pk.state = "gone";
          continue;
        }
        pk.u = 1;
        pk.waiting = true;
        pk.wt = t;
      } else if (pk.u >= 1) {
        pk.u -= 1;
        pk.stage++;
        if (pk.stage >= NS) pk.state = "done";
        else packetEnters(pk, pk.stage, L, st);
      }
    }
  }
  // everything waits at its own door (a door that just opened keeps its queue until it has left):
  // dots packed against it, bricks lined up after them, closing up if the row gets too long
  const waitPos = [], doors = [], dotsAt = [];
  for (const i of waitQ) {
    const s = P.stage[i];
    dotsAt[s] = (dotsAt[s] ?? 0) + 1;
    waitPos[i] = dotsAt[s] - 1;
    doors[s] ??= doorGeometry(L, s);
  }
  for (let s = 1; s < NS; s++) {
    const waiting = packets.filter((pk) => pk.waiting && pk.stage + 1 === s);
    if (!waiting.length) continue;
    const d = (doors[s] ??= doorGeometry(L, s));
    let wx = d.x + Math.ceil((dotsAt[s] ?? 0) / 8) * 0.5 + 2;
    // (the last brick keeps its full width: only the steps between them shrink)
    const last = waiting.at(-1).cols * 0.5;
    const need = waiting.reduce((sum, pk) => sum + pk.cols * 0.5 + 1.5, 0) - last - 1.5;
    const squeeze = Math.min(1, Math.max(0.15, (L.x1 - 2 - wx - last) / Math.max(1, need)));
    for (const pk of waiting) {
      const w = pk.cols * 0.5;
      pk.at = [wx + w / 2, d.y + 1];
      wx += (w + 1.5) * squeeze;
    }
  }
  // the worker sends in order: the front of the queue leaves, the rest move up
  const wg = L.geo[3];
  workerQ = workerQ.filter((pk) => pk.state === "queue");
  workerQ.forEach((pk, q) => {
    if (wg) pk.at = [wg.x + 4 + Math.min(q * 9, wg.w - 6), wg.queueY + 0.5];
    else (pk.at = null), (pk.state = "moving"), (pk.stage = 3), (pk.u = 0.6);
  });
  st.queued = workerQ.filter((pk) => pk.state === "queue").map((pk) => [pk.at?.[0] ?? 0, pk.n]);
  if (workerQ.length && sendT <= 0) {
    sendT = Math.max(0.12, 0.7 / workerQ.length);
    backToBus(workerQ.shift(), L, 3);
  }
  // the wire: bricks cross it in order, or wait at the browser end while it's down
  const ng = L.geo[4];
  wireQ = wireQ.filter((pk) => pk.state === "wire");
  wireQ.forEach((pk, q) => {
    if (!ng) return void ((pk.at = null), (pk.state = "moving"), (pk.stage = 4), (pk.u = 0.6));
    const gap = Math.min(7, (ng.x1 - ng.x0 - 10) / Math.max(1, wireQ.length));
    if (st.net.offline) pk.at = [ng.x0 + 4 + q * gap, ng.y + 0.5];
    else {
      const x = Math.min(ng.x1 - 4, pk.at[0] + 30 * dt);
      const ahead = q > 0 && wireQ[q - 1].at ? wireQ[q - 1].at[0] - gap : Infinity; // no overtaking
      pk.at = [Math.min(x, ahead), ng.y + 0.5];
      if (pk.at[0] >= ng.x1 - 4.5) backToBus(pk, L, 4);
    }
  });
  st.net.held = st.net.offline ? wireQ.length : 0;

  // the player lifts whole file blocks off the shelf, oldest first
  pullT -= dt;
  storedPos.length = 0;
  storedQ.forEach((i, q) => (storedPos[i] = q));
  const shelf = shelfGeometry(L);
  // (and never holds so much that the stream itself runs dry)
  shelfCap = gate > 7 ? Infinity : Math.min(shelf.perBand * shelf.bands, Math.max(1, Math.floor((P.n * 0.45) / BLOCK))) * BLOCK;
  if (gate > 7 && ready && pullT <= 0 && storedQ.length >= 40) {
    pullT = storedQ.length > BLOCK * 4 ? 0.35 : 1.25;
    const take = storedQ.splice(0, BLOCK);
    const pk = newPacket("cargo", 32, { state: "leg", stage: 6, at: [shelf.x + shelf.blockW / 2, shelf.y + 1] });
    for (const i of take) join(i, pk);
    backToBus(pk, L, 6);
    storedQ.forEach((i, q) => (storedPos[i] = q));
  }
  st.shelved = Math.ceil(storedQ.length / BLOCK);

  /* particles */
  const inside = input && input.inside;
  const mx = input?.x, my = input?.y;
  const R = 9;
  const pkById = new Map(packets.map((p) => [p.id, p]));
  const rp = st.replay;
  for (let i = 0; i < P.n; i++) {
    let tx, ty, k = 40, c = 9, calm = false;
    const mode = P.mode[i];
    if (mode === EMERGE) {
      // from its source along the row, out to the bus
      P.timer[i] += dt;
      const f = clamp(P.timer[i] / 0.8), e = f * f * (3 - 2 * f);
      tx = P.ox[i] + (L.bus - P.ox[i]) * e;
      ty = P.oy[i];
      if (f >= 1 || !L.geo[0]) {
        P.mode[i] = FLOW;
        P.u[i] = clamp((P.oy[i] - L.rects[0].y) / busLen(L, 0));
      }
    } else if (mode === FLOW) {
      const s = P.stage[i];
      const v = P.speed[i] * (s === 4 ? 2.2 : 1);
      P.u[i] += (v * dt) / busLen(L, s);
      if (P.u[i] >= 1) {
        if (s + 1 >= NS) {
          respawn(i, L, st);
          continue;
        }
        if (s + 1 >= gate) {
          // the next stage isn't open yet: queue at its door, or merge into a full queue and go
          if (atDoor >= doorCap) {
            P.mode[i] = HIDDEN;
            continue;
          }
          atDoor++;
          P.mode[i] = WAIT;
          P.stage[i] = s + 1;
          P.wt[i] = t;
          waitQ.push(i);
          continue;
        }
        enters(i, s + 1, L, st, t);
        if (P.mode[i] !== FLOW) continue;
      }
      const [px, py] = busPoint(L, P.stage[i], P.u[i]);
      // a ribbon down the bus, each particle on its own side; ingest's three lanes spread wider
      tx = px + P.lane[i] * (P.stage[i] === 5 ? 2.6 : 1.8);
      ty = py;
    } else if (mode === HIDDEN) {
      continue;
    } else if (mode === WAIT) {
      // packed against the door, eight dots deep, growing to the right
      const q = waitPos[i] ?? 0, d = doors[P.stage[i]] ?? door;
      tx = d.x + Math.floor(q / 8) * 0.5 + 0.25;
      ty = d.y + (q % 8) * 0.25 + 0.125;
      k = 55;
      c = 12;
      calm = true;
    } else if (mode === DWELL) {
      tx = P.ox[i];
      ty = P.oy[i];
      P.timer[i] -= dt;
      if (P.timer[i] <= 0) (P.mode[i] = FLOW), (P.u[i] = 0.5);
      k = 70;
    } else if (mode === SLOT) {
      tx = P.ox[i];
      ty = P.oy[i];
      k = 70;
      c = 13;
      calm = true;
    } else if (mode === PACKET) {
      const pk = pkById.get(P.pk[i]) ?? packets.find((p) => p.id === P.pk[i]);
      if (pk?.state === "gone") {
        P.mode[i] = HIDDEN;
        continue;
      }
      if (!pk || pk.state === "done") {
        unpack(i, pk, L, st);
        continue;
      }
      const [cx, cy] = center(pk, L);
      const [ox, oy] = slotOffset(pk, P.slot[i]);
      tx = cx + ox;
      ty = cy + oy;
      k = 95;
      c = 15;
      calm = true;
    } else if (mode === LANE) {
      // running along an ingest lane, then down to storage
      const g = L.geo[5];
      P.ox[i] += P.speed[i] * 1.4 * dt;
      if (!g || P.ox[i] >= g.x1) {
        P.mode[i] = FLOW;
        P.stage[i] = 5;
        P.u[i] = 0.9;
        continue;
      }
      tx = P.ox[i];
      ty = P.oy[i];
      k = 80;
      calm = true;
    } else if (mode === STORED) {
      // a big file block on the shelf, oldest on the left
      const q = storedPos[i] ?? 0;
      const b = Math.floor(q / BLOCK), kq = q % BLOCK;
      const col = b % shelf.perBand, band = Math.floor(b / shelf.perBand) % shelf.bands;
      tx = shelf.x + col * shelf.blockW + (kq % shelf.cols) * 0.5 + 0.25;
      ty = shelf.y + band * (shelf.rows / 4 + 0.5) + Math.floor(kq / shelf.cols) * 0.25 + 0.125;
      k = 45;
      c = 11;
      calm = true;
    } else {
      // REBUILD: flying to the next character of the replayed page
      if (!rp || !L.geo[7]) {
        respawn(i, L, st);
        continue;
      }
      tx = P.ox[i];
      ty = P.oy[i];
      k = 70;
      const row = P.slot[i];
      if (P.timer[i] > 0) {
        // landed: it is that character now; then back to the start
        P.timer[i] -= dt;
        if (P.timer[i] <= 0) respawn(i, L, st);
      } else if (Math.abs(P.x[i] - tx) < 0.7 && Math.abs(P.y[i] - ty) < 0.5) {
        rp.reveal[row] = Math.min(rp.rows[row][1], rp.reveal[row] + 1);
        rp.pending[row] = Math.max(0, rp.pending[row] - 1);
        P.timer[i] = 0.3;
      }
    }
    // spring towards the target, damping, a little turbulence, and the cursor pushing through
    let ax = k * (tx - P.x[i]) - c * P.vx[i];
    let ay = k * (ty - P.y[i]) - c * P.vy[i];
    if (!calm) {
      const nz = noise2(P.x[i] * 0.09 + t * 0.21, P.y[i] * 0.15 - t * 0.17);
      ax += Math.cos(nz * 6.283) * 6;
      ay += Math.sin(nz * 6.283) * 3;
    }
    if (inside) {
      const dx = P.x[i] - mx, dy = (P.y[i] - my) / L.ax;
      const d = Math.hypot(dx, dy);
      if (d < R && d > 0.01) {
        const f = (1 - d / R) ** 2 * 1400;
        ax += (dx / d) * f;
        ay += (dy / d) * f * L.ax;
      }
    }
    P.vx[i] += ax * dt;
    P.vy[i] += ay * dt;
    P.x[i] += P.vx[i] * dt;
    P.y[i] += P.vy[i] * dt;
  }
  packets = packets.filter((p) => p.state !== "done" && p.state !== "gone");
}

/** a packet came apart: where its dots go next depends on what kind of packet it was */
function unpack(i, pk, L, st) {
  const rp = st.replay;
  if (pk?.kind === "cargo" && rp && L.geo[7]) {
    // the player: each dot flies to the next missing character of the replayed page
    let row = rp.reveal.findIndex((n, r) => n + rp.pending[r] < rp.rows[r][1]);
    if (row < 0) row = (rand() * rp.rows.length) | 0;
    const ch = Math.min(rp.rows[row][1] - 1, rp.reveal[row] + rp.pending[row]);
    rp.pending[row]++;
    P.mode[i] = REBUILD;
    P.slot[i] = row;
    P.ox[i] = rp.rows[row][0] + ch + 0.25 + rand() * 0.5;
    P.oy[i] = rp.rows[row][2] + 0.4;
    P.timer[i] = 0;
    P.vx[i] += (rand() - 0.5) * 26;
    P.vy[i] += (rand() - 0.5) * 14;
  } else if (pk?.kind === "cargo") {
    P.mode[i] = FLOW;
    P.stage[i] = 7;
    P.u[i] = 0.1;
  } else if (pk?.unpack === "lanes" && L.geo[5]) {
    const g = L.geo[5];
    P.mode[i] = LANE;
    P.ox[i] = g.x0 + rand() * 2;
    P.oy[i] = g.ys[i % g.ys.length] + 0.3 + rand() * 0.4;
  } else {
    // unpacked at ingest, folded: three lanes down the bus
    P.mode[i] = FLOW;
    P.stage[i] = 5;
    P.u[i] = 0.3;
    P.lane[i] = (Math.floor(rand() * 3) - 1) * 0.9 + (rand() - 0.5) * 0.3;
  }
}

/** the door of stage `gate`: the gap above it, where queued data waits; and how much fits there */
function doorGeometry(L, gate) {
  const s = Math.max(1, Math.min(L.rects.length - 1, gate));
  const prev = L.rects[s - 1];
  const x = L.bus + 2, y = prev.y + prev.h;
  return { x, y, cap: Math.max(64, Math.floor((L.x1 - 4 - x) * 2 * 8 * 0.8)) };
}

/** a door opened: replay its queue's arrivals from now, squeezed if they took longer than REPLAY_MAX */
function releaseClock(gate, t) {
  let a0 = Infinity, a1 = -Infinity;
  for (const i of waitQ) if (P.stage[i] < gate) (a0 = Math.min(a0, P.wt[i])), (a1 = Math.max(a1, P.wt[i]));
  for (const pk of packets) if (pk.waiting && pk.stage + 1 < gate) (a0 = Math.min(a0, pk.wt)), (a1 = Math.max(a1, pk.wt));
  if (a0 === Infinity) return null;
  return { t0: t, a0, k: Math.min(1, REPLAY_MAX / Math.max(1e-3, a1 - a0)) };
}

/** the reader went back up: data that had got further than the open stage is withdrawn */
function prune(gate, L) {
  const pkStage = new Map(packets.map((p) => [p.id, p.stage]));
  const where = (i) => {
    const m = P.mode[i];
    if (m === PACKET) return pkStage.get(P.pk[i]) ?? 99;
    if (m === WAIT) return P.stage[i] - 1;
    if (m === EMERGE) return 0;
    if (m === STORED) return 6;
    if (m === REBUILD) return 7;
    return P.stage[i];
  };
  for (let i = 0; i < P.n; i++) {
    if (P.mode[i] === HIDDEN) continue;
    // a dot queued at the open door may stay; anything past it goes
    if (where(i) >= gate || (P.mode[i] === WAIT && P.stage[i] > gate)) P.mode[i] = HIDDEN;
  }
  const alive = (i) => P.mode[i] !== HIDDEN;
  packets = packets.filter((p) => p.stage < gate);
  waitQ = waitQ.filter(alive);
  storedQ = storedQ.filter(alive);
  workerQ = workerQ.filter((p) => p.stage < gate);
  wireQ = wireQ.filter((p) => p.stage < gate);
  if (gate <= 2) (lanes.members = []), lanes.n.fill(0);
  if (gate <= 6) (files.members = []), files.n.fill(0);
}

/** where stored blocks sit: under the open storage panel, or after the folded stage's line */
function shelfGeometry(L) {
  const sr = L.rects[6], sc = L.content[6];
  let y = sr.y + 1, rowsAvail = Math.max(1, sr.h - 2), x = L.shelfX ?? L.bus + 3;
  if (sc) {
    x = L.bus + 3;
    const below = sr.y + sr.h - 2 - (sc.y + sc.h + 1);
    if (below >= 2) (y = sc.y + sc.h + 1), (rowsAvail = below);
    else rowsAvail = Math.max(1, sc.y - sr.y - 2);
  }
  const rows = clamp(rowsAvail * 4, 4, 8), cols = BLOCK / rows, blockW = cols / 2 + 2;
  return { x, y, rows, cols, blockW, perBand: Math.max(1, Math.floor((L.x1 - x - 3) / blockW)), bands: Math.max(1, Math.floor(rowsAvail / (rows / 4 + 0.5))) };
}

/** rasterise: up to eight particles share a cell as sub-cell dots; the commonest kind colours it */
let bits = null, count = null, votes = null;
export function drawStream(f, dim = 1) {
  if (!P) return;
  const n = f.cols * f.rows, K = KINDS.length;
  if (!bits || bits.length !== n) {
    bits = new Uint8Array(n);
    count = new Uint8Array(n);
    votes = new Uint8Array(n * K);
  } else {
    bits.fill(0);
    count.fill(0);
    votes.fill(0);
  }
  const { cols, rows } = f;
  for (let i = 0; i < P.n; i++) {
    if (P.mode[i] === HIDDEN) continue;
    const x = P.x[i], y = P.y[i];
    if (x < 0 || y < 0) continue;
    const cx = x | 0, cy = y | 0;
    if (cx >= cols || cy >= rows) continue;
    const o = cy * cols + cx;
    // text and frames win: the stream passes behind them
    if (f.v[o] > 0.26 && f.g[o] >= 0 && f.g[o] < 1 << 14) continue;
    bits[o] |= 1 << (((Math.min(3, ((y - cy) * 4) | 0)) << 1) | (x - cx >= 0.5 ? 1 : 0));
    if (count[o] < 255) count[o]++;
    const vi = o * K + P.kind[i];
    if (votes[vi] < 255) votes[vi]++;
  }
  for (let o = 0; o < n; o++) {
    if (!bits[o]) continue;
    let best = 0, bv = -1;
    for (let k = 0; k < K; k++) {
      const v = votes[o * K + k];
      if (v > bv) (bv = v), (best = k);
    }
    f.set(o % cols, (o / cols) | 0, Math.min(1, 0.45 + count[o] * 0.09) * dim, KINDS[best][0], dotGlyph(bits[o]));
  }
}
