// BELOUSOV_ZHABOTINSKY: the chemical clock as an excitable medium (Barkley's model). Broken wave
// fronts curl into spirals that never quite settle; a drop of catalyst now and then sends out a
// target wave. Fronts are drawn as line glyphs along the front (from the gradient), the refractory
// tail as a fading ramp. The cursor drags a glass rod through the dish and breaks fronts, which
// is how real BZ spirals are made; `scroll` speed warms the dish and the reaction runs faster.
import { HUE, G, clamp, smooth, rng, slopeGlyph } from "../engine/util.js";

const A = 0.75, B = 0.06, EPS = 0.02; // Barkley parameters: b high enough that spiral tips meander
const H = 0.72; // grid spacing in model units per cell width: sets wavelength (~20 cells) and front width
const DT = 0.018;
const TAIL = Array.from(" .·:;~=+").map((c, i) => (i ? G(c) : -1));

let st = null;

function build(S) {
  const n = S.cols * S.rows;
  st = { u: new Float32Array(n), v: new Float32Array(n), lu: new Float32Array(n), r: rng(11), dropT: 4, lastScroll: null, heat: 0, labels: [] };
  // a few broken fronts: each curls up into a counter-rotating spiral pair
  for (let k = 0; k < 4; k++) brokenFront(S, st.r() * S.cols, st.r() * S.rows, (st.r() * 0.6 + 0.4) * S.cols * 0.22, st.r() < 0.5 ? 1 : -1);
}

function brokenFront(S, cx, cy, len, side) {
  const { cols, rows } = S;
  for (let y = Math.max(0, Math.floor(cy - 2)); y < Math.min(rows, cy + 2); y++)
    for (let x = Math.max(0, Math.floor(cx - len / 2)); x < Math.min(cols, cx + len / 2); x++) {
      const i = y * cols + x;
      st.u[i] = 1;
      const j = (y + side * 3) * cols + x; // refractory behind it: the front can only run one way
      if (y + side * 3 >= 0 && y + side * 3 < rows) st.v[j] = 0.9;
    }
}

function drop(S, cx, cy, r) {
  const { cols, rows, ax } = S;
  for (let y = Math.max(0, Math.floor(cy - r * ax)); y <= Math.min(rows - 1, cy + r * ax); y++)
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(cols - 1, cx + r); x++) {
      const dx = x - cx, dy = (y - cy) / ax;
      if (dx * dx + dy * dy < r * r) st.u[y * cols + x] = 1;
    }
}

function step(S, dt) {
  const { cols, rows, ax } = S;
  const { u, v, lu } = st;
  const kx = 1 / (H * H), ky = (ax * ax) / (H * H); // rows are 1/ax cell widths apart
  for (let y = 0; y < rows; y++) {
    const up = (y > 0 ? y - 1 : 1) * cols, dn = (y < rows - 1 ? y + 1 : rows - 2) * cols, row = y * cols;
    for (let x = 0; x < cols; x++) {
      const i = row + x, c = u[i];
      const l = x > 0 ? u[i - 1] : u[i + 1], r = x < cols - 1 ? u[i + 1] : u[i - 1]; // no-flux walls
      lu[i] = (l + r - 2 * c) * kx + (u[up + x] + u[dn + x] - 2 * c) * ky;
    }
  }
  const ie = 1 / EPS;
  for (let i = 0; i < u.length; i++) {
    const c = u[i], w = v[i];
    const th = (w + B) / A;
    let nu = c + dt * (ie * c * (1 - c) * (c - th) + lu[i]);
    u[i] = nu < 0 ? 0 : nu > 1 ? 1 : nu;
    v[i] = w + dt * (c - w);
  }
}

export default {
  id: "bz",
  title: "BELOUSOV_ZHABOTINSKY",
  scroll: 0,

  init(f, S) {
    build(S);
  },

  frame(f, t, dt, S, input) {
    const { cols, rows, ax } = S;
    if (!st || st.u.length !== cols * rows) build(S);
    const { u, v } = st;

    // scroll speed warms the dish: more steps per frame, cooling back over a couple of seconds
    const sc = this.scroll ?? 0;
    const ds = st.lastScroll === null ? 0 : Math.abs(sc - st.lastScroll);
    st.lastScroll = sc;
    st.heat = clamp(st.heat * Math.exp(-dt * 1.2) + ds * 0.004, 0, 1.5);
    const steps = Math.round(3 + 4 * st.heat);
    for (let k = 0; k < steps; k++) step(S, DT);

    // the glass rod: wipes the medium under the cursor (fronts break and curl into new spirals)
    if (input.inside && Math.abs(input.vx) + Math.abs(input.vy) > 0.2) {
      const R = 2.2;
      for (let y = Math.floor(input.y - R * ax); y <= input.y + R * ax; y++)
        for (let x = Math.floor(input.x - R); x <= input.x + R; x++) {
          if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
          const dx = x - input.x, dy = (y - input.y) / ax;
          if (dx * dx + dy * dy > R * R) continue;
          const i = y * cols + x;
          u[i] = 0;
          v[i] = 0;
        }
    }
    // a drop of catalyst now and then: a target wave rings out and tears on the spirals
    st.dropT -= dt;
    if (st.dropT <= 0) {
      st.dropT = 5 + st.r() * 6;
      drop(S, st.r() * cols, st.r() * rows, 1.6);
    }
    for (const s of input.shocks) if (!s.used) (s.used = true), drop(S, s.x, s.y, 1.8);

    // draw: fronts as strokes along the front, the tail as a fading ramp, the dish as faint grain
    for (let y = 0, i = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++, i++) {
        const c = u[i], w = v[i];
        if (c > 0.32) {
          const gx = (x < cols - 1 ? u[i + 1] : c) - (x > 0 ? u[i - 1] : c);
          const gy = (y < rows - 1 ? u[i + cols] : c) - (y > 0 ? u[i - cols] : c);
          const front = Math.abs(gx) + Math.abs(gy) > 0.25;
          f.v[i] = 0.55 + 0.45 * c;
          f.h[i] = c > 0.85 && !front ? HUE.white : HUE.main;
          // the stroke runs along the front: perpendicular to the gradient
          f.g[i] = front ? slopeGlyph(-gy, gx, ax) : G(c > 0.85 ? "≡" : "=");
        } else if (w > 0.08) {
          const k = clamp((w - 0.08) / 0.6);
          f.v[i] = 0.18 + 0.5 * k;
          f.h[i] = k > 0.55 ? HUE.alt : HUE.fg;
          f.g[i] = TAIL[Math.max(1, Math.min(TAIL.length - 1, Math.round(k * (TAIL.length - 1))))];
        } else {
          const grain = ((x * 7 + y * 13) % 17) === 0;
          f.v[i] = grain ? 0.12 : 0;
          f.h[i] = HUE.fg;
          f.g[i] = grain ? G("·") : -1;
        }
      }
    }
    const hud = `T ${(21 + st.heat * 9).toFixed(1)}°C · Ce4+/Ce3+ · steps ${steps}`;
    for (let x = 0; x < hud.length + 2; x++) f.set(x, rows - 1, 0);
    f.text(1, rows - 1, hud, HUE.fg, 0.55);
  },
};
