/* Somebody wrapped for the deep desert. The cloth is simulated once, in a worker, over a posed body: first hanging still,
   then eight seconds of wind that close into a loop, so any moment of it can be drawn at any time. The drawing is a small
   renderer of its own: the sun's map for shadow, the sum of cloth on the way to the sun for the glow through it, and
   sixteen looks at the sky for the soft dark under the hood and between the folds.
   Lengths are in heights of the figure, from the point between the feet. x right, y up, z away from the viewer. */

/* ── the body, the clothes, the wind. Self-contained: its text is sent to the worker ── */
function* bake(o) {
  const walk = o.pose !== "stand", T = 8, RATE = 50, EVERY = 4, N = T * RATE / EVERY, OVER = 14, W = 128, fine = o.fine || 1;
  const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
  let q = walk ? 11 : 29; const rnd = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v) * 2 - 1; };

  /* joints. The body looks along +z */
  const J = walk ? {
    hipR: [0.043, 0.515, 0.006], kneeR: [0.050, 0.296, 0.092], ankR: [0.047, 0.050, 0.128], toeR: [0.062, 0.010, 0.200],
    hipL: [-0.043, 0.515, -0.008], kneeL: [-0.050, 0.284, -0.034], ankL: [-0.050, 0.090, -0.176], toeL: [-0.060, 0.010, -0.120],
    pelvis: [0, 0.535, 0], chest: [-0.008, 0.712, 0.034], neck: [-0.014, 0.842, 0.062], head: [-0.020, 0.922, 0.090],
    shL: [-0.090, 0.776, 0.054], shR: [0.072, 0.783, 0.040], elL: [-0.098, 0.640, 0.040], haL: [-0.024, 0.600, 0.124], elR: [0.102, 0.648, -0.004], haR: [0.108, 0.515, 0.046],
  } : {
    hipL: [-0.046, 0.520, -0.004], kneeL: [-0.064, 0.286, -0.012], ankL: [-0.074, 0.050, -0.062], toeL: [-0.104, 0.010, 0.006],
    hipR: [0.046, 0.512, 0.004], kneeR: [0.068, 0.290, 0.064], ankR: [0.080, 0.050, 0.070], toeR: [0.112, 0.010, 0.136],
    pelvis: [-0.010, 0.540, -0.006], chest: [-0.008, 0.716, -0.006], neck: [-0.006, 0.848, 0.004], head: [-0.004, 0.930, 0.012],
    shL: [-0.092, 0.774, 0.000], shR: [0.084, 0.781, -0.004], elL: [-0.122, 0.640, -0.018], haL: [-0.108, 0.498, 0.020], elR: [0.124, 0.652, 0.006], haR: [0.024, 0.690, 0.060],
  };
  const C = J.chest, P = J.pelvis, H = J.head;
  /* what the cloth lies on: a padded body, round-ended bones melted together */
  const bones = [
    [add(P, [-0.030, 0, 0]), add(C, [-0.032, 0, 0]), 0.062, 0.062], [add(P, [0.030, 0, 0]), add(C, [0.032, 0, 0]), 0.062, 0.062],
    [J.shL, J.shR, 0.033, 0.033], [add(J.neck, [0, 0.006, 0]), J.shL, 0.032, 0.033], [add(J.neck, [0, 0.006, 0]), J.shR, 0.032, 0.033], [J.neck, H, 0.036, 0.040],
    [add(H, [0, -0.022, 0.012]), add(H, [0, 0.018, 0.008]), 0.042, 0.038], [add(H, [0, -0.030, -0.030]), add(H, [0, 0.030, -0.020]), 0.038, 0.029],
    [J.shL, J.elL, 0.033, 0.031], [J.elL, J.haL, 0.034, 0.026], [J.shR, J.elR, 0.033, 0.031], [J.elR, J.haR, 0.034, 0.026],
    [J.hipL, J.kneeL, 0.062, 0.046], [J.kneeL, J.ankL, 0.046, 0.036], [J.hipR, J.kneeR, 0.062, 0.046], [J.kneeR, J.ankR, 0.046, 0.036], [J.ankL, J.toeL, 0.032, 0.022], [J.ankR, J.toeR, 0.032, 0.022],
  ];
  for (const [t, w] of [[0.35, 0.050], [0.75, 0.042], [1.15, 0.034]]) { const at = (h, k, a) => t < 1 ? add(h, sub(k, h), t) : add(k, sub(a, k), t - 1); bones.push([at(J.hipL, J.kneeL, J.ankL), at(J.hipR, J.kneeR, J.ankR), w, w]); }
  const G0 = [-0.36, -0.06, -0.36], GS = 0.0125, GN = [58, 92, 58], F = new Float32Array(GN[0] * GN[1] * GN[2]);
  for (let k = 0, n = 0; k < GN[2]; k++) { for (let j = 0; j < GN[1]; j++) for (let i = 0; i < GN[0]; i++, n++) {
    const x = G0[0] + i * GS, y = G0[1] + j * GS, z = G0[2] + k * GS; let d = 1;
    for (const [a, b, r, s] of bones) { const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], h = clamp((px * ex + py * ey + pz * ez) / (ex * ex + ey * ey + ez * ez)), qx = px - ex * h, qy = py - ey * h, qz = pz - ez * h, e = Math.sqrt(qx * qx + qy * qy + qz * qz) - mix(r, s, h), m = Math.max(0.028 - Math.abs(d - e), 0) / 0.028; d = Math.min(d, e) - m * m * 0.007; }
    F[n] = d; } if (k % 6 === 0) yield 0; }

  const body = (p) => { const i = Math.round((p[0] - G0[0]) / GS), j = Math.round((p[1] - G0[1]) / GS), k = Math.round((p[2] - G0[2]) / GS), f = (n) => (p[1] - G0[1]) / GS - n, n = Math.floor((p[1] - G0[1]) / GS), at = (n) => F[k * GN[0] * GN[1] + n * GN[0] + i]; return j > GN[1] - 3 ? 1 : mix(at(n), at(n + 1), f(n)); };
  /* ── cloth: a sheet cut flat, (nu x nv), laid out in space, then left to fall ── */
  const cloths = [], X1 = GN[0], X2 = GN[0] * GN[1];
  const cloth = (nu, nv, flat, place, more) => {
    const n = nu * nv, c = { nu, nv, n, x: new Float64Array(n * 3), p: new Float64Array(n * 3), v: new Float64Array(n * 3), a: new Float64Array(n * 3), w: new Float32Array(n).fill(1), pins: [], rest: [], ...more }, f = [];
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const e = flat(i / (nu - 1), j / (nv - 1), i, j), s = place(i / (nu - 1), j / (nv - 1), i, j), m = j * nu + i; f.push(e); for (let k = 0; k < 3; k++) c.x[m * 3 + k] = c.p[m * 3 + k] = s[k] + (rnd() - 0.5) * 0.002; }
    for (const [di, dj, k] of [[1, 0, 1], [0, 1, 1], [1, 1, more.shear], [-1, 1, more.shear], [2, 0, more.across || more.bend], [0, 2, more.bend], ...(more.across ? [[6, 0, more.across]] : [])]) { const r = new Float32Array(n); for (let j = 0; j + dj < nv; j++) for (let i = Math.max(0, -di); i + di < nu; i++) { const a = f[j * nu + i], b = f[(j + dj) * nu + i + di]; r[j * nu + i] = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + 1e-12; } c.rest.push([di, dj, k, r]); }
    cloths.push(c); return c;
  };
  const axis = (y) => { const t = clamp((y - J.neck[1]) / (H[1] - J.neck[1]), -2, 1.5); return add(J.neck, sub(H, J.neck), t); };
  const wind = walk ? norm([0.90, 0.06, 0.42]) : norm([-0.45, 0.05, -0.85]), speed = walk ? 3.7 : 1.5;

  /* the long cloak: most of a half circle, gathered at the neck */
  const K1 = { a: 5.0, l: walk ? 0.665 : 0.640, open: 5.75, r: 0.056 }, tilt = Math.asin(K1.a / K1.open);
  const hem1 = (u) => 1 - 0.13 * Math.exp(-((Math.min(u, 1 - u) / 0.05) ** 2)) + 0.045 * Math.sin(u * 9 + 1) + 0.03 * Math.sin(u * 23) + 0.05 * (u - 0.5);
  const cloak = cloth(Math.round(128 * fine), Math.round(46 * fine), (u, v) => { const s = K1.r / Math.sin(tilt) + v * K1.l * hem1(u), t = (u - 0.5) * K1.a; return [Math.sin(t) * s, Math.cos(t) * s]; },
    (u, v) => { const s = v * K1.l * hem1(u), t = (u - 0.5) * K1.open, r = K1.r + s * Math.sin(tilt) * 1.0; return add(add(J.neck, [0, -0.004, 0]), [Math.sin(t) * r * 1.05, -s * Math.cos(tilt), -Math.cos(t) * r * 0.95]); },
    { shear: 0.22, bend: 0.045, thick: 0.013, air: 0.52, mu: 0.75, id: 0 });
  for (let i = 0; i < cloak.nu; i++) cloak.w[i] = 0;
  { const hand = walk ? J.haL : J.haR, down = walk ? 0.46 : 0.26, hold = (i, j, at) => { const m = j * cloak.nu + i; cloak.pins.push([m, at]); }, nu = cloak.nu, nv = cloak.nv;
    /* one hand keeps the front together */
    for (let k = 0; k < 3; k++) { hold(k, Math.round(nv * down) + k, add(hand, [-0.006, -0.012 * k, 0.034])); hold(nu - 1 - k, Math.round(nv * down) - 1 + k, add(hand, [0.018, -0.012 * k, 0.036])); } }

  /* the head cloth: one big shawl over the crown, drawn in at the neck, falling over the shoulders */
  const K2 = { a: 4.3, l: 0.465, open: walk ? 5.75 : 5.30 }, tilt2 = Math.asin(K2.a / K2.open), crown = add(H, [0, 0.14, 0.022]); while (body(crown) > 0.021 && crown[1] > 0) crown[1] -= 0.001;
  const hem2 = (u) => mix(0.62, walk && u > 0.5 ? 0.86 : 0.96, smooth(0, 0.24, Math.min(u, 1 - u))) + 0.04 * Math.sin(u * 19 + 2) + 0.025 * Math.sin(u * 41) + 0.26 * Math.max(0, 1 - Math.abs(u - 0.47) / 0.17), tie = [0.226, 0.250];
  const shawl = cloth(Math.round(112 * fine), Math.round(46 * fine), (u, v) => { const s = 0.006 + v * K2.l * mix(1, hem2(u), v), t = (u - 0.5) * K2.a; return [Math.sin(t) * s, Math.cos(t) * s]; },
    (u, v) => { const s = 0.006 + v * K2.l * mix(1, hem2(u), v), t = (u - 0.5) * K2.open, r = s * Math.sin(tilt2); return add(crown, [Math.sin(t) * r, -s * Math.cos(tilt2) + 0.004, -Math.cos(t) * r]); },
    { shear: 0.20, bend: 0.035, thick: 0.019, air: 0.40, mu: 0.75, id: 1 });
  for (let i = 0; i < shawl.nu; i++) shawl.w[i] = 0;
  shawl.pleat = Array.from({ length: shawl.nu }, (_, i) => Math.sin(i * 1.05 + 1.5 * Math.sin(i * 0.23)) * (0.7 + 0.3 * Math.sin(i * 0.37)));
  shawl.tie = []; for (let j = 0; j < shawl.nv; j++) { const s = 0.006 + j / (shawl.nv - 1) * K2.l; if (s > tie[0] && s < tie[1]) shawl.tie.push(j); }

  for (const i of [0, 1, 2, shawl.nu - 3, shawl.nu - 2, shawl.nu - 1]) for (let j = Math.round(shawl.nv * 0.78); j < shawl.nv; j += 3) shawl.pins.push([j * shawl.nu + i, add(C, [i < 9 ? 0.020 : -0.020, 0.02 - 0.012 * (j - shawl.nv * 0.78) / 3, 0.092])]);
  /* the two loose ends of the scarf: crumpled at the knot, opening out, light enough to run in the wind */
  for (const [l, w, dx, dy, dz, k] of walk ? [[0.37, 0.115, 0.050, 0.022, -0.040, 0.72], [0.23, 0.085, 0.040, 0.010, -0.056, 0.6]] : [[0.34, 0.090, -0.030, 0.004, -0.068, 1], [0.22, 0.070, -0.042, 0.010, -0.056, 1]]) {
    const from = add(J.neck, [dx, dy, dz]), way = walk ? 1 : -0.3, wide = (v) => w * mix(0.22, 1, smooth(0, 0.7, v));
    const tail = cloth(12, Math.round(l * 86), (u, v) => [(u - 0.5) * wide(v), v * l * (1 + 0.10 * (u - 0.5))], (u, v) => add(from, [way * v * l * 0.85, -v * l * 0.35 + (u - 0.5) * wide(v) * 0.7, (walk ? 0.2 : -0.5) * v * l + (u - 0.5) * wide(v) * 0.7]),
      { shear: 0.3, bend: 0.008, across: 0.10, thick: 0.030, air: (walk ? 1.7 : 0.7) * k, flap: walk ? 2.4 : 1, mu: 0.3, id: 2 });
    for (let i = 0; i < tail.nu; i++) tail.w[i] = 0;
  }

  const TAU = 6.283185307 / T, wave = Float32Array.from({ length: 4096 }, (_, i) => Math.sin(i / 4096 * 6.283185307)), sin = (x) => wave[(x * 651.8986469 + 409600) & 4095];
  const step = (c, t, blow, damp, iter) => {
    const { nu, nv, n, x, p, v, a, w } = c, dt = 1 / RATE, SUBS = 4, h = dt / SUBS, dx = wind[0], dy = wind[1], dz = wind[2], S = speed * blow, dl = Math.hypot(dx, dz);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const m = j * nu + i; if (!w[m]) continue; const k = m * 3, l = (i ? m - 1 : m) * 3, r = (i < nu - 1 ? m + 1 : m) * 3, u = (j ? m - nu : m) * 3, d = (j < nv - 1 ? m + nu : m) * 3;
      const ax = x[r] - x[l], ay = x[r + 1] - x[l + 1], az = x[r + 2] - x[l + 2], bx = x[d] - x[u], by = x[d + 1] - x[u + 1], bz = x[d + 2] - x[u + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) + 1e-12; nx /= nl; ny /= nl; nz /= nl;
      const X = x[k], Y = x[k + 1], Z = x[k + 2], al = (X * dx + Z * dz) / dl, ac = (X * dz - Z * dx) / dl;
      /* gusts come along the wind, in whole turns per loop; behind the body the air is slower and turns about */
      const lee = smooth(0, 0.12, al) * Math.exp(-ac * ac / 0.030) * Math.exp(-Math.max(0, al - 0.12) / 0.45), s1 = TAU * t;
      const g = 1 + 0.30 * sin(2 * s1 - 3 * al + 1) + 0.24 * sin(6 * s1 - 7 * al + 3 * Y) + 0.16 * sin(13 * s1 - 15 * al + 8 * Y + 2 + 6 * ac) + 0.10 * sin(25 * s1 - 24 * al + 13 * Y);
      const sw = (0.22 + 0.42 * lee) * sin(9 * s1 - 11 * al + 5 * Y + 1) + (0.14 + 0.26 * lee) * sin(19 * s1 - 19 * al - 7 * Y + 4), up = 0.16 * sin(11 * s1 - 9 * al + 2 * ac * 9 + 2) + 0.05;
      const f = S * g * (1 - 0.62 * lee) * mix(0.55, 1.06, smooth(0, 0.8, Y)), e = S * sw * (c.flap || 1);
      const vx = f * dx + e * dz / dl - v[k], vy = f * dy + S * up * (c.flap || 1) - v[k + 1], vz = f * dz - e * dx / dl - v[k + 2], vn = vx * nx + vy * ny + vz * nz, sp = Math.sqrt(vx * vx + vy * vy + vz * vz), A = c.air * vn * sp, B = c.air * 0.05 * sp + 0.15;
      a[k] = A * nx + B * vx; a[k + 1] = A * ny + B * vy - 5.45; a[k + 2] = A * nz + B * vz;
    }
    for (let k = 0; k < n * 3; k++) v[k] = x[k];
    for (let s = 0; s < SUBS; s++) {
      for (let m = 0, k = 0; m < n; m++, k += 3) { if (!w[m]) continue; for (let e = k; e < k + 3; e++) { const y = x[e]; let d = (y - p[e]) * damp; d = d > 0.02 ? 0.02 : d < -0.02 ? -0.02 : d; x[e] = y + d + a[e] * h * h; p[e] = y; } }
      for (let it = 0; it < iter; it++) for (let q = 0; q < c.rest.length; q++) {
        if (q > 1 && (q + s & 1)) continue; const [di, dj, k0, rest] = c.rest[q], kk = q > 1 ? Math.min(1, k0 * 1.8) : k0;
        const off3 = (dj * nu + di) * 3, back = (s + it) & 1, i0 = Math.max(0, -di), i1 = nu - Math.max(0, di), j1 = nv - dj;
        for (let jj = 0; jj < j1; jj++) { const j = back ? j1 - 1 - jj : jj; for (let ii = i0; ii < i1; ii++) { const m = j * nu + (back ? i1 - 1 - (ii - i0) : ii), k = m * 3, l = k + off3, X = x[l] - x[k], Y = x[l + 1] - x[k + 1], Z = x[l + 2] - x[k + 2], L = X * X + Y * Y + Z * Z, r = rest[m];
          const e = 0.5 * kk * (L - r) / (L + r), ex = X * e, ey = Y * e, ez = Z * e; x[k] += ex; x[k + 1] += ey; x[k + 2] += ez; x[l] -= ex; x[l + 1] -= ey; x[l + 2] -= ez; } }
      }
      for (let k = 0; k < nu * 3; k++) x[k] = p[k];
      if (c.tie) for (const j of c.tie) for (let i = 0; i < nu; i++) { const k = (j * nu + i) * 3, o = axis(x[k + 1]), X = x[k] - o[0], Z = x[k + 2] - o[2], r = Math.sqrt(X * X + Z * Z), most = 0.058 + 0.014 * c.pleat[i]; { const e = (r > most ? 0.5 : 0.18) * (1 - most / Math.max(r, 0.02)); x[k] -= X * e; x[k + 2] -= Z * e; } const y0 = J.neck[1] + 0.010, e = x[k + 1] - y0; x[k + 1] -= 0.12 * e; }
      for (const [m, at] of c.pins) for (let e = 0; e < 3; e++) x[m * 3 + e] += 0.35 * (at[e] - x[m * 3 + e]);
      /* out of the body, and slower where it rubs */
      const th = c.thick, mu = c.mu;
      for (let m = 0, k = 0; m < n; m++, k += 3) {
        if (!w[m]) continue; const fx = (x[k] - G0[0]) / GS, fy = (x[k + 1] - G0[1]) / GS, fz = (x[k + 2] - G0[2]) / GS; if (!(fx > 0 && fy > 0 && fz > 0 && fx < GN[0] - 1.01 && fy < GN[1] - 1.01 && fz < GN[2] - 1.01)) continue;
        const i = fx | 0, j = fy | 0, l = fz | 0, u = fx - i, g = fy - j, f = fz - l, o = l * X2 + j * X1 + i;
        const a0 = F[o], a1 = F[o + 1], b0 = F[o + X1], b1 = F[o + X1 + 1], c0 = F[o + X2], c1 = F[o + X2 + 1], d0 = F[o + X2 + X1], d1 = F[o + X2 + X1 + 1];
        const A = a0 + (a1 - a0) * u, B = b0 + (b1 - b0) * u, C2 = c0 + (c1 - c0) * u, D = d0 + (d1 - d0) * u, E = A + (B - A) * g, E2 = C2 + (D - C2) * g, dist = E + (E2 - E) * f - th;
        if (dist < 0) {
          let gx = ((a1 - a0) * (1 - g) + (b1 - b0) * g) * (1 - f) + ((c1 - c0) * (1 - g) + (d1 - d0) * g) * f, gy = (B - A) * (1 - f) + (D - C2) * f, gz = E2 - E; const gl = Math.sqrt(gx * gx + gy * gy + gz * gz) + 1e-12; gx /= gl; gy /= gl; gz /= gl;
          x[k] -= gx * dist; x[k + 1] -= gy * dist; x[k + 2] -= gz * dist;
          const mx = x[k] - p[k], my = x[k + 1] - p[k + 1], mz = x[k + 2] - p[k + 2], mn = mx * gx + my * gy + mz * gz; p[k] += (mx - mn * gx) * mu; p[k + 1] += (my - mn * gy) * mu; p[k + 2] += (mz - mn * gz) * mu;
        }
      }
    }
    for (let k = 0; k < n * 3; k++) v[k] = (x[k] - v[k]) / dt;
  };

  /* ── what does not flap: tubes drawn along a line, with folds put in by hand ── */
  const solids = [];
  const tube = (id, nu, nv, line, ring) => { const x = new Float32Array(nu * nv * 3), side = norm(ring.side || [1, 0, 0]);
    for (let j = 0; j < nv; j++) { const v = j / (nv - 1), p = line(v), d = norm(sub(line(Math.min(1, v + 0.01)), line(Math.max(0, v - 0.01)))), a = norm(sub(side, d.map((e) => e * dot(side, d)))), b = cross(d, a);
      for (let i = 0; i < nu; i++) { const u = i / (nu - 1), t = u * 6.2832, [ra, rb, ox = 0, oz = 0] = ring.r(v, t, u); x.set(add(add(p, a, Math.cos(t) * ra + ox), b, Math.sin(t) * rb + oz), (j * nu + i) * 3); } }
    solids.push({ id, nu, nv, x, closed: true }); };
  const path = (...p) => (v) => { const n = p.length - 1, f = clamp(v) * n, i = Math.min(n - 1, f | 0), t = f - i, a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(n, i + 2)]; return b.map((_, k) => b[k] + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k])))); };
  const ends = (v, e = 0.08) => Math.sqrt(clamp(Math.min(v, 1 - v) / e) * (2 - clamp(Math.min(v, 1 - v) / e)));
  for (const [hip, knee, ank, toe, s] of [[J.hipL, J.kneeL, J.ankL, J.toeL, 3], [J.hipR, J.kneeR, J.ankR, J.toeR, 17]]) {
    /* trousers bag over the knee and again over the bindings, then are tied in */
    const shin = add(knee, sub(ank, knee), 0.70);
    tube(4, 25, 30, path(hip, knee, shin), { r: (v, t) => { const bag = 0.057 - 0.010 * smooth(0, 0.5, v) + 0.009 * Math.exp(-(((v - 0.80) / 0.13) ** 2)) - 0.020 * smooth(0.88, 1, v), f = 0.0062 * noise(t * 1.9 + s, v * 5 + 0.8 * Math.sin(t + s)) + 0.0050 * smooth(0.35, 0.9, v) * noise(Math.cos(t) * 1.2 + s * 2, v * 17 + 1.6 * Math.sin(t + s)); return [bag + f, bag * 1.06 + f]; } });
    /* cloth wound round the shin, down into the boot */
    tube(5, 19, 30, path(add(knee, sub(ank, knee), 0.58), shin, ank, add(ank, [0, -0.022, -0.006])), { r: (v, t) => { const w = v * 8.5 + t / 6.2832, e = w - Math.floor(w), r = mix(0.0335, 0.028, v) + 0.0035 * (1 - e) + 0.0016 * noise(t * 2 + s, v * 14); return [r, r * 1.08]; } });
    const heel = add(ank, norm(sub(ank, toe).map((e, k) => k === 1 ? 0 : e)), 0.026), dn = norm(sub(toe, heel));
    tube(6, 17, 18, path(add(heel, [0, -0.026, 0]), add(ank, [0, -0.024, 0]), add(mix3(ank, toe, 0.6), [0, -0.006, 0]), add(toe, dn, 0.006)), { r: (v, t) => { const e = ends(v, 0.22), y = mix(0.036, 0.021, smooth(0.15, 0.9, v)) * e; return [0.0305 * e * (1 - 0.14 * Math.exp(-(((v - 0.42) / 0.2) ** 2))) + 0.001 * noise(t * 2, v * 9 + s), y + 0.0012 * noise(t + s, v * 11)]; } });
  }
  function mix3(a, b, t) { return a.map((e, k) => mix(e, b[k], t)); }
  /* sleeves, wide at the wrist, and wrapped hands */
  for (const [sh, el, ha, s] of [[J.shL, J.elL, J.haL, 5], [J.shR, J.elR, J.haR, 9]]) {
    tube(7, 15, 14, path(sh, el, add(el, sub(ha, el), 0.86)), { r: (v, t) => { const r = mix(0.034, 0.032, smooth(0, 0.5, v)) + 0.012 * smooth(0.55, 1, v), f = 0.005 * noise(t * 1.6 + s, v * 7 + Math.sin(t)) ; return [r + f, r + f]; } });
    tube(6, 9, 8, path(add(el, sub(ha, el), 0.75), ha, add(ha, [0, -0.026, 0.004])), { r: (v) => { const e = ends(v, 0.3); return [0.0175 * e, 0.021 * e]; } });
  }
  /* the head, wrapped: nothing of a face */
  tube(8, 25, 18, path(add(H, [0, -0.070, 0.004]), H, add(H, [0, 0.056, -0.004])), { r: (v, t) => { const e = ends(v, 0.5), w = v * 7 + 0.7 * Math.sin(t + 1), f = 0.0025 * (w - Math.floor(w)); return [0.0465 * e + f, 0.056 * e + f]; } });
  /* the scarf, wound three times: a rope of cloth round the neck, lying lower in front */
  { const c = add(J.neck, [0, 0.008, 0.002]), turns = 2.6; tube(9, 15, 96, (v) => { const a = v * turns * 6.2832 + (walk ? 0.75 : 2.3), r = 0.064 + 0.007 * Math.sin(v * 9) + 0.004 * noise(v * 9, 3); return add(c, [Math.sin(a) * r * 1.02, (v - 0.5) * 0.050 + 0.006 * Math.sin(a * 1.3) - 0.010 * -Math.cos(a) * -1, -Math.cos(a) * r * 0.98]); },
      { side: [0, 1, 0], r: (v, t) => { const e = ends(v, 0.03), r = (0.0205 + 0.0045 * noise(v * 13, 1)) * e, f = 0.0034 * noise(t * 1.7, v * 10 + 2 * Math.sin(t)) + 0.0022 * noise(t * 3.1 + v * 14, v * 6); return [r * 1.12 + f, r * 0.86 + f]; } }); }
  /* the coat's body, seen only where the cloak opens */
  tube(3, 21, 10, path(add(P, [0, -0.055, 0]), C, add(J.neck, [0, -0.02, 0])), { side: [1, 0, 0], r: (v, t) => { const s = 1 - 0.45 * smooth(0.55, 1, v), f = 0.004 * noise(t * 2, v * 4); return [0.080 * s + f, 0.054 * s + f]; } });

  /* everything goes on one sheet of numbers, a rectangle for each piece */
  const parts = [...cloths.map((c, i) => ({ id: c.id, nu: c.nu, nv: c.nv, cloth: c, closed: false })), ...solids].sort((a, b) => !!b.cloth - !!a.cloth || b.nv - a.nv); let sx = 0, sy = 0, row = 0, loopH = 0;
  for (const p of parts) { if (sx + p.nu > W) { sx = 0; sy += row; row = 0; } p.x0 = sx; p.y0 = sy; sx += p.nu; row = Math.max(row, p.nv); if (p.cloth) loopH = Math.max(loopH, p.y0 + p.nv); } const Hh = sy + row;
  const meta = new Uint8Array(W * Hh * 4), about = new Uint8Array(W * Hh * 4), index = [], coarse = [];
  for (const p of parts) for (let j = 0; j < p.nv; j++) for (let i = 0; i < p.nu; i++) {
    const m = ((p.y0 + j) * W + p.x0 + i); meta.set([i, j, p.nu, p.nv], m * 4); about.set([p.id, p.closed ? 1 : 0, 0, 0], m * 4);
    if (i < p.nu - 1 && j < p.nv - 1) index.push(m, m + 1, m + W, m + 1, m + W + 1, m + W);
    if (!(i % 2) && !(j % 2) && i < p.nu - 1 && j < p.nv - 1) { const a = Math.min(2, p.nu - 1 - i), b = Math.min(2, p.nv - 1 - j) * W; coarse.push(m, m + a, m + b, m + a, m + a + b, m + b); } }
  /* the smooth surface that the net of points stands for, not the net itself */
  const soften = (p) => { const { nu, nv } = p, x = p.cloth.x, y = new Float32Array(x.length), z = new Float32Array(x.length);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = (j * nu + i) * 3, l = p.closed ? (i ? k - 3 : k + (nu - 2) * 3) : i ? k - 3 : k, r = p.closed ? (i < nu - 1 ? k + 3 : k - (nu - 2) * 3) : i < nu - 1 ? k + 3 : k; for (let e = 0; e < 3; e++) y[k + e] = l === k || r === k ? x[k + e] : (x[l + e] + 4 * x[k + e] + x[r + e]) / 6; }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = (j * nu + i) * 3, w = nu * 3; for (let e = 0; e < 3; e++) z[k + e] = !j || j === nv - 1 ? y[k + e] : (y[k + e - w] + 4 * y[k + e] + y[k + e + w]) / 6; }
    if (!p.fold) return z;
    /* and the folds a net this coarse irons out: round pipes with a sharp valley between, running down from where it is gathered */
    const o = Float32Array.from(z), w = nu * 3; for (let j = 1; j < nv; j++) for (let i = 1; i < nu - 1; i++) {
      const m = j * nu + i, k = m * 3, d = j < nv - 1 ? k + w : k, u = k - w, a0 = z[k + 3] - z[k - 3], a1 = z[k + 4] - z[k - 2], a2 = z[k + 5] - z[k - 1], b0 = z[d] - z[u], b1 = z[d + 1] - z[u + 1], b2 = z[d + 2] - z[u + 2], n0 = a1 * b2 - a2 * b1, n1 = a2 * b0 - a0 * b2, n2 = a0 * b1 - a1 * b0, h = p.fold[m] / (Math.sqrt(n0 * n0 + n1 * n1 + n2 * n2) + 1e-12);
      o[k] += n0 * h; o[k + 1] += n1 * h; o[k + 2] += n2 * h; } return o; };
  for (const p of parts) if (p.id < 2) { p.fold = new Float32Array(p.nu * p.nv); const [K, A, from] = p.id ? [24, 0.024, 0.42] : [34, 0.015, 0.04]; for (let j = 0; j < p.nv; j++) for (let i = 0; i < p.nu; i++) { const u = i / (p.nu - 1), v = j / (p.nv - 1), n = noise(u * K + 0.9 * noise(u * 5, v * 2.2 + 3) + p.id * 40, v * 1.5 + 1.7 * noise(u * 4, 7)) * 1.5, amp = A * (0.55 + 0.45 * noise(u * 6 + 9, v * 2)) * mix(p.id ? 0.10 : 0, 1, smooth(from, from + 0.16, v)) * mix(1, 0.75, smooth(0.6, 1, v)); p.fold[j * p.nu + i] = amp * (Math.sqrt(n * n + 0.012) - 0.11); } }
  const still = new Int16Array(W * Hh * 4), loop = new Int16Array(W * loopH * 4 * N), put = (to, at, p, x) => { for (let j = 0; j < p.nv; j++) for (let i = 0; i < p.nu; i++) { const m = (at * W * loopH + (p.y0 + j) * W + p.x0 + i) * 4, k = (j * p.nu + i) * 3; for (let e = 0; e < 3; e++) to[m + e] = Math.round(x[k + e] * 20000); } };
  for (const p of parts) if (!p.cloth) put(still, 0, p, p.x);

  /* fall, hang, then the wind. The end of the loop is worked into its beginning */
  const settle = 110, ramp = 80, frames = N + OVER, every = EVERY, total = settle + ramp + frames * every, moving = parts.filter((p) => p.cloth), kept = moving.map((p) => []);
  for (let s = 0; s < total; s++) {
    const t = (s - settle - ramp) / RATE, blow = s < settle ? 0.14 : mix(0.14, 1, smooth(0, 0.6, (s - settle) / ramp));
    for (const c of cloths) step(c, t + T, blow, s < settle * 0.7 ? 0.98 : 0.997, 1);
    if (s === settle - 1) { for (const p of moving) put(still, 0, p, soften(p)); yield { W, H: Hh, L: loopH, N, T, still, meta, about, index: new Uint16Array(index), coarse: new Uint16Array(coarse), yaw: walk ? 0.45 : 1.15 }; }
    const n = s - settle - ramp; if (n >= 0 && n % every === 0) moving.forEach((p, i) => kept[i].push(soften(p)));
    yield s / total;
  }
  moving.forEach((p, i) => { for (let n = 0; n < N; n++) { let x = kept[i][n]; if (n < OVER) { const y = kept[i][n + N], a = smooth(0, OVER, n); x = x.map((e, k) => mix(y[k], e, a)); } put(loop, n, p, x); } });
  return loop;
}

/* ── drawing ── */
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow; precision highp isampler2DArray; precision highp isampler2D; precision highp usampler2D; precision mediump sampler2DArray;
`;
/* this moment of every piece, turned the way they face, with its normal */
const POSE_F = HEAD + `layout(location = 0) out vec4 o; layout(location = 1) out vec4 o2;
uniform isampler2DArray LOOP; uniform isampler2D STILL; uniform usampler2D META, ABOUT; uniform float AT, WIND, TIME, YAW; uniform int COUNT;
vec3 L(ivec2 c, int n){ return vec3(texelFetch(LOOP, ivec3(c, n), 0).xyz) / 20000.; }
vec3 at(ivec2 c, bool soft, vec4 w, ivec4 n){
  vec3 p = vec3(texelFetch(STILL, c, 0).xyz) / 20000.;
  if (soft) p = mix(p, L(c, n.x) * w.x + L(c, n.y) * w.y + L(c, n.z) * w.z + L(c, n.w) * w.w, WIND);
  /* breath, and weight moving over the feet */
  float y = max(p.y, 0.), b = sin(TIME * 1.35);
  p.z -= .0022 * b * exp(-pow((y - .70) / .10, 2.)); p.y += .0016 * b * smoothstep(.55, .8, y);
  p.x += y * y * (.0065 * sin(TIME * .47) + .0035 * sin(TIME * .83 + 1.) + .004 * WIND * sin(TIME * 1.31 + 2.)); p.z += y * y * (.006 * sin(TIME * .39 + 2.) + .003 * sin(TIME * .91));
  return p;
}
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); uvec4 m = texelFetch(META, c, 0), k = texelFetch(ABOUT, c, 0);
  if (m.z == 0u){ o = vec4(0.); o2 = vec4(0., 1., 0., 0.); return; }
  bool soft = k.x < 3u, closed = k.y == 1u; int N = COUNT;
  float f = fract(AT) , i = floor(AT); int a = int(i); ivec4 n = ivec4((a + N - 1) % N, a % N, (a + 1) % N, (a + 2) % N);
  vec4 w = .5 * vec4(f * (-1. + f * (2. - f)), 2. + f * f * (-5. + 3. * f), f * (1. + f * (4. - 3. * f)), f * f * (f - 1.));
  ivec2 q = ivec2(m.xy), z = ivec2(m.zw) - 1, org = c - q;
  ivec2 l = q - ivec2(1, 0), r = q + ivec2(1, 0), u = q - ivec2(0, 1), d = q + ivec2(0, 1);
  if (closed){ if (l.x < 0) l.x = z.x - 1; if (r.x > z.x) r.x = 1; } else { l.x = max(l.x, 0); r.x = min(r.x, z.x); } u.y = max(u.y, 0); d.y = min(d.y, z.y);
  vec3 p = at(c, soft, w, n), e = at(org + r, soft, w, n) - at(org + l, soft, w, n), g = at(org + d, soft, w, n) - at(org + u, soft, w, n), nn = cross(e, g);
  nn = dot(nn, nn) > 1e-14 ? normalize(nn) : vec3(0., 1., 0.);
  float cy = cos(YAW), sy = sin(YAW); mat3 R = mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy);
  o = vec4(R * p, float(k.x)); o2 = vec4(R * nn, 1.);
}`;
const FULL_V = `#version 300 es
void main(){ gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }`;
/* the same pieces from the sun, or from sixteen places in the sky at once, a square for each */
const FROM_V = HEAD + `uniform sampler2D POS; uniform vec3 DIRS[16]; uniform vec4 BALL; uniform float GRID; uniform int FIRST; flat out float id;
void main(){
  int v = gl_VertexID, W = textureSize(POS, 0).x; vec4 p = texelFetch(POS, ivec2(v % W, v / W), 0); int g = gl_InstanceID + FIRST; vec3 d = DIRS[g]; id = p.w;
  vec3 r = normalize(cross(vec3(0., 1., 1e-3), d)), u = cross(d, r), q = p.xyz - BALL.xyz; vec3 s = vec3(dot(q, r), dot(q, u), -dot(q, d)) / BALL.w;
  s.xy = clamp(s.xy, -.98, .98); vec2 cell = vec2(g % int(GRID), g / int(GRID)); gl_Position = vec4((cell * 2. + 1. + s.xy) / GRID - 1., s.z, 1.);
}`;
const FROM_F = HEAD + `flat in float id; out vec4 o; uniform float HEFT[10]; void main(){ o = vec4(HEFT[int(id)], 0., 0., 1.); }`;
const NOISE = `float hash(vec2 q){ q = fract(q * vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x * q.y); }
float noise(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
`, KIND = `/* how big each piece is, so that its weave is; how light its cloth; how much light comes through one layer */
const vec4 KIND[10] = vec4[10](vec4(3.1, .66, .82, .36), vec4(1.75, .46, 1.12, .32), vec4(.09, .50, 1.5, .62), vec4(.8, .24, .92, .25), vec4(.36, .40, .95, .12), vec4(.22, .16, 1.35, .05), vec4(.2, .1, .95, 0.), vec4(.25, .3, 1., .2), vec4(.36, .15, .8, 0.), vec4(.14, .9, 1.5, .10));
`;
/* the cloth itself, once: which way every crease leans, how light the thread is, where dust stays */
const WEAVE_F = HEAD + NOISE + KIND + `uniform int ID; uniform vec2 SIZE; out vec4 o;
/* gathers run down from where the cloth is drawn in; crumples lie across them; then the thread itself */
float cloth(vec2 q, float v){ int id = ID;
  vec2 b = q + .035 * vec2(noise(q * vec2(5., 7.)), noise(q * 6. + 5.)); float g = noise(vec2(b.x * 21., b.y * 2.6)), g2 = noise(vec2(b.x * 44. + 9., b.y * 5.));
  g = 2. * g - 1.; g = 1.08 - sqrt(g * g + .10); g *= g; float some = .40 + .85 * smoothstep(.30, .75, noise(q * vec2(3.1, 4.3) + 20.)); if (id == 1){ some = .9 + .7 * some; some *= .16 + .84 * smoothstep(.22, .50, v); }
  float c = 2. * noise(mat2(.8, -.6, .6, .8) * b * vec2(14., 27.) + 3.) - 1.; c = 1.1 - sqrt(c * c + .16);
  return id < 4 || id == 9 ? some * (.0110 * g + .0036 * g2 * g2 + .0044 * c * c) + .00042 * noise(q * vec2(150., 60.) + 3.) : .0012 * noise(q * 40.) + .0003 * noise(q * 160.);
}
void main(){
  vec4 kind = KIND[ID]; vec2 uv = gl_FragCoord.xy / SIZE, q = uv * kind.xy; const float e = .0016; float h = cloth(q, uv.y);
  vec2 g = vec2(cloth(q + vec2(e, 0.), uv.y) - h, cloth(q + vec2(0., e), uv.y) - h) / e;
  o = vec4(g * .5 + .5, (.88 + .24 * noise(q * 9.)) * (.93 + .14 * noise(q * vec2(150., 150.))) * .5, noise(q * vec2(16., 7.)));
}`;
const LOOK_V = HEAD + `uniform sampler2D POS, NOR; uniform usampler2D META; uniform vec4 BOX; uniform vec2 PITCH; out vec3 p, n, tu, tv; out vec2 uv; flat out int id; invariant gl_Position;
void main(){
  int v = gl_VertexID, W = textureSize(POS, 0).x; ivec2 c = ivec2(v % W, v / W); vec4 a = texelFetch(POS, c, 0); uvec4 m = texelFetch(META, c, 0);
  p = a.xyz; n = texelFetch(NOR, c, 0).xyz; id = int(a.w); uv = vec2(m.xy) / vec2(m.zw - 1u);
  ivec2 q = ivec2(m.xy), z = ivec2(m.zw) - 1, l = max(q - 1, 0), r = min(q + 1, z), org = c - q;
  tu = (texelFetch(POS, org + ivec2(r.x, q.y), 0).xyz - texelFetch(POS, org + ivec2(l.x, q.y), 0).xyz) * float(z.x) / float(r.x - l.x); tv = (texelFetch(POS, org + ivec2(q.x, r.y), 0).xyz - texelFetch(POS, org + ivec2(q.x, l.y), 0).xyz) * float(z.y) / float(r.y - l.y);
  vec2 s = vec2(p.x, p.y * PITCH.x + p.z * PITCH.y); float d = p.z * PITCH.x - p.y * PITCH.y;
  gl_Position = vec4((s - BOX.xy) / (BOX.zw - BOX.xy) * 2. - 1., d * .6, 1.);
}`;
const BARE_V = HEAD + `uniform sampler2D POS; uniform vec4 BOX; uniform vec2 PITCH; invariant gl_Position;
void main(){ int v = gl_VertexID, W = textureSize(POS, 0).x; ivec2 c = ivec2(v % W, v / W); vec4 a = texelFetch(POS, c, 0); vec3 p = a.xyz;
  vec2 s = vec2(p.x, p.y * PITCH.x + p.z * PITCH.y); float d = p.z * PITCH.x - p.y * PITCH.y;
  gl_Position = vec4((s - BOX.xy) / (BOX.zw - BOX.xy) * 2. - 1., d * .6, 1.);
}`, BARE_F = `#version 300 es
precision mediump float; out vec4 o; void main(){ o = vec4(0.); }`;
const LOOK_F = HEAD + `in vec3 p, n, tu, tv; in vec2 uv; flat in int id; out vec4 o;
uniform sampler2DShadow SUNMAP, SKYMAP; uniform mediump sampler2DArray WEAVE; uniform sampler2D THICK; uniform vec3 SUN, DIRS[16]; uniform vec4 BALL; uniform vec2 PITCH; uniform float TIME, WIND, PX, YAW;
${NOISE}vec3 from(vec3 d, vec3 q){ vec3 r = normalize(cross(vec3(0., 1., 1e-3), d)), u = cross(d, r); q -= BALL.xyz; return vec3(dot(q, r), dot(q, u), -dot(q, d)) / BALL.w * .5 + .5; }
${KIND}void main(){
  vec4 kind = KIND[id]; vec3 V = vec3(0., PITCH.y, -PITCH.x), N = normalize(n);
  float lie = dot(N, V); if (lie < 0.){ N = -N; lie = -lie; }
  /* creases too small for the sheet */
  vec4 weave = texture(WEAVE, vec3(uv, float(id))); vec2 lean = (weave.xy * 2. - 1.) * kind.xy; vec3 B = N;
  { vec3 g = tu * lean.x / max(dot(tu, tu), 1e-5) + tv * lean.y / max(dot(tv, tv), 1e-5); float s = length(g); B = normalize(N - g * min(1., .85 / max(s, 1e-4))); }
  /* the ground stands a little up the boots */
  float a = 1.;
  if (p.y < .09){
    float sand = -.004 + .010 * noise(p.xz * 19. + 3.) + .006 * noise(p.xz * 47.); a = smoothstep(-.002, .004, p.y - sand);
    /* and runs past them */
    float run = noise(vec2(p.x * 7. - TIME * 5., p.y * 46. + 2. * noise(vec2(p.x * 5. - TIME * 3., 4.)))); a *= 1. - clamp(WIND, 0., 1.) * .7 * smoothstep(.50, .80, run) * exp(-max(p.y, 0.) / .016);
  }
  if (a < .004) discard;
  /* sun */
  float nl = dot(B, SUN), ng = dot(N, SUN); vec3 s = from(SUN, p + N * .008 + SUN * .005); float lit = 0., deep = 0., w = .0085 / BALL.w * .5, ang = 6.2832 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); mat2 R = mat2(cos(ang), sin(ang), -sin(ang), cos(ang));
  for (int i = 0; i < 8; i++){ float f = (float(i) + .5) / 8., t = 2.39996 * float(i); vec2 e = R * vec2(cos(t), sin(t)) * sqrt(f) * w; lit += textureLod(SUNMAP, vec3(s.xy + e * 1.4, s.z), 0.); if ((i & 1) == 0) deep += textureLod(THICK, s.xy + e, 0.).r; }
  lit /= 8.; deep /= 4.;
  float day = max(0., (nl + .16) / 1.16) * smoothstep(-.16, .12, ng) * lit;
  /* sky, and the light the ground throws up */
  float open = 0., sum = 0., low = 0., ls = 0.;
  for (int i = 0; i < 16; i++){ vec3 d = DIRS[i]; vec3 c = from(d, p + N * .010 + d * .004); c.xy = (clamp(c.xy, .01, .99) + vec2(i % 4, i / 4)) / 4.; float v = textureLod(SKYMAP, c, 0.), k = max(0., dot(B, d) + .18), f = max(0., .3 - d.y) * max(0., dot(B.xz, d.xz) + .4); open += v * k; sum += max(0., d.y + .18); low += v * f; ls += f; }
  float sky = open / sum, under = low / max(ls, .001) * (.5 - .5 * B.y) * smoothstep(-.02, .25, p.y + .2);
  /* what comes through: only cloth lets it, and every layer takes most of it */
  vec3 D = -V; float ahead = max(dot(D, SUN), 0.), own = kind.w, inner = max(0., deep - 1.);
  if (id == 1) own *= mix(.12, 1., smoothstep(.40, .62, uv.y)); float through = own * exp(-1.15 * inner) * smoothstep(.05, .75, -ng) * (.35 + .65 * ahead);
  /* loose fibre along the edges */
  float fuzz = pow(1. - lie, 2.6), rim = lit * (fuzz * .10 + (fuzz * 2.2 + 7. * pow(1. - lie, 9.)) * ahead * ahead) * smoothstep(-.75, .1, ng);
  /* dust: the cloak is paler where it has dragged through sand, worn along folds and hems */
  float tone = kind.z * weave.z * 2., dust = smoothstep(.42, .05, p.y) * (.55 + .5 * weave.w) + .22 * smoothstep(.55, .95, B.y);
  if (id < 4){ float e = min(min(uv.x, 1. - uv.x) * kind.x, (1. - uv.y) * kind.y); tone *= mix(.80, 1., smoothstep(.004, .008, abs(e - .011))) * mix(1.22, 1., smoothstep(.0, .008, e)); }
  if (id == 6) tone *= mix(.5, 1., smoothstep(-.75, -.2, N.y)) * mix(.75, 1., smoothstep(.008, .022, p.y));
  tone *= 1. + .75 * dust;
  o = vec4(vec3(day + .055 * under * max(SUN.y, .08) * 2., sky * .94 + .10 * under, through * (.7 + .3 * tone) / max(tone, .4) + rim * .55) * vec3(tone), 1.) * a;
}`;

/* for the scene's own shader. p: figure heights from the point between the feet. Gives (sun, sky, glow, coverage); the first
   three are already divided by the coverage. The last argument is how wide a spot to average, in the same heights */
export const FIGURE_GLSL = `
vec4 figureAt(sampler2D T, vec4 box, vec2 p, float wide){
  vec2 q = (p - box.xy) / (box.zw - box.xy); if (any(lessThan(q, vec2(0.))) || any(greaterThan(q, vec2(1.)))) return vec4(0.);
  vec4 c = textureLod(T, q, max(0., log2(max(wide * float(textureSize(T, 0).y) / (box.w - box.y), 1.)))); return vec4(c.rgb / max(c.a, 1e-4), c.a);
}
vec4 figureAt(sampler2D T, vec4 box, vec2 p){ return figureAt(T, box, p, max(length(dFdx(p)), length(dFdy(p)))); }
/* what is left of the sun (x) and of the sky (y) at a place p near them, on the ground or in the air; M and S from draw() */
vec2 figureShade(sampler2D S, mat4 M, vec3 p, float soft){
  vec3 q = (M * vec4(p, 1.)).xyz; float d = 0.; vec2 e = vec2(soft, soft * .6);
  if (all(greaterThan(q.xy, vec2(.01))) && all(lessThan(q.xy, vec2(.99)))) for (int i = 0; i < 9; i++){ float t = 2.39996 * float(i); d += 1. - exp(-1.1 * textureLod(S, q.xy + vec2(cos(t), sin(t)) * sqrt(float(i) / 9.) * soft, 0.).r); }
  float r = length(p.xz * vec2(1., .8)), h = max(p.y, 0.);
  return vec2(1. - d / 9., 1. - .55 * exp(-r * r / .030 - h * 6.) - .22 * exp(-r * r / .16 - h * 3.));
}`;

/* the cloth is worked out in a worker; where there is none, a little at a time here. again: somebody else will wear the same later */
const worn = {};
function cloth(set, again, get) {
  const id = set.pose + (set.fine || 1), w = worn[id]; if (w) { delete worn[id]; w.has.forEach(get); w.ask.push(get); return; }
  const { has, ask } = { has: [], ask: [get] }, give = (v) => { if (again) has.push(v); ask.forEach((f) => f(v)); }; if (again) worn[id] = { has, ask };
  const here = () => { has.length = 0; const g = bake(set), slice = () => { const t = performance.now(); let r; do { r = g.next(); if (r.value && r.value.still) give(r.value); } while (!r.done && performance.now() - t < 6); r.done ? give(r.value) : setTimeout(slice, 8); }; slice(); };
  try { const url = URL.createObjectURL(new Blob([`onmessage=(e)=>{const g=(${bake.toString()})(e.data);let r;do{r=g.next();if(r.value&&r.value.still)postMessage(r.value)}while(!r.done);postMessage(r.value,[r.value.buffer])}`], { type: "text/javascript" }));
    const worker = new Worker(url); worker.onmessage = (e) => { give(e.data); if (!e.data.still) { worker.terminate(); URL.revokeObjectURL(url); } }; worker.onerror = (e) => { e.preventDefault && e.preventDefault(); here(); }; worker.postMessage(set);
  } catch { here(); }
}

/* figure(gl, { pose: "walk" | "stand" }).draw({ px, time, wind, yaw, pitch, sun, quality }) gives { tex, box, shade: { tex, m } }:
   tex holds sun, sky, glow and coverage, multiplied by the coverage; shade is for figureShade above. draw() gives null until ready(). yaw 0 walks straight away from the viewer, more turns to the right. ready() is true as soon as the cloth hangs,
   ready(true) when the wind is in it: a single still frame should wait for that one */
export function figure(gl, opt = {}) {
  const F16 = [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const program = (v, f) => { const p = gl.createProgram(), a = shader(gl.VERTEX_SHADER, v), b = shader(gl.FRAGMENT_SHADER, f); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); return { p, a, b, u: null }; };
  const P = { pose: program(FULL_V, POSE_F), from: program(FROM_V, FROM_F), bare: program(BARE_V, BARE_F), weave: program(FULL_V, WEAVE_F), look: program(LOOK_V, LOOK_F) }, par = gl.getExtension("KHR_parallel_shader_compile"), mine = [];
  let sheet = null, linked = false, dead = false, vao, ibo, posed, sunT, skyT, out = null, phase = 0, then = null, faced = null, part = 0, tex = {};

  let loop = null, sent = 0, air = 0;
  cloth({ pose: opt.pose || "walk", fine: opt.fine }, opt.again, (v) => { if (dead) return; if (v.still) sheet = { ...v }; else loop = v; });

  const texture = (target, i, w, h, fmt, type, data, filter = gl.NEAREST, d) => { const t = gl.createTexture(); gl.bindTexture(target, t); if (d) gl.texImage3D(target, 0, i, w, h, d, 0, fmt, type, data); else gl.texImage2D(target, 0, i, w, h, 0, fmt, type, data);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? filter : gl.LINEAR); gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const frame = (colors, depth) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); colors.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); gl.drawBuffers(colors.length ? colors.map((_, i) => gl.COLOR_ATTACHMENT0 + i) : [gl.NONE]); return f; };
  const depthMap = (n) => { const t = texture(gl.TEXTURE_2D, gl.DEPTH_COMPONENT16, n, n, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT, null, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); return t; };
  const DIRS = new Float32Array(48); for (let i = 0; i < 16; i++) { const y = 0.06 + 0.90 * ((i + 0.5) / 16), a = i * 2.39996, r = Math.sqrt(1 - y * y); DIRS.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3); }
  const HEFT = new Float32Array([1, 0.85, 0.55, 1.1, 1.6, 3, 9, 1.4, 9, 2.2]), BALL = [0.05, 0.49, 0, 0.74], BOX = [-0.46, -0.05, 0.74, 1.07], SUN = 512, SKY = 512;

  function link() {
    for (const o of Object.values(P)) { if (!gl.getProgramParameter(o.p, gl.LINK_STATUS) && !gl.isContextLost()) { console.error(gl.getShaderInfoLog(o.a), gl.getShaderInfoLog(o.b), gl.getProgramInfoLog(o.p)); } o.u = {}; for (let i = 0; i < gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(o.p, i).name.replace("[0]", ""); o.u[n] = gl.getUniformLocation(o.p, n); } }
  }
  function build() {
    const s = sheet; for (const [k, v] of [[gl.UNPACK_ALIGNMENT, 1], [gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false]]) gl.pixelStorei(k, v);
    gl.activeTexture(gl.TEXTURE0); vao = gl.createVertexArray(); gl.bindVertexArray(vao); ibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo); const all = new Uint16Array(s.index.length + s.coarse.length); all.set(s.index); all.set(s.coarse, s.index.length); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, all, gl.STATIC_DRAW);
    tex.loop = texture(gl.TEXTURE_2D_ARRAY, gl.RGBA16I, s.W, s.L, gl.RGBA_INTEGER, gl.SHORT, null, gl.NEAREST, s.N); tex.still = texture(gl.TEXTURE_2D, gl.RGBA16I, s.W, s.H, gl.RGBA_INTEGER, gl.SHORT, s.still);
    tex.meta = texture(gl.TEXTURE_2D, gl.RGBA8UI, s.W, s.H, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, s.meta); tex.about = texture(gl.TEXTURE_2D, gl.RGBA8UI, s.W, s.H, gl.RGBA_INTEGER, gl.UNSIGNED_BYTE, s.about);
    tex.pos = gl.getExtension("EXT_color_buffer_float") ? texture(gl.TEXTURE_2D, gl.RGBA32F, s.W, s.H, gl.RGBA, gl.FLOAT, null) : texture(gl.TEXTURE_2D, F16[0], s.W, s.H, F16[1], F16[2], null); tex.nor = texture(gl.TEXTURE_2D, F16[0], s.W, s.H, F16[1], F16[2], null); posed = frame([tex.pos, tex.nor]);
    tex.sun = depthMap(SUN); tex.thick = texture(gl.TEXTURE_2D, gl.R16F, SUN, SUN, gl.RED, gl.HALF_FLOAT, null, gl.LINEAR); sunT = { d: frame([], tex.sun), c: frame([tex.thick]) }; tex.sky = depthMap(SKY); skyT = frame([], tex.sky);
    const w = 1024, h = 256; tex.weave = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex.weave); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 9, gl.RGBA8, w, h, 10); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const any = gl.getExtension("EXT_texture_filter_anisotropic"); if (any) gl.texParameteri(gl.TEXTURE_2D_ARRAY, any.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    const f = gl.createFramebuffer(), u = P.weave.u; gl.useProgram(P.weave.p); gl.uniform2f(u.SIZE, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); for (let i = 0; i < 10; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex.weave, 0, i); gl.uniform1i(u.ID, i); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.deleteFramebuffer(f); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    s.count = s.index.length; s.few = s.coarse.length; s.still = s.meta = s.about = s.index = s.coarse = null;
  }
  /* the wind arrives later than the cloth, and is taken in a few moments at a time */
  function more(all) {
    const s = sheet, n = all ? s.N - sent : Math.min(10, s.N - sent), one = s.W * s.L * 4; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex.loop);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, sent, s.W, s.L, n, gl.RGBA_INTEGER, gl.SHORT, loop, sent * one); sent += n; if (sent === s.N) loop = null;
  }
  const drop = () => { if (out) { gl.deleteTexture(out.t); gl.deleteFramebuffer(out.f); gl.deleteFramebuffer(out.m); gl.deleteRenderbuffer(out.c); gl.deleteRenderbuffer(out.d); out = null; } };
  /* the picture itself: larger than it will be seen, and only made anew when it is clearly the wrong size */
  function target(px, quality) {
    const want = px * (BOX[3] - BOX[1]) * (px < 70 ? 3 : px < 160 ? 2 : px < 340 ? 1.45 : 1.15) * quality, steps = [96, 136, 192, 272, 384, 544, 768, 960]; if (out && want <= out.h * 1.06 && want > out.h * 0.60) return out;
    const h = steps.find((s) => s >= want) || 960, w = Math.round(h * (BOX[2] - BOX[0]) / (BOX[3] - BOX[1])); if (out && out.h === h) return out; drop();
    const t = texture(gl.TEXTURE_2D, F16[0], w, h, F16[1], F16[2], null, gl.LINEAR_MIPMAP_LINEAR), f = frame([t]), m = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(), most = gl.getInternalformatParameter(gl.RENDERBUFFER, F16[0], gl.SAMPLES), n = most && most.length ? Math.min(4, most[0]) : 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, m); gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, F16[0], w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); return out = { t, f, m, c, d, w, h };
  }
  /* the scenes set all they use themselves before every pass, so only this has to be put back. Nothing is asked of the graphics
     card: each question would stop the page until the card has done everything it was given before */
  const CAPS = ["BLEND", "SCISSOR_TEST", "DEPTH_TEST", "CULL_FACE", "STENCIL_TEST", "POLYGON_OFFSET_FILL"].map((n) => gl[n]);
  const save = () => gl.getParameter(gl.VERTEX_ARRAY_BINDING);      // the browser knows this one itself
  function restore(vao) { gl.bindVertexArray(vao); CAPS.forEach((c) => gl.disable(c)); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.activeTexture(gl.TEXTURE0); }
  const bind = (u, list) => list.forEach(([n, t, k = gl.TEXTURE_2D], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(k, t); gl.uniform1i(u[n], i); });
  /* true when there is something to draw; ready(true): when the wind is in it too */
  function ready(whole) {
    if (dead || !sheet || (whole && !loop && sent < sheet.N)) return false;
    if (!linked) { if (par && !Object.values(P).every((o) => gl.getProgramParameter(o.p, par.COMPLETION_STATUS_KHR))) return false; linked = true; link(); }
    return true;
  }
  const shade = new Float32Array(16);

  return {
    ready,
    draw({ px = 100, time = 0, wind = 0.5, yaw, pitch = 0.02, sun = [-0.6, 0.5, 0.3], quality = 1 } = {}) {
      if (!ready()) return null; const was = save(); CAPS.forEach((c) => gl.disable(c)); gl.colorMask(true, true, true, true); if (!vao) build(); const s = sheet, o = target(px, quality); if (yaw === undefined) yaw = s.yaw;
      /* the wind sets how fast the loop runs; a jump of the clock lands on the same moment every time */
      const rate = 0.55 + 0.75 * wind, dt = then === null ? 9 : time - then; phase = dt < 0 || dt > 0.5 ? time * rate : phase + dt * rate; then = time;
      const l = Math.hypot(...sun) || 1, S = sun.map((x) => x / l), even = dt > 0 && dt < 0.5, Pi = [Math.cos(pitch), Math.sin(pitch)];
      if (loop) more(!even); air = sent < s.N ? 0 : even ? Math.min(1, air + dt / 2.2) : 1; const blow = Math.min(1.25, 0.25 + 1.35 * wind) * air * air * (3 - 2 * air);
      /* small, half the points will do */
      const [many, at] = px < 130 ? [s.few, s.count * 2] : [s.count, 0];
      gl.bindVertexArray(vao);
      let u = P.pose.u; gl.useProgram(P.pose.p); bind(u, [["LOOP", tex.loop, gl.TEXTURE_2D_ARRAY], ["STILL", tex.still], ["META", tex.meta], ["ABOUT", tex.about]]); gl.uniform1f(u.AT, ((phase / s.T % 1) + 1) % 1 * s.N); gl.uniform1i(u.COUNT, s.N); gl.uniform1f(u.WIND, blow); gl.uniform1f(u.TIME, time); gl.uniform1f(u.YAW, yaw);
      gl.bindFramebuffer(gl.FRAMEBUFFER, posed); gl.viewport(0, 0, s.W, s.H); gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clearDepth(1); gl.clearColor(0, 0, 0, 0);
      u = P.from.u; gl.useProgram(P.from.p); bind(u, [["POS", tex.pos]]); gl.uniform4fv(u.BALL, BALL); gl.uniform1fv(u.HEFT, HEFT);
      gl.uniform3fv(u.DIRS, DIRS); gl.uniform1f(u.GRID, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, skyT); gl.viewport(0, 0, SKY, SKY); { const all = dt <= 0 || dt > 0.1 || yaw !== faced; faced = yaw; part = (part + 1) % 4; if (!all) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, part * SKY / 4, SKY, SKY / 4); } gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniform1i(u.FIRST, all ? 0 : part * 4); gl.drawElementsInstanced(gl.TRIANGLES, s.few, gl.UNSIGNED_SHORT, s.count * 2, all ? 16 : 4); gl.disable(gl.SCISSOR_TEST); gl.uniform1i(u.FIRST, 0); }
      gl.uniform3fv(u.DIRS, S); gl.uniform1f(u.GRID, 1); gl.bindFramebuffer(gl.FRAMEBUFFER, sunT.d); gl.viewport(0, 0, SUN, SUN); gl.clear(gl.DEPTH_BUFFER_BIT);  gl.drawElementsInstanced(gl.TRIANGLES, many, gl.UNSIGNED_SHORT, at, 1);
      gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE); gl.bindFramebuffer(gl.FRAMEBUFFER, sunT.c); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawElementsInstanced(gl.TRIANGLES, many, gl.UNSIGNED_SHORT, at, 1);
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);

      gl.bindFramebuffer(gl.FRAMEBUFFER, o.m); gl.viewport(0, 0, o.w, o.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); u = P.bare.u; gl.useProgram(P.bare.p); bind(u, [["POS", tex.pos]]); gl.uniform4fv(u.BOX, BOX); gl.uniform2fv(u.PITCH, Pi); gl.drawElements(gl.TRIANGLES, many, gl.UNSIGNED_SHORT, at);
      u = P.look.u; gl.useProgram(P.look.p); bind(u, [["POS", tex.pos], ["NOR", tex.nor], ["META", tex.meta], ["SUNMAP", tex.sun], ["SKYMAP", tex.sky], ["THICK", tex.thick], ["WEAVE", tex.weave, gl.TEXTURE_2D_ARRAY]]);
      gl.uniform4fv(u.BOX, BOX); gl.uniform2fv(u.PITCH, Pi); gl.uniform3fv(u.SUN, S); gl.uniform3fv(u.DIRS, DIRS); gl.uniform4fv(u.BALL, BALL); gl.uniform1f(u.TIME, time % 100); gl.uniform1f(u.WIND, wind); gl.uniform1f(u.PX, px); gl.uniform1f(u.YAW, yaw);
      gl.depthMask(false); gl.drawElements(gl.TRIANGLES, many, gl.UNSIGNED_SHORT, at); gl.depthMask(true);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, o.m); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, o.f); gl.blitFramebuffer(0, 0, o.w, o.h, 0, 0, o.w, o.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, o.m); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.t); gl.generateMipmap(gl.TEXTURE_2D);
      restore(was);
      /* from a place near them to the sun's map */
      { const c = [S[2] - 1e-3 * S[1], 1e-3 * S[0], -S[0]], n = Math.hypot(...c), r = c.map((x) => x / n), v = [S[1] * r[2] - S[2] * r[1], S[2] * r[0] - S[0] * r[2], S[0] * r[1] - S[1] * r[0]]; [r, v, S.map((x) => -x)].forEach((a, i) => { const k = 0.5 / BALL[3]; for (let j = 0; j < 3; j++) shade[j * 4 + i] = a[j] * k; shade[12 + i] = 0.5 - (a[0] * BALL[0] + a[1] * BALL[1] + a[2] * BALL[2]) * k; }); shade[15] = 1; }
      return { tex: o.t, box: BOX, w: o.w, h: o.h, shade: { tex: tex.thick, m: shade } };
    },
    free() { dead = true; drop(); Object.values(tex).forEach((t) => gl.deleteTexture(t)); [posed, skyT, sunT && sunT.d, sunT && sunT.c].forEach((f) => f && gl.deleteFramebuffer(f)); if (vao) { gl.deleteVertexArray(vao); gl.deleteBuffer(ibo); } for (const o of Object.values(P)) { gl.deleteProgram(o.p); gl.deleteShader(o.a); gl.deleteShader(o.b); } tex = {}; },
  };
}
