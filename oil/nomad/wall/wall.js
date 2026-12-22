/* The wall the projects are written on: the hall's cast stone, seen straight on. It moves with the page, so the words seem
   to be painted on it, and one blade of sun lies across the middle of the window: what is being read is in the light. */
import { pacer, within } from "../pace.js";
const VS = `#version 300 es
void main(){ vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float; precision highp int; out vec4 o;
uniform vec2 R; uniform float TOP, K, T, M; uniform float JOINT[16]; uniform int JOINTS; uniform vec3 BELOW;   // TOP: how far the wall has gone up, M: pixels to a metre
uniform sampler2D STONE; uniform float ROWS, FROM;   // the stone as far as it is worked out: ROWS rows, used round and round; FROM: the first that is needed
uint pcg(uint v){ uint s = v * 747796405u + 2891336453u, w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float h2(vec2 p){ ivec2 i = ivec2(floor(p)) + 4096; return float(pcg(uint(i.x) + pcg(uint(i.y)))) / 4294967295.; }
float vn(vec2 p){ vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++){ s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.; a *= .5; } return s; }
/* height and tone of the stone; u in metres, down from the top of the wall */
vec2 stone(vec2 u, float joint){
  float row = floor(u.y / .42), f = fract(u.y / .42), b = h2(vec2(floor((u.x + h2(vec2(row, 3.)) * 9.) / 6.), row));
  float seam = smoothstep(.09, 0., min(f, 1. - f)) * (.25 + .75 * vn(vec2(u.x * .35, row * 3.7)));
  /* upright joints only between the two columns of words, ties only along the edges of a block */
  float half_ = .5 * R.x / M, pan = R.x / R.y > 1. ? 1. - smoothstep(.02, .06, abs(u.x - half_)) : 0., lift = 1. - smoothstep(.03, .075, joint);
  float every = R.x / R.y > 1. ? half_ / 4. : half_; vec2 g = vec2(abs(fract(u.x / every) - .5) * every, joint - .42); float tie = 1. - smoothstep(.055, .10, length(g));
  float pit = smoothstep(.86, .93, vn(u * 9.1 + 7.)) * smoothstep(.45, .7, fbm(u * .13 + 60.));
  float h = (b - .5) * .020 - seam * .011 - lift * .09 - pan * .05 - tie * .10 - pit * .012 + (fbm(u * .5) - .5) * .13 + (fbm(u * 2.3 + 9.) - .5) * .05 + (vn(u * vec2(1.5, 9.)) - .5) * .012;
  float tone = .74 + .46 * (fbm(u * .06 + 40.) - .1) + .3 * (fbm(vec2(u.x * .5, u.y * .05) + 5.) - .5) - lift * .5 - pan * .3 - tie * .45 - seam * .05 - pit * .10;
  return vec2(h, tone);
}
`;
/* the stone itself: how it leans, and its tone. It stays where it is on the page, so a row is worked out once, when it comes into sight */
const CUT = HEAD + `
float joints(float y){ float d = 1e3; for (int i = 0; i < JOINTS; i++) d = min(d, abs(y - JOINT[i])); return d; }
void main(){
  float r = floor(gl_FragCoord.y), y = FROM + mod(r - FROM, ROWS) + .5; vec2 u = vec2(gl_FragCoord.x, y) / M; float e = max(.035, 1. / M), jy = joints(y) / M;
  vec2 a = stone(u, jy); vec2 g = vec2(stone(u + vec2(e, 0.), jy).x - a.x, stone(u + vec2(0., e), joints(y + e * M) / M).x - a.x) / e;
  o = vec4(g, a.y, 1.);
}`;
const FS = HEAD + `
void main(){
  vec2 px = vec2(gl_FragCoord.x, R.y - gl_FragCoord.y), u = vec2(px.x, px.y + TOP) / M; vec3 s = textureLod(STONE, vec2(px.x / R.x, (px.y + TOP) / ROWS), 0.).xyz; vec2 g = s.xy, a = s.zz;
  /* the blade of light: a full sun through a slot, so the stone in it is pale and the words on it are dark. Its edges are where
     index.html turns the ink over: .47 of the height, half width .17, tilt .07 */
  vec2 v = (px - R * vec2(.5, .47)) / R.y; float A = R.x / R.y, far = clamp(.5 - v.x / A, 0., 1.), y = v.y + v.x * .07, wide = .170, soft = .010;
  float dust = fbm(vec2(v.x * 1.6 + T * .035, v.y * 4. + T * .012)), blade = smoothstep(-wide - soft, -wide + soft, y) * (1. - smoothstep(wide - soft, wide + soft, y));
  float spill = exp(-max(abs(y) - wide, 0.) * 9.);
  float even = mix(.86, 1.08, dust) * mix(1.10, .86, far);
  vec3 n = normalize(vec3(-g * .80, 1.)), L = normalize(vec3(.86, -.40, .32)); float rake = min(2.6, max(0., dot(n, L)) / .32);
  vec3 sun = mix(vec3(1., .82, .58), vec3(1., .43, .125), K), base = BELOW * BELOW * 1.1;
  float grainy = h2(gl_FragCoord.xy + floor(T * 24.) * 31.) + h2(gl_FragCoord.yx + floor(T * 24.) * 17. + 99.) - 1.;
  vec3 c = base * (.30 + a.y * .95) * (1. + .32 * (dot(n, normalize(vec3(-.2, -.6, .7))) - .7));
  c += sun * a.y * mix(.66, .68, K) * blade * even * mix(1., rake, .55) + sun * a.y * mix(.020, .022, K) * spill * (1. - blade);
  /* sand runs out of the joints, a thread here and there, and is seen only in the light */
  { float down = 1e3; for (int i = 0; i < JOINTS; i++){ float d_ = (px.y + TOP - JOINT[i]) / M; if (d_ > 0.) down = min(down, d_); }
    float id = floor(u.x / 1.15), on = step(.62, h2(vec2(id, floor((px.y + TOP) / M / 5.) + 3.))), at = (h2(vec2(id, 9.)) - .5) * .8, w = .012 + .030 * down + .02 * vn(vec2(down * 2. - T * 2.6, id)), x = u.x - (id + .5) * 1.15 - at + .05 * (vn(vec2(down * 1.3 - T * 1.1, id * 3.)) - .5) * down;
    float gust_ = smoothstep(.30, .62, vn(vec2(T * .16, id * 7.))), fall = exp(-x * x / (w * w)) * exp(-down * .62) * smoothstep(0., .05, down);
    float grains_ = .35 + 1.5 * smoothstep(.45, .9, vn(vec2(u.x * 70., down * 6. - T * 15. + id))) ; c += sun * on * gust_ * fall * grains_ * blade * mix(-.16, .30, K); }
  c += sun * .010 * exp(-abs(y) * 5.) * mix(.6, 1.2, dust);                                     // the air it comes through
  /* motes */
  for (int i = 0; i < 2; i++){ float s = 17. + 13. * float(i); vec2 q = v * s + vec2(T * (.16 + .1 * float(i)), -T * .07 + 40. * float(i)), id = floor(q), w = fract(q) - .5; float r = h2(id + 71.); if (r > .72){ vec2 at = .34 * vec2(sin(T * .5 + r * 90.), cos(T * .37 + r * 50.)); c += sun * .20 * blade * smoothstep(.030, .0, length(w - at) / (.4 + r)) * (.5 + .5 * sin(T * 1.3 + r * 200.)); } }
  c = sqrt(max(c, 0.)); c += grainy * .016;
  /* it comes out of the dark of the hall, and goes back into it */
  o = vec4(c, 1.);
}`;
/* opt.light 0 day to 1 dusk; opt.joints() gives where the blocks meet, in css px from the top of the wall; opt.top() how far it has gone up */
export function wall(canvas, opt) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, powerPreference: "high-performance" }); if (!gl) return null;
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return null;
  const par = gl.getExtension("KHR_parallel_shader_compile"), u = {}, c = {}; let p, cut, tex, fbo, shape = "", rows = 0, from = 0, to = 0, on = false, k = opt.light || 0, ready = false, raf = 0, t0 = performance.now(), scale = 1, was = 0; const pace = pacer();
  const make = () => { p = gl.createProgram(); cut = gl.createProgram(); tex = gl.createTexture(); fbo = gl.createFramebuffer(); shape = ""; rows = 0; ready = false;
  for (const [q, f] of [[p, FS], [cut, CUT]]) { for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(q, x); } gl.linkProgram(q); } start(); };
  const start = () => { if (gl.isContextLost()) return; if (par && ![p, cut].every((q) => gl.getProgramParameter(q, par.COMPLETION_STATUS_KHR))) return setTimeout(start, 20);
    for (const q of [p, cut]) if (!gl.getProgramParameter(q, gl.LINK_STATUS)) { gl.getAttachedShaders(q).forEach((x) => console.error(gl.getShaderInfoLog(x))); return; }
    for (const [q, l] of [[p, u], [cut, c]]) for (const n of ["R", "TOP", "K", "T", "M", "JOINT", "JOINTS", "BELOW", "ROWS", "FROM"]) l[n] = gl.getUniformLocation(q, n); ready = true; if (canvas.clientWidth) draw(performance.now()); run(); };      // once, wherever it is: the first frame is the slowest
  /* the rows of stone that have come into sight since the last time; all of them when the size or the blocks have changed */
  function stone(w, h, top, M, js, j) {
    const now = [w, h, M, ...js].join(), a = Math.floor(top) - 1, b = a + h + 3; gl.bindTexture(gl.TEXTURE_2D, tex);
    if (now !== shape) { const old = rows + "x" + w; shape = now; rows = h + 3; from = to = a;
      if (old !== rows + "x" + w) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, rows, 0, gl.RGBA, gl.HALF_FLOAT, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); } }
    if (a === from && b === to) return;
    const todo = a >= from && a < to ? [to, b] : b <= to && b > from ? [a, from] : [a, b]; from = a; to = b;
    gl.useProgram(cut); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, rows); gl.uniform2f(c.R, w, h); gl.uniform1f(c.M, M); gl.uniform1fv(c.JOINT, j); gl.uniform1i(c.JOINTS, js.length); gl.uniform1f(c.ROWS, rows); gl.uniform1f(c.FROM, a); gl.enable(gl.SCISSOR_TEST);
    for (let y = todo[0]; y < todo[1];) { const r = ((y % rows) + rows) % rows, n = Math.min(todo[1] - y, rows - r); gl.scissor(0, r, w, n); gl.drawArrays(gl.TRIANGLES, 0, 3); y += n; }
    gl.disable(gl.SCISSOR_TEST);
  }
  function draw(now) {
    const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 1.35) * scale, w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d)), q = w / Math.max(1, r.width);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const js = opt.joints().slice(0, 16).map((y) => y * q), j = new Float32Array(16); j.set(js); const s = k * k * (3 - 2 * k), top = opt.top() * q, M = h / Math.max(9, 14 * Math.min(1, r.height / 900));
    stone(w, h, top, M, js, j); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(p); gl.viewport(0, 0, w, h);
    gl.uniform2f(u.R, w, h); gl.uniform1f(u.TOP, top); gl.uniform1f(u.M, M); gl.uniform1fv(u.JOINT, j); gl.uniform1i(u.JOINTS, js.length); gl.uniform1f(u.ROWS, rows); gl.uniform1f(u.K, s); gl.uniform1f(u.T, calm ? 7 : (now - t0) / 1000 % 3600); gl.uniform3fv(u.BELOW, opt.below(k)); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const tick = (now) => { raf = requestAnimationFrame(tick); const at = opt.top(), keep = pace.pace(now, true, at !== was); if (keep === 1 || !awake.seen && at === was) return; was = at; if (keep) scale = Math.max(0.55, scale * keep); draw(now); };
  function run() { cancelAnimationFrame(raf); if (!ready || !on || document.hidden) return; if (calm) draw(0); else raf = requestAnimationFrame(tick); }
  make(); document.addEventListener("visibilitychange", run); addEventListener("scroll", () => { if (calm && ready && on) draw(0); }, { passive: true });
  const awake = within(canvas, (a, n) => { if (n === "near") { on = a.near; run(); } }); canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); ready = false; cancelAnimationFrame(raf); }); canvas.addEventListener("webglcontextrestored", () => { gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"); gl.getExtension("KHR_parallel_shader_compile"); make(); });
  return { light(x) { k = x; if (calm && ready && on) draw(0); } };
}
