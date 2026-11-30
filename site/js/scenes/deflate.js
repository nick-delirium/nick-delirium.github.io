// DEFLATE_LIVE: a real LZ77 compressor (hash chains, sliding window) running on a never-ending stream of tracker
// messages. You watch it find redundancy: the three-byte hash chain hops back through earlier
// occurrences, the longest one wins, the run is copied (source and destination light up, joined by
// a bracket in the gutter) and the text it covered goes dim, because it now costs almost nothing.
// Below, the token stream it emits and the running ratio. Hovering fast-forwards it.
import { HUE, G, clamp, rng } from "../engine/util.js";

const MIN = 4, MAXLEN = 34, WINDOW = 900, CHAIN = 6, AHEAD = 44, HOP = 0.075;

function makeGen() {
  const r = rng(77);
  const ids = [214, 77, 530, 96, 341, 18];
  const classes = ["item", "item active", "cart open", "btn primary", "row hover"];
  const pick = (a) => a[(r() * a.length) | 0];
  let mx = 400, my = 300, sy = 0;
  return () => {
    const u = r();
    if (u < 0.34) {
      mx = clamp(mx + (((r() - 0.5) * 90) | 0), 0, 1439);
      my = clamp(my + (((r() - 0.5) * 60) | 0), 0, 899);
      return `MouseMove x=${mx} y=${my}; `;
    }
    if (u < 0.56) return `SetNodeAttribute id=${pick(ids)} name="class" value="${pick(classes)}"; `;
    if (u < 0.68) return `CreateElementNode id=${500 + ((r() * 60) | 0)} parent=${pick(ids)} tag="li"; `;
    if (u < 0.78) {
      sy += 120 + ((r() * 400) | 0);
      return `SetViewportScroll x=0 y=${sy}; `;
    }
    if (u < 0.86) return `SetInputValue id=77 value="***"; `;
    if (u < 0.94) return `NetworkRequest POST /api/cart 200 ${20 + ((r() * 80) | 0)}ms; `;
    return `ConsoleLog level=warn "retry ${1 + ((r() * 3) | 0)}"; `;
  };
}

let st = null;

function build(tw) {
  st = {
    tw, gen: makeGen(), buf: [], kind: [], off: 0, pos: 0, chains: new Map(),
    phase: "start", timer: 0, cands: [], best: null, copied: 0,
    out: [], inBits: 0, outBits: 0, viewBase: 0, lastTok: 0, litAcc: 0,
  };
}
/** compress `n` characters at once, without the show: the scene opens on a full window */
function prewarm(n) {
  const stop = st.pos + n;
  while (st.pos < stop) {
    startToken();
    const best = st.cands.reduce((a, c) => (c.len > a.len ? c : a), { len: 0 });
    if (best.len >= MIN) (st.best = best), copyDone();
    else literal();
  }
  st.phase = "start";
}
function literal() {
  st.kind[st.pos - st.off] = 1;
  chainAdd(st.pos);
  emit({ s: at(st.pos) === " " ? "␣" : at(st.pos), ref: false });
  st.inBits += 8;
  st.outBits += 9;
  st.pos++;
}
function copyDone() {
  const { q, len } = st.best;
  for (let k = 0; k < len; k++) (st.kind[st.pos + k - st.off] = 2), chainAdd(st.pos + k);
  emit({ s: `[←${st.pos - q}×${len}]`, ref: true });
  st.inBits += 8 * len;
  st.outBits += 17;
  st.pos += len;
}
const at = (i) => st.buf[i - st.off];
function ensure(n) {
  while (st.buf.length - (st.pos - st.off) < n) for (const ch of st.gen()) st.buf.push(ch), st.kind.push(0);
}
function chainAdd(i) {
  const key = at(i) + at(i + 1) + at(i + 2);
  let a = st.chains.get(key);
  if (!a) st.chains.set(key, (a = []));
  a.push(i);
  if (a.length > 14) a.shift();
}
function matchLen(q) {
  let n = 0;
  while (n < MAXLEN && at(q + n) !== undefined && at(q + n) === at(st.pos + n)) n++;
  return n;
}
function startToken() {
  ensure(MAXLEN + AHEAD + 8);
  const key = at(st.pos) + at(st.pos + 1) + at(st.pos + 2);
  const chain = (st.chains.get(key) || []).filter((q) => st.pos - q <= WINDOW && q >= st.off);
  st.cands = chain.slice(-CHAIN).reverse().map((q) => ({ q, len: matchLen(q) }));
  st.best = null;
  st.timer = 0;
  st.phase = st.cands.length ? "search" : "lit";
}
function emit(tok) {
  st.out.push(tok);
  if (st.out.length > 400) st.out.splice(0, 100);
  st.lastTok = 0;
}

function step(dt) {
  st.timer += dt;
  st.lastTok += dt;
  st.litAcc = Math.min(3, st.litAcc + dt * 80); // literals are typed out at 80 chars a second
  for (let guard = 0; guard < 4; guard++) {
    if (st.phase === "start") startToken();
    if (st.phase !== "lit" || st.litAcc < 1) break;
    st.litAcc--;
    literal();
    st.phase = "start";
  }
  if (st.phase === "search") {
    if (st.timer / HOP >= st.cands.length + 0.6) {
      const best = st.cands.reduce((a, c) => (c.len > a.len ? c : a), st.cands[0]);
      if (best.len >= MIN) (st.best = best), (st.copied = 0), (st.phase = "copy"), (st.timer = 0);
      else st.phase = "lit";
    }
  } else if (st.phase === "copy") {
    st.copied += dt * 90;
    if (st.copied >= st.best.len) {
      copyDone();
      st.phase = "pause";
      st.timer = 0;
    }
  } else if (st.phase === "pause") {
    if (st.timer > 0.12) st.phase = "start";
  }
}

export default {
  id: "deflate",
  title: "DEFLATE_LIVE",
  res: "lo", // it is text: cells big enough to read, whatever the chosen density

  init(f, S) {
    st = null;
  },

  frame(f, t, dt, S, input) {
    const { cols, rows } = S;
    const tw = Math.max(20, cols - 8);
    const x0 = 4, y0 = 2;
    const outRows = rows >= 40 ? 6 : 4;
    const rowsN = Math.max(4, rows - y0 - outRows - 6);
    if (!st || st.tw !== tw) build(tw), prewarm((rowsN - 2) * tw + Math.floor(tw * 0.3));
    f.clear();
    // hovering fast-forwards (the search hops and copies blur past); a few sub-steps per frame
    const speed = input.inside ? 4 : 1;
    for (let k = 0; k < speed; k++) step(dt);

    // keep the cursor on the last-but-one text row; scroll a whole row at a time, like a terminal
    const want = Math.floor(st.pos / tw) * tw - (rowsN - 2) * tw;
    st.viewBase = Math.max(st.viewBase, want, st.off - (st.off % tw));
    const keepFrom = Math.min(st.viewBase, st.pos - WINDOW - MAXLEN);
    if (keepFrom - st.off > 600) {
      const n = Math.floor((keepFrom - st.off) / tw) * tw;
      st.buf.splice(0, n);
      st.kind.splice(0, n);
      st.off += n;
    }
    const xy = (i) => [x0 + ((i - st.viewBase) % tw), y0 + Math.floor((i - st.viewBase) / tw)];
    const put = (i, v, hue) => {
      const ch = at(i);
      if (ch === undefined || ch === " " || i < st.viewBase) return;
      const [x, y] = xy(i);
      if (y >= y0 + rowsN) return;
      f.set(x, y, v, hue, G(ch));
    };

    // header and the window ruler
    f.text(x0, 0, "LZ77 · 900 B window · 3-byte hash chains", HUE.fg, 0.5);
    // the text: literals stay readable, bytes covered by a back-reference go dim (they are nearly free)
    const end = Math.min(st.off + st.buf.length, st.viewBase + rowsN * tw);
    for (let i = Math.max(st.viewBase, st.off); i < end; i++) {
      if (i < st.pos) put(i, st.kind[i - st.off] === 2 ? 0.2 : 0.5, HUE.fg);
      else if (i - st.pos < AHEAD) put(i, 0.75 - 0.5 * ((i - st.pos) / AHEAD), HUE.white);
    }
    // out of the window: a rule where the 900 B horizon is
    const hz = st.pos - WINDOW;
    if (hz >= st.viewBase) {
      const [hx, hy] = xy(hz);
      f.set(hx, hy, 0.9, HUE.hot, G("▐"));
    }

    let status = "literal";
    if (st.phase === "search") {
      const shown = Math.min(st.cands.length, Math.floor(st.timer / HOP) + 1);
      st.cands.slice(0, shown).forEach((c, k) => {
        const cur = k === shown - 1;
        for (let j = 0; j < Math.max(3, c.len); j++) put(c.q + j, cur ? 1 : 0.55, j < c.len ? (cur ? HUE.hot : HUE.alt) : HUE.fg);
      });
      for (let j = 0; j < 3; j++) put(st.pos + j, 1, HUE.hot);
      const c = st.cands[shown - 1];
      status = `chain hop ${shown}/${st.cands.length}  d=${st.pos - c.q}  len=${c.len}`;
    } else if (st.phase === "copy" || st.phase === "pause") {
      const b = st.best;
      if (b) {
        const n = st.phase === "pause" ? b.len : Math.floor(st.copied);
        const dst = st.phase === "pause" ? st.pos - b.len : st.pos;
        for (let j = 0; j < b.len; j++) {
          put(b.q + j, j < n ? 1 : 0.6, HUE.alt);
          put(dst + j, j < n ? 1 : 0.45, j === n ? HUE.white : HUE.main);
        }
        // the back-reference bracket in the gutter: source row ┌ … └▶ destination row
        const ys = Math.max(y0, xy(Math.max(b.q, st.viewBase))[1]), yd = Math.min(y0 + rowsN - 1, xy(dst)[1]);
        const gx = x0 - 3; // the gutter, left of the text
        if (yd > ys) {
          f.set(gx, ys, 1, HUE.alt, G(b.q < st.viewBase ? "│" : "┌"));
          for (let y = ys + 1; y < yd; y++) f.set(gx, y, 0.8, HUE.main, G("│"));
          f.set(gx, yd, 1, HUE.main, G("└"));
          f.set(gx + 1, ys, 0.9, HUE.alt, G("─"));
          f.set(gx + 1, yd, 1, HUE.main, G("▶"));
        } else f.set(gx + 1, yd, 1, HUE.main, G("◆"));
        let txt = "";
        for (let j = 0; j < Math.min(b.len, 22); j++) txt += at(dst + j);
        status = `copy  d=${dst - b.q}  len=${b.len}  "${txt}${b.len > 22 ? "…" : ""}"`;
      }
    }
    // the cursor
    const [cx, cy] = xy(st.pos);
    if (cy < y0 + rowsN && (at(st.pos) === " " || st.phase === "start")) f.set(cx, cy, 0.9, HUE.white, G("▌"));

    // divider with what the compressor is doing right now
    const dy = y0 + rowsN;
    for (let x = 1; x < cols - 1; x++) f.set(x, dy, 0.3, HUE.fg, G("─"));
    const stat = ` ${status} `.replace("…", ".");
    for (let x = 0; x < stat.length; x++) f.set(x0 + x, dy, 0);
    f.text(x0, dy, stat, st.phase === "search" ? HUE.hot : status === "literal" ? HUE.fg : HUE.main, 0.95);

    // the emitted token stream: the tail of it, wrapped
    const cap = outRows * tw;
    let k = st.out.length, len = 0;
    while (k > 0 && len + st.out[k - 1].s.length <= cap) len += st.out[--k].s.length;
    let col = 0;
    const oy = dy + 3;
    for (let j = k; j < st.out.length; j++) {
      const tok = st.out[j], fresh = j === st.out.length - 1 && st.lastTok < 0.25;
      for (const ch of tok.s) {
        const x = x0 + (col % tw), y = oy + Math.floor(col / tw);
        if (y < oy + outRows && ch !== "␣") f.set(x, y, fresh ? 1 : tok.ref ? 0.85 : 0.5, fresh ? HUE.white : tok.ref ? HUE.main : HUE.fg, G(ch));
        col++;
      }
    }
    f.text(x0, dy + 1, "out · literals and [←distance×length] back-references", HUE.fg, 0.4);

    // the meter
    const ratio = st.inBits ? st.outBits / st.inBits : 1;
    const bw = Math.max(8, Math.min(28, cols - 60)), fill = Math.round(clamp(ratio) * bw);
    const kb = (b) => (b / 8 / 1024).toFixed(1);
    const meter = `in ${kb(st.inBits)} kB → out ${kb(st.outBits)} kB  ${"█".repeat(fill)}${"░".repeat(bw - fill)} `;
    f.text(x0, rows - 1, meter, HUE.fg, 0.7);
    f.text(x0 + meter.length, rows - 1, `${(ratio * 100).toFixed(0)}%`, HUE.main, 1);
    if (cols > 100) f.text(cols - 32, rows - 1, "the tracker gzips in its worker", HUE.fg, 0.4);
  },
};
