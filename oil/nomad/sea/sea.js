/* Where the page ends: dunes to the horizon that roll like a slow sea. Nothing is remembered from frame to frame. The
   heights are worked out into a small map, a net of triangles is laid over it, and the fine things (ripples, light on the
   crests, sand running over the ground) are painted on the net. The pointer is a gust: sand rises where it goes. */
import { key, warm } from "../ridge/sand.js";
import { pacer, within } from "../pace.js";

const NX = 420, NZ = 380, TRAIL = 10;
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec2 R; uniform float T, K, EXPO, WIND, EDGE; uniform vec4 CAM;   // CAM: focal length in heights, horizon from below, eye above the sand, where the building is
uniform vec3 SUN, SUNC, SKYC, HAZE, AWAY, GLOW, TOP, SANDC, BELOW; uniform sampler2D NOISE, FIELD; uniform vec4 GUSTS[${TRAIL}];
const float NX = ${NX}., NZ = ${NZ}., NEAR = 7., FAR = 1500.;
float dither(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float smoke(vec2 p){ return textureLod(NOISE, p / 256., 0.).r; }
float cloud(vec2 p){ return .5 * smoke(p) + .27 * smoke(p * 2.1 + 31.) + .15 * smoke(p * 4.3 + 77.) + .08 * smoke(p * 8.9 + 13.); }
/* one dune after another: up a long back, over a worn edge, down the short side */
float dune(float u, float c){ u = fract(u); float h; if (u < c){ float s = u / c; h = mix(s * s * (3. - 2. * s), s, .35); } else h = pow(1. - (u - c) / (1. - c), 1.25); h = 1. - h; return 1. - sqrt(h * h + .0005); }
float sand(vec2 p){
  vec2 a = p + 40. * (vec2(noise(p / 61. + vec2(T * .012, 0.)), noise(p / 57. + vec2(7., T * .014))) - .5), b = p + 17. * (vec2(noise(p / 25. + vec2(3., -T * .022)), noise(p / 28. + vec2(T * .020, 5.))) - .5);
  float h = dune(dot(a, vec2(.17, .98)) / 52. + T * .0150, .27) * 5.6 * (.22 + 1.10 * noise(p / 92. + vec2(11., T * .008)));
  h += dune(dot(b, vec2(-.36, .93)) / 23. + T * .024, .28) * 2.5 * (.10 + 1.25 * noise(p / 38. + vec2(T * .014, 23.)));
  h += dune(dot(b, vec2(.46, .89)) / 10.5 + T * .037, .30) * .85 * noise(p / 15. + vec2(T * .02, 41.));
  return h * mix(.45, 1., smoothstep(8., 55., p.y));
}
/* where a place of the map lies: rows close together near us, columns spread like the view */
float deep(float t){ return NEAR * pow(FAR / NEAR, t); }
float rows(float z){ return log(z / NEAR) / log(FAR / NEAR); }
float spread(float z){ return 1.10 * z * R.x / R.y / CAM.x * .5 + 6.; }
vec4 field(vec2 p){ float t = rows(max(p.y, NEAR)); return textureLod(FIELD, vec2((p.x / spread(p.y) * .5 + .5) * (NX - 1.) / NX + .5 / NX, t * (NZ - 1.) / NZ + .5 / NZ), 0.); }
vec4 place(vec3 p){ vec2 s = vec2(p.x / p.z * CAM.x * R.y / R.x * 2., ((p.y - CAM.z) / p.z * CAM.x + CAM.y) * 2. - 1.); return vec4(s * p.z, (1. - 2. * NEAR * .5 / p.z) * p.z, p.z); }
vec3 look(vec2 uv){ return normalize(vec3((uv.x - .5) * R.x / R.y, uv.y - CAM.y, CAM.x)); }
float phase(float c, float g){ return (1. - g * g) / pow(max(1. + g * g - 2. * g * c, .0004), 1.5); }
vec3 air(vec3 D){ float c = dot(D, SUN), up = max(D.y, 0.), off = 1. - exp(-max(0., acos(clamp(c, -1., 1.)) - .06) * 2.6);
  vec3 base = mix(mix(HAZE, AWAY, off), TOP, 1. - exp(-up * 4.2)); return base * mix(1., .74, K) + GLOW * (mix(.055 * phase(c, .72), .0135 * phase(c, .82), K) + .008 * phase(c, .94)) + mix(HAZE, GLOW, .42) * .42 * K * exp(-abs(D.y) * 13.); }
/* the gust the pointer leaves behind it */
float gust(vec2 p){ float g = 0.; for (int i = 0; i < ${TRAIL}; i++){ vec4 q = GUSTS[i]; if (q.w < .01) continue; float r = 2.2 + q.y * .085; vec2 d = (p - q.xy - vec2(q.z, 0.)) / vec2(r * 1.7, r * 1.5); g += q.w * exp(-dot(d, d)); } return min(g, 1.6); }
vec3 film(vec3 x){ x *= EXPO; vec3 a = x * (2.35 * x + .06), b = x * (2.05 * x + .74) + .12; return clamp(a / b, 0., 1.); }
vec3 print(vec3 c, vec2 px){
  const vec3 W = vec3(.3, .55, .15); float l = max(dot(c, W), 1e-4); vec3 f1 = film(c), f2 = c / l * film(vec3(l)); c = mix(f1, min(f2, vec3(1.)), mix(.15, .50, K));
  vec2 v = px / R - .5; c *= 1. - dot(v, v) * mix(.24, .50, K); c = pow(c, vec3(1. / 2.2)); c = mix(vec3(dot(c, W)), c, .92);
  float g = dither(px + floor(T * 24.) * 17.3) + dither(px.yx + 411. + floor(T * 24.) * 9.1) - 1.; return c + g * mix(.030, .026, K) * (1. - .55 * dot(c, W));
}
`;
const FULL = `#version 300 es
void main(){ gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., .99999, 1.); }`;
/* the map: height, how much of the sun gets there, how close to a crest */
const MAP = HEAD + `out vec4 o; void main(){
  vec2 q = (gl_FragCoord.xy - .5) / (vec2(NX, NZ) - 1.); float z = deep(q.y); vec2 p = vec2((q.x * 2. - 1.) * spread(z), z); float h = sand(p), lit = 1., s = .5 + .004 * z;
  for (int i = 0; i < 9; i++){ vec3 a = vec3(p.x, h + .05 + .002 * z, p.y) + SUN * s; lit = min(lit, .5 + (a.y - sand(a.xz)) / (.10 + .035 * s)); if (lit < 0. || a.y > 12.) break; s *= 1.72; }
  float d = 1.6 + .012 * z; o = vec4(h, clamp(lit, 0., 1.), clamp((h - .5 * (sand(p + vec2(d * .3, d)) + sand(p - vec2(d * .3, d)))) / (.17 * d), 0., 1.), 1.); }`;
const NET = HEAD + `out vec3 at; out vec2 how; void main(){
  ivec2 n = ivec2(gl_VertexID >> 1, gl_InstanceID + (gl_VertexID & 1)); vec4 f = texelFetch(FIELD, n, 0); vec2 q = vec2(n) / (vec2(NX, NZ) - 1.); float z = deep(q.y);
  at = vec3((q.x * 2. - 1.) * spread(z), f.x, z); how = f.yz; gl_Position = place(at); }`;
const SAND = HEAD + `in vec3 at; in vec2 how; out vec4 o;
float skin(vec2 p){ vec2 q = p + .55 * (vec2(noise(p * .9), noise(p * .8 + 9.)) - .5) + 2.2 * (noise(p * .11) - .5); float x = q.x * 1.6 + q.y * 4.6 - T * .5, r = .5 + .5 * sin(x + .9 * sin(x * .5 + q.x) + .45 * sin(x + .6)); return pow(r, 1.45) * .060 * (.25 + .9 * smoothstep(.2, .65, noise(p * .17 + 2.))) + .03 * noise(p * 4.1); }
void main(){
  vec2 p = at.xz; float t = length(at - vec3(0., CAM.z, 0.)), e = .05 + .0016 * t, h = sand(p); vec3 D = (at - vec3(0., CAM.z, 0.)) / t;
  vec2 g = vec2(sand(p + vec2(e, 0.)) - h, sand(p + vec2(0., e)) - h) / e; float fine = 1. - smoothstep(14., 74., t);
  if (fine > 0.){ float f = .02 + .0009 * t, s = skin(p); g += vec2(skin(p + vec2(f, 0.)) - s, skin(p + vec2(0., f)) - s) / f * fine * (1. - .7 * smoothstep(.35, .6, length(g))); }
  vec3 n = normalize(vec3(-g.x, 1., -g.y)); float nl = dot(n, SUN), diff = max(0., mix(nl, sqrt(max(nl, 0.)), .22)), lit = how.x, high = smoothstep(-.5, 6., h);
  float rim = pow(1. - max(dot(n, -D), 0.), 4.) * pow(max(dot(D, SUN), 0.), 2.);
  vec2 cell = floor(gl_FragCoord.xy / mix(2., 1., smoothstep(24., 70., t))); float gr = dither(cell + 401.) - .5, tilt = dither(cell + 907.) + dither(cell.yx + 211.) - 1.;
  float direct = lit * (diff + rim * 1.1 * K) * max(0., 1. + tilt * mix(.6, .25, smoothstep(.05, .7, diff)));
  vec3 alb = SANDC * (.86 + .28 * smoke(p * .9)) * (1. + .30 * gr) * mix(.74, 1.10, high);
  vec3 L = SUNC * direct + SKYC * (.35 + .65 * high) * (.5 + .5 * n.y) + SUNC * SANDC * mix(.080, .012, K) * (1. - smoothstep(0., .5, direct)) + GLOW * .16 * max(0., dot(n, normalize(vec3(SUN.x, .30, SUN.z)))) * high;
  vec3 c = alb * L;
  /* sand running low over the ground and off the crests, in gusts; in front of the light it glows */
  float G = gust(p), wob = 1.25 * cloud(vec2(p.x * .5 - T * 3.2, p.y * .9)), run = cloud(vec2(p.x * .85 - T * 10., (p.y + wob) * 10.)) * .56 + .44 * smoke(vec2(p.x * 3.6 - T * 46., (p.y + wob) * 40.));
  float where_ = smoothstep(.44, .70, cloud(vec2(p.x * .30 - T * 2.0, p.y * .30 + 40.))) * .55 * WIND + G * 1.2 + .95 * how.y * WIND;
  run = smoothstep(.36 - .10 * min(G, 1.), .86, run) * where_; float ph = phase(dot(D, SUN), .55);
  c = mix(c, SANDC * 1.25 * (SUNC * max(lit, .25 * K) * (.40 + .13 * ph * K) + SKYC * 1.1), min(.82, run * .85));
  float dens = mix(.0026, .0034, K); c = mix(c, air(normalize(vec3(D.x, max(D.y, .004), D.z))), 1. - exp(-pow(t * dens * (.55 + .45 * exp(-max(h, 0.) / 3.)), 1.25)));
  o = vec4(print(c, gl_FragCoord.xy), 1.);
}`;
const SKY = HEAD + `out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy / R; vec3 D = look(uv), c = air(D);
  float night = smoothstep(.70, 1., K), A = R.x / R.y;
  /* stars, where the haze lets them through */
  if (night > 0.){ vec2 q = vec2(uv.x * A, uv.y) * 24., id = floor(q); float r = hash(id + 3.7); if (r > .40){ vec2 at = (vec2(hash(id + 11.), hash(id + 29.)) - .5) * .86 + .5; float big = pow(hash(id + 51.), 5.), d = length((q - id - at) * R.y / 24.);
      c += vec3(.80, .86, 1.) * night * mix(.075, .62, big) * smoothstep(1.5 + big, .3, d * 1440. / max(R.y, 1100.)) * (.72 + .28 * sin(T * (.7 + 2. * r) + r * 90.)) * smoothstep(.02, .26, uv.y - CAM.y) * (1. - .85 * smoothstep(.75, 1., dot(D, SUN))); } }
  /* the building, a long way behind now */
  vec2 h = vec2((uv.x - CAM.w) * A, uv.y - CAM.y + .006) / .000172; h.x -= 0.; float px = 1. / (R.y * .000172);
  float d = max(h.y - 500., max(dot(h - vec2(-540., 0.), normalize(vec2(-500., 330.))), dot(h - vec2(150., 0.), normalize(vec2(500., 40.))))), hole = max(abs(h.x) - 9., h.y - 330.);
  float solid = smoothstep(px * .7, -px * .7, max(d, -hole)); c = mix(c, c * mix(.79, .30, K) + air(vec3(D.x, 0., D.z)) * mix(.06, .14, K), solid);
  c += SUNC * K * (smoothstep(px, -px, hole) * 2.2 * smoothstep(330., 90., h.y + 60.) + .16 * exp(-length((h - vec2(0., 120.)) * vec2(1., .55)) / 90.));
  c = print(c, gl_FragCoord.xy);
  /* the page above comes apart into grains, which the wind takes along */
  if (EDGE > 0.){ float y = (1. - uv.y) * R.y / EDGE; vec2 cell = floor(gl_FragCoord.xy); float sp = 40. + 120. * hash(vec2(floor(cell.y / 2.), 7.)); cell.x = floor((cell.x - floor(T * sp)) / 2.);
    float keep = 1. - smoothstep(.0, 1., y + .55 * (cloud(vec2(uv.x * A * 9. - T * .8, uv.y * 46.)) - .5)); c = mix(c, BELOW, clamp(keep * keep * 1.75 - .30 + (dither(cell + 700.) - .5) * 1.15 * smoothstep(0., .22, keep), 0., 1.)); }
  o = vec4(c, 1.);
}`;
/* grains: hair-thin streaks that the wind takes off the crests, and wherever the pointer stirs them up */
const FLY = HEAD + `out vec4 col;
uvec4 pcg(uvec4 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; v ^= v >> 16u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; return v; }
vec4 rnd(uint i, uint j){ return vec4(pcg(uvec4(i, j, i ^ 77u, 5u)) >> 8u) / 16777216.; }
void main(){
  uint id = uint(gl_VertexID) >> 1u; float end = float(gl_VertexID & 1); vec4 r = rnd(id, 1u); float life = mix(.9, 2.6, r.x), u = T / life + r.y * 7.3, age = fract(u) * life; vec4 q = rnd(id, 3u + uint(floor(u)));
  float z = deep(mix(.10, .80, pow(q.x, .85))), x = (q.y * 2. - 1.) * spread(z) * 1.05; vec2 p0 = vec2(x, z);
  /* a third of them wait for the pointer */
  bool stirred = id % 3u == 0u; if (stirred){ vec4 g = GUSTS[int(id / 3u) % ${TRAIL}]; if (g.w < .04){ gl_Position = vec4(2., 2., 2., 1.); col = vec4(0.); return; } float rr = (2.2 + g.y * .085) * 1.25 * sqrt(q.x), w = q.y * 6.2832; p0 = vec2(g.x + g.z * .5, g.y) + rr * vec2(cos(w) * 1.3, sin(w)); p0.y = max(p0.y, NEAR + .5); x = p0.x; z = p0.y; } vec4 f = field(p0); float G = gust(p0), some = max(f.z * smoothstep(.42, .66, cloud(vec2(x * .8 - T * 1.6, z * .8 + 9.))) * WIND, stirred ? min(1., G * 1.5) : 0.);
  gl_Position = vec4(2., 2., 2., 1.); col = vec4(0.); if (some < .05) return;
  float U = mix(5., 10., r.z) * (.7 + .5 * WIND), a = age + end * mix(.012, .026, r.w), up = (.25 + 2.4 * q.z * q.z * q.z) * (.7 + 2.1 * min(G, 1.2));
  vec2 p = p0 + vec2(U * a, 1.6 * a * (smoke(vec2(x * .3 + T, z * .3)) - .5) * 2.); float y = f.x + .03 + up * (1. - exp(-a * 1.7)) - (.30 + .4 * q.w) * a * a + .5 * a * (smoke(vec2(p.x * .4 - T * 2., z * .4 + 50.)) - .5);
  vec3 at = vec3(p.x, max(y, field(p).x + .02), p.y), D = normalize(at - vec3(0., CAM.z, 0.)); gl_Position = place(at);
  float fade = smoothstep(0., .08, age) * (1. - smoothstep(.35, 1., age / life)), fog = exp(-pow(z * .0034, 1.2)), ph = .30 + mix(.10, .11, K) * phase(dot(D, SUN), .62);
  vec3 c = SANDC * (.62 + 1.5 * q.w * q.w) * (SUNC * max(f.y, .5) * ph + SKYC * .8);
  col = vec4(print(mix(air(D), c, fog), vec2(R * .5)), some * fade * mix(.35, 1., fog) * mix(.75, .62, K) * smoothstep(420., 60., z)); }`;
const FLY_F = `#version 300 es
precision highp float; in vec4 col; out vec4 o; void main(){ o = vec4(col.rgb * col.a, col.a); }`;

const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

/* opt.light 0 day to 1 dusk; opt.below(k): the colour of the page above */
export function sea(canvas, opt = {}) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
  if (!gl || !gl.getExtension("EXT_color_buffer_float") || !gl.getExtension("OES_texture_float_linear")) return null;
  let P, map, mapT, smokeT, ready = false, on = false, raf = 0, k = opt.light || 0, kTo = k, v = 0, T = 30, then = 0, scale = 1, was = null, dirty = true; const pace = pacer({ yields: true }), trail = Array.from({ length: TRAIL }, () => [0, 0, 0, 0]); let next = 0;
  const par = gl.getExtension("KHR_parallel_shader_compile");
  function make() {
    ready = false; P = {}; for (const [n, vs, fs] of [["map", FULL, MAP], ["sky", FULL, SKY], ["sand", NET, SAND], ["fly", FLY, FLY_F]]) { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); } gl.linkProgram(p); P[n] = { p, u: {} }; }
    const tex = (w, h, i, f, t, data, wrap, filter) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, data); for (const n of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, n, wrap); for (const n of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, n, filter); return x; };
    mapT = tex(NX, NZ, gl.RGBA32F, gl.RGBA, gl.FLOAT, null, gl.CLAMP_TO_EDGE, gl.LINEAR); map = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, map); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mapT, 0);
    /* soft noise that repeats */
    const n = 256, m = 64, d = new Uint8Array(n * n), a = new Float32Array(m * m); let q = 7; for (let i = 0; i < m * m; i++) { q = (q * 16807) % 2147483647; a[i] = q / 2147483647; }
    const s = (x) => x * x * x * (x * (x * 6 - 15) + 10); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x / 4, Y = y / 4, i = Math.floor(X), j = Math.floor(Y), fx = s(X - i), fy = s(Y - j), g = (i, j) => a[(j % m) * m + (i % m)]; d[y * n + x] = 255 * mix(mix(g(i, j), g(i + 1, j), fx), mix(g(i, j + 1), g(i + 1, j + 1), fx), fy); }
    smokeT = tex(n, n, gl.R8, gl.RED, gl.UNSIGNED_BYTE, d, gl.REPEAT, gl.LINEAR); start();
  }
  function start() {
    if (gl.isContextLost()) return; const all = Object.values(P); if (par && !all.every((o) => gl.getProgramParameter(o.p, par.COMPLETION_STATUS_KHR))) return setTimeout(start, 20);
    for (const o of all) { if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(o.p), ...gl.getAttachedShaders(o.p).map((x) => gl.getShaderInfoLog(x))); return; } for (let i = 0; i < gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(o.p, i).name; o.u[n] = gl.getUniformLocation(o.p, n); } }
    ready = true; if (canvas.clientWidth) draw(); run();      // once, wherever it is: the first frame is the slowest
  }
  function draw() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2), q = Math.min(1, Math.sqrt(2.1e6 / Math.max(1, r.width * r.height * dpr * dpr))) * scale * dpr, W = Math.max(2, Math.round(r.width * q)), H = Math.max(2, Math.round(r.height * q)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const K = warm(k), A = W / H, tall = A < 1, f = tall ? 1.15 : 1.5, hz = tall ? 0.36 : 0.385, gap = tall ? 0.68 : 0.70, at = Math.atan2((gap - 0.5) * A, f), a = mix(-1.02, at, ease(k / 0.62)), e = mix(0.36, 0.050, ease(k)), S = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
    const wind = 0.75 + 0.25 * Math.sin(T * 0.31) * Math.sin(T * 0.13 + 1), g = new Float32Array(TRAIL * 4); trail.forEach((t, i) => g.set(t, i * 4));
    const use = (o) => { gl.useProgram(o.p); const u = o.u; gl.uniform2f(u.R, W, H); for (const [n, x] of [["T", T], ["K", K], ["EXPO", mix(0.84, 0.98, ease(k))], ["WIND", wind], ["EDGE", H * (tall ? 0.17 : 0.24)]]) if (u[n]) gl.uniform1f(u[n], x); if (u.CAM) gl.uniform4f(u.CAM, f, hz, tall ? 11.5 : 10.4, gap); if (u.SUN) gl.uniform3fv(u.SUN, S);
      for (const n of ["SUNC", "SKYC", "HAZE", "AWAY", "GLOW", "TOP", "SANDC"]) if (u[n]) gl.uniform3fv(u[n], key(n, k)); if (u.BELOW) gl.uniform3fv(u.BELOW, opt.below(k)); if (u["GUSTS[0]"]) gl.uniform4fv(u["GUSTS[0]"], g);
      if (u.NOISE) gl.uniform1i(u.NOISE, 0); if (u.FIELD) gl.uniform1i(u.FIELD, 1); return u; };
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, smokeT); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    use(P.map); gl.bindFramebuffer(gl.FRAMEBUFFER, map); gl.viewport(0, 0, NX, NZ); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, mapT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT);
    use(P.sand); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, NX * 2, NZ - 1); use(P.sky); gl.drawArrays(gl.TRIANGLES, 0, 3);
    use(P.fly); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.LINES, 0, 2 * Math.round((tall ? 50000 : 110000) * scale)); gl.depthMask(true);
  }
  function tick(now) {
    raf = requestAnimationFrame(tick); const keep = pace.pace(now, k === kTo); if (keep === 1 || !awake.seen && !dirty) return; dirty = false; if (keep) scale = Math.max(0.5, scale * keep);
    const dt = Math.min(0.05, (now - then) / 1000 || 0.016); then = now; T += dt; if (k !== kTo) { v += ((kTo - k) * 2.6 - v * 3.0) * dt; k = clamp(k + v * dt); if (Math.abs(kTo - k) < 0.002 && Math.abs(v) < 0.01) { k = kTo; v = 0; } opt.onlight && opt.onlight(k); }
    for (const t of trail) { t[3] *= Math.exp(-dt * 0.85); t[2] += dt * 5.5; } draw();
  }
  function run() { cancelAnimationFrame(raf); if (!ready || !on || document.hidden) return; if (calm) { k = kTo; draw(); opt.onlight && opt.onlight(k); } else { then = performance.now(); raf = requestAnimationFrame(tick); } }
  canvas.parentElement.addEventListener("pointermove", (e) => {
    if (calm) return; const r = canvas.getBoundingClientRect(), A = r.width / r.height, tall = A < 1, f = tall ? 1.15 : 1.5, x = (e.clientX - r.left) / r.width - 0.5, y = 1 - (e.clientY - r.top) / r.height - (tall ? 0.36 : 0.385), z = Math.min(260, (tall ? 8.5 : 7.2) * f / Math.max(0.03, -y)); if (y > 0.05) { was = null; return; }
    const p = [x * A / f * z, z], d = was ? Math.hypot(e.clientX - was[0], e.clientY - was[1]) : 0; if (was && d < 14) return; was = [e.clientX, e.clientY]; trail[next = (next + 1) % TRAIL] = [p[0], p[1], 0, clamp(d / 46, 0.25, 1)];
  }, { passive: true });
  make(); document.addEventListener("visibilitychange", run); const awake = within(canvas, (a, n) => { if (n === "near") { on = dirty = a.near; run(); } }); if (calm) new ResizeObserver(run).observe(canvas);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); ready = false; cancelAnimationFrame(raf); }); canvas.addEventListener("webglcontextrestored", () => { for (const x of ["EXT_color_buffer_float", "OES_texture_float_linear", "KHR_parallel_shader_compile"]) gl.getExtension(x); make(); });
  return { light(x) { kTo = clamp(x); if (!on || calm) { k = kTo; v = 0; } if (calm) run(); }, state: () => ({ k, T, scale, W: canvas.width, H: canvas.height }) };
}
