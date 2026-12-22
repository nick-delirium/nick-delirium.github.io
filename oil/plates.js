/* The still paintings: one per project and section. Each <canvas data-plate="name"> gets its own motif (what is in
   the picture) and shares one painter (how it is laid down in brush strokes). Painted once, when first scrolled near. */
(() => {
const COMMON = `
precision highp float;
varying vec2 uv;
uniform vec2 R;
float asp;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm3(vec2 p){ return .5 * noise(p) + .25 * noise(p * 2.03 + 17.1) + .125 * noise(p * 4.1 + 5.3); }
vec3 hex(float r, float g, float b){ return vec3(r, g, b) / 255.; }
float lum(vec3 c){ return dot(c, vec3(.3, .59, .11)); }
`;

/* Every motif lives in its own file under plates/ and registers itself on window.PLATES. It gives:
   motif(p) = the colour meant at p, and dir(p) = which way the brush moves there.
   p.x runs from -asp/2 to asp/2, p.y from 0 at the bottom to 1 at the top. */
const MOTIFS = window.PLATES || {};

/* The painter: four passes of a flat bristle brush, big to small. The small ones go only where the motif has
   edges and turn to follow them. One raking light from the upper left picks out the relief. */
const PAINTER = `
float bS, bB, bU, bY; vec2 bN;
bool brush(vec2 q, vec2 sd){
  q.y += (hash(sd + 7.7) - .5) * .9 * (q.x * q.x - .3);
  float yy = q.y / (1. - .22 * smoothstep(-.3, 1., q.x));
  float br = noise(vec2(yy * 5. + sd.x * 37., sd.y * 11.));
  float fn = noise(vec2(yy * 17. + sd.y * 23., q.x * 1.3 + sd.x * 5.));
  float en = mix(.15, 1., smoothstep(.15, .7, br)) + (fn - .5) * .35;
  float st = -1. + .10 * fn + .08 * abs(yy);
  float u = (q.x - st) / max(en - st, .1);
  bS = fn; bB = br; bU = u; bY = yy; bN = vec2(yy * 17. + sd.y * 23., q.x * 1.3 + sd.x * 5.);
  return abs(yy) + .16 * (fn - .5) < 1. && u > 0. && u < 1. && fn > .40 * smoothstep(.45, 1., u);
}
vec4 strokes(vec2 p, float n, float L, float keep, float fine){
  vec2 id = floor(p * n);
  float seed = L + 1., best = -1.; vec3 bc = vec3(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    vec2 c = id + vec2(float(i), float(j));
    float r1 = hash(c + seed), r2 = hash(c + seed + 19.19), pr = hash(c + seed + 3.7);
    vec2 ctr = (c + .5 + (vec2(r1, r2) - .5) * .6) / n;
    vec3 k = motif(ctr);
    float kp = keep, ang = dir(ctr) + (r1 - .5) * .7;
    if (fine > .5){
      float e0 = .6 / n;
      vec2 g = vec2(lum(motif(ctr + vec2(e0, 0.))), lum(motif(ctr + vec2(0., e0)))) - lum(k);
      float gm = length(g);
      kp = max(kp, smoothstep(.012, .06, gm));
      ang = mix(ang, atan(g.y, g.x + 1e-6) + 1.5708, smoothstep(.01, .05, gm) * .85);
    }
    if (pr > kp) continue;
    vec2 d = (p - ctr) * n;
    float cs = cos(ang), sn = sin(ang);
    d = vec2(cs * d.x + sn * d.y, -sn * d.x + cs * d.y);
    if (pr > best && brush(d / vec2(.9, .40), c + seed)){
      best = pr;
      k = mix(k, motif(ctr + vec2(-sn, cs) * (.55 / n)), smoothstep(.38, .62, bB) * .6);
      float body = mix(.55, 1.3, smoothstep(.18, .65, lum(k)));
      k *= 1. + ((r1 - .5) * .12 + (bS - .5) * .18 - .06 * bU) * body;
      float facing = dot(vec2(-sn, cs), vec2(-.66, .75));
      k += body * facing * (.07 * smoothstep(.55, 1., abs(bY)) * sign(bY) + .15 * (bS - noise(bN + vec2(1.1, 0.))));
      bc = k;
    }
  }
  return vec4(bc, step(0., best));
}
void main(){
  asp = R.x / R.y;
  vec2 p = vec2((uv.x - .5) * asp, uv.y);
  float fa = dir(p);
  vec2 fd = vec2(cos(fa), sin(fa));
  vec2 sc = vec2(dot(p, fd), dot(p, vec2(-fd.y, fd.x)));
  vec3 col = motif(p + (vec2(noise(p * 23.), noise(p * 23. + 9.7)) - .5) * .03);
  col *= .96 + .13 * (noise(vec2(sc.x * 7., sc.y * 110.)) - .5) + .08 * (noise(p * 60.) - .5);
  vec4 a;
  for (int L = 0; L < 5; L++){
    /* these hang smaller than the hero, so the brushes are finer for the size of the picture */
    float n = 13., kp = 1., fn = 0.;
    if (L == 1){ n = 30.; fn = 1.; }
    if (L == 2){ n = 66.; kp = .75; fn = 1.; }
    if (L == 3){ n = 140.; kp = .3; fn = 1.; }
    if (L == 4){ n = 260.; kp = .16; fn = 1.; }               /* a very small brush, only for the finest edges */
    a = strokes(p, n, float(L), kp, fn);
    col = mix(col, a.rgb, a.a);
  }
  col += (hash(gl_FragCoord.xy) - .5) * .028;
  col *= 1. + .034 * mix(1.3, .45, smoothstep(.2, .7, lum(col))) * sin(gl_FragCoord.x * 2.1) * sin(gl_FragCoord.y * 2.1);
  vec2 v = uv - .5;
  col *= 1. - dot(v, v) * .2;
  gl_FragColor = vec4(col, 1.);
}`;
const VS = `attribute vec2 a; varying vec2 uv; void main(){ uv = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`;

/* Painting a picture is heavy for a phone: a long shader to compile, then about a hundred motif samples per pixel.
   So it is done politely. One picture at a time; the compile is not waited for where the browser can report it
   without blocking; and the picture is laid down in strips, one strip a frame, so no single frame carries all of it. */
const STRIP = 90000;                       /* pixels painted per frame */
const queue = [];
let busy = false;
function next() {
  if (busy) return;
  const canvas = queue.shift();
  if (!canvas) return;
  busy = true;
  paint(canvas, () => { canvas.dataset.done = "1"; busy = false; next(); });
}
function paint(canvas, done) {
  const src = MOTIFS[canvas.dataset.plate];
  const gl = src && canvas.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!gl) return done();
  const prog = gl.createProgram();
  let frag;
  for (const [type, text] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, COMMON + src + PAINTER]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, text);
    gl.compileShader(s);
    gl.attachShader(prog, s);
    frag = s;
  }
  gl.bindAttribLocation(prog, 0, "a");
  gl.linkProgram(prog);
  const par = gl.getExtension("KHR_parallel_shader_compile");
  let uR, cssW = 0, cssH = 0, job = 0;
  const draw = (after) => {
    const r = canvas.getBoundingClientRect();
    cssW = Math.round(r.width); cssH = Math.round(r.height);
    /* a very wide picture is painted a little coarser, and never wider than the card can draw */
    let dpr = Math.min(devicePixelRatio || 1, r.width > 2400 ? 1.5 : 2);
    dpr = Math.min(dpr, Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_VIEWPORT_DIMS)[0]) / r.width);
    const W = canvas.width = Math.max(2, Math.round(r.width * dpr));
    const H = canvas.height = Math.max(2, Math.round(r.height * dpr));
    gl.viewport(0, 0, W, H);
    gl.uniform2f(uR, W, H);
    gl.enable(gl.SCISSOR_TEST);
    const rows = Math.max(8, Math.ceil(STRIP / W)), mine = ++job;
    let y = H;
    const strip = () => {
      if (mine !== job) return;                       /* a newer size took over */
      const h = Math.min(rows, y);
      y -= h;
      gl.scissor(0, y, W, h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (y > 0) requestAnimationFrame(strip); else if (after) after();
    };
    strip();
  };
  const ready = () => {
    if (par && !gl.getProgramParameter(prog, par.COMPLETION_STATUS_KHR)) return requestAnimationFrame(ready);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(canvas.dataset.plate, gl.getProgramInfoLog(prog), gl.getShaderInfoLog(frag)); return done(); }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    uR = gl.getUniformLocation(prog, "R");
    draw(done);
    /* repainted only when the picture really changed size; a phone's address bar sliding away does not count */
    let timer = 0;
    addEventListener("resize", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const r = canvas.getBoundingClientRect();
        if (Math.round(r.width) !== cssW || Math.round(r.height) !== cssH) draw();
      }, 300);
    });
  };
  ready();
}

const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting) return;
  seen.unobserve(e.target);
  queue.push(e.target);
  next();
}), { rootMargin: "900px" });
document.querySelectorAll("canvas[data-plate]").forEach((c) => seen.observe(c));
})();
