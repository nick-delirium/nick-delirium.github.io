/* The dusk landscape. It is laid down once in brush strokes (two passes into textures), then a light pass runs
   every frame for the things that live. mount() can show the whole composition (the hero) or a closer view of
   part of it, painted at full sharpness (the closing frame). */
(() => {
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const q = new URLSearchParams(location.search);
const SKIES = [120, 47, 251, 333, 18, 402];   // one of a few skies per visit, the same in every frame on the page
/* the hero is painted live with this sky; the closing frame is a rendering made ahead of time of the same sky */
const sky = q.has("seed") ? +q.get("seed") : SKIES[Math.floor(Math.random() * SKIES.length)];
const fixedProg = q.has("p") ? +q.get("p") : null;

/* where nothing can be painted live, the closing picture, which was rendered ahead of time, hangs in the frame */
function still(canvas) {
  const pics = (window.BAKED || {}).closing;
  if (!pics || q.has("bake")) return;
  const r = canvas.getBoundingClientRect(), group = (pics[sky] || pics[SKIES[0]])[r.width > r.height ? 0 : 1], files = group.files;
  canvas.style.visibility = "hidden";
  canvas.parentElement.style.background = `#2a2622 url(${files[r.width * (devicePixelRatio || 1) > files[0][0] ? files.length - 1 : 0][1]}) center / cover`;
}

function mount(canvas, opt) {
const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "high-performance" });
if (!gl) return still(canvas);
/* a card that gives up halfway leaves an empty canvas: the still picture takes its place */
canvas.addEventListener("webglcontextlost", () => still(canvas));

const VS = `attribute vec2 a; varying vec2 uv; void main(){ uv = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`;

const NOISE = `
precision highp float;
varying vec2 uv;
uniform float asp, t;
uniform vec4 VIEW;   /* the part of the composition this canvas shows: x, y, width, height, each 0..1 */
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * noise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= .5; } return s; }
/* the meadow's skyline: tall on the left under the words, falling away to the right */
float lift();
float fbm3(vec2 p){ return .5 * noise(p) + .25 * noise(p * 2.03 + 17.1) + .125 * noise(p * 4.1 + 5.3); }
/* One storm cloud drifts over the lake: a loose, smoky mass, wide and not very tall, thin enough at its edges that
   the sky shows through. xyz = which way that part of it faces (z toward the viewer), w = how thick it is there. */
vec2 stormC(){ return vec2(.19 * asp, .60 + lift() * .7); }
float stormW(){ return min(.34, asp * .32); }
vec4 storm(vec2 p){
  vec2 q = (p - stormC()) / stormW();
  if (abs(q.x) > 1.9 || q.y < -.5 || q.y > 1.3) return vec4(0., 0., 1., -1.);
  vec2 w1 = vec2(fbm3(q * 1.3 + 3.), fbm3(q * 1.3 + 12.)) - .44;
  vec2 qq = q + w1 * vec2(.55, .38) + (vec2(fbm3(q * 4. + 1.), fbm3(q * 4. + 8.)) - .44) * .16;   /* smoke, not balls */
  /* three soft lobes leaning downwind: a long low body, a shoulder, a torn banner trailing off to the east */
  vec2 e1 = (qq - vec2(-.05, .20)) / vec2(1.25, .24), e2 = (qq - vec2(-.25, .44)) / vec2(.78, .26), e3 = (qq - vec2(.55, .56)) / vec2(.85, .13);
  float d = max(max(1. - dot(e1, e1), (1. - dot(e2, e2)) * .9), (1. - dot(e3, e3)) * .7);
  d += (fbm3(qq * 2.4 + 9.) - .44) * .85 + (fbm3(qq * 7.) - .44) * .28;
  d = min(d, (q.y + .10 + .10 * noise(vec2(q.x * 2.4, 7.))) * 2.6);                 /* a soft, uneven underside */
  vec2 g = vec2(fbm3(qq * 2.4 + 9. + vec2(.12, 0.)), fbm3(qq * 2.4 + 9. + vec2(0., .12))) - fbm3(qq * 2.4 + 9.);
  vec3 nb = vec3(-g * 7. + (q - vec2(0., .3)) * vec2(.5, 1.1), .75);
  return vec4(normalize(nb), d);
}
/* on a tall screen the whole land rises, so the house clears the words */
float lift(){ return .27 * smoothstep(.95, .6, asp); }
float gnd(float x){ return .30 - .16 * smoothstep(-.75, .95, x / asp * 2.) + .035 * (fbm(vec2(x * 1.3 + 5., 2.)) - .5) * 2.; }
`;

/* pass 1: the motif. Dusk sky, cumulus and cirrus, three ridges, a far shore, a lake, poplars, a meadow with a path, a house. */
const SCENE = NOISE + `
vec3 hex(float r, float g, float b){ return vec3(r, g, b) / 255.; }
float cloud(vec2 p){
  vec2 q = p * vec2(.62, 1.5) + vec2(t * .012, 0.);
  q += .42 * vec2(fbm(q * 1.2 + vec2(0., t * .006)), fbm(q * 1.2 + 7.3));
  return fbm(q);
}
vec3 sky(vec2 p, vec2 sun){
  float y = p.y - lift() * smoothstep(1., .3, p.y);
  float east = smoothstep(-.42, .30, p.x / asp);                       /* the light is all on the right */
  vec3 haze = mix(hex(112., 98., 118.), hex(226., 176., 140.), east), rose = mix(hex(98., 90., 116.), hex(176., 126., 126.), east), mid = hex(74., 90., 116.), top = hex(28., 36., 54.);
  vec3 c = mix(haze, rose, smoothstep(.30, .46, y));
  c = mix(c, mid, smoothstep(.40, .66, y));
  c = mix(c, top, smoothstep(.62, 1.05, y));
  float ds = length((p - sun) * vec2(.7, 1.5));
  c += hex(244., 190., 136.) * (exp(-ds * 3.4) * .55 + exp(-ds * 9.) * .35);
  float warm = exp(-ds * 1.4);
  /* high cirrus: thin streaks still catching the light */
  float ci = fbm(p * vec2(1.3, 10.) + vec2(t * .02, 3.));
  c = mix(c, mix(hex(150., 140., 160.), hex(226., 170., 150.), warm), smoothstep(.52, .74, ci) * smoothstep(.48, .78, y) * .42);
  float d = cloud(p);
  float cov = smoothstep(.43, .56, d + (y - .62) * .16) * smoothstep(.30, .44, y);
  vec2 l = normalize(sun - p);
  float d2 = cloud(p + l * .07);
  float lit = clamp((d - d2) * 9. + .38, 0., 1.);
  vec3 shade = mix(hex(48., 54., 76.), hex(118., 88., 104.), warm);
  vec3 light = mix(hex(190., 180., 180.), hex(255., 212., 168.), warm);
  vec3 cc = mix(shade, light, lit * lit);
  cc += hex(255., 214., 170.) * .22 * smoothstep(.55, .43, d + (y - .62) * .16) * lit * warm;   /* lit rims */
  c = mix(c, cc, cov * .93);
  /* rain hanging under the storm, leaning with the wind */
  vec2 sq = (p - stormC()) / stormW();
  float veil = smoothstep(.9, .3, abs(sq.x + .2)) * smoothstep(-1.3, -.1, sq.y) * smoothstep(.10, -.08, sq.y);
  veil *= .55 + .45 * noise(vec2((sq.x + sq.y * .3) * 22., sq.y * 1.4));
  c = mix(c, hex(56., 60., 84.), veil * .34);
  /* the storm itself, laid in thin: slate and violet where it is thick, and where it thins toward the light its torn
     edges go rose and apricot, the way they do at this hour */
  vec4 st = storm(p);
  if (st.w > -.35){
    float lam = clamp(dot(st.xyz, vec3(.58, -.52, .62)), 0., 1.);
    float thick = smoothstep(-.1, .75, st.w);
    float east = smoothstep(-.35, .45, p.x / asp);
    vec3 shade = mix(hex(98., 96., 124.), hex(44., 46., 66.), thick);
    vec3 lit = mix(hex(204., 168., 166.), hex(255., 200., 150.), east);
    vec3 sc = mix(shade, lit, pow(lam, 1.4) * mix(1., .35, thick));
    sc = mix(sc, lit, (1. - thick) * smoothstep(-.3, .25, st.w) * .45 * (.4 + .6 * east));     /* burning edges */
    sc += hex(60., 70., 100.) * .22 * clamp(st.y, 0., 1.);
    c = mix(c, sc, smoothstep(-.30, .40, st.w) * .80);
  }
  return c;
}
float ridge(float x, float base, float amp, float f, float s){ return base + amp * (fbm(vec2(x * f + s, s)) - .5) * 2.; }
void main(){
  vec2 p = vec2((uv.x - .5) * asp, uv.y);
  vec2 sun = vec2(.27 * asp, .392 + lift());
  vec3 col = sky(p, sun);
  float cls = storm(p).w > .05 ? 1. : 0.;     /* alpha marks what deserves the small brushes: the storm, the house */
  p.y -= lift(); sun.y -= lift();
  vec3 haze = hex(196., 158., 140.);
  float glow = exp(-abs(p.x - sun.x) * 1.6);

  /* far range: faces turned to the light, a little snow on the high crests */
  float r1 = ridge(p.x, .405, .075, 1.1, 3.);
  if (p.y < r1){
    float sl = (ridge(p.x + .012, .405, .075, 1.1, 3.) - r1) / .012;
    float lit = smoothstep(.1, -.7, sl);
    vec3 c1 = mix(hex(76., 86., 114.), hex(152., 132., 140.), lit * .6);
    float cap = smoothstep(.034, 0., r1 - p.y + .022 * noise(p * vec2(40., 60.))) * smoothstep(.40, .455, r1);
    c1 = mix(c1, hex(190., 178., 186.), cap * .65);
    c1 *= .90 + .20 * noise(vec2(p.x * 46. + p.y * 30., p.y * 9.));
    col = mix(c1, haze, .10 + .30 * glow + .30 * smoothstep(r1, r1 - .1, p.y));
    cls = .2;
  }
  float r2 = ridge(p.x, .345, .06, 1.9, 11.);
  if (p.y < r2){
    float sl = (ridge(p.x + .01, .345, .06, 1.9, 11.) - r2) / .01;
    vec3 c2 = mix(hex(44., 52., 70.), hex(100., 86., 98.), smoothstep(.1, -.8, sl) * .5);
    c2 *= .88 + .24 * noise(vec2(p.x * 60. - p.y * 40., p.y * 14.));
    col = mix(c2, haze, .03 + .16 * glow + .30 * smoothstep(r2, r2 - .09, p.y));
  }
  /* far shore: a dark, serrated line of firs */
  float r3 = .290 + .02 * (fbm(vec2(p.x * 2.6 + 21., 4.)) - .5) * 2. + .008 * noise(vec2(p.x * 85., 3.)) + .005 * noise(vec2(p.x * 240., 9.));
  if (p.y < r3) col = mix(hex(28., 36., 44.), haze, .05 + .14 * glow) * (.86 + .28 * noise(p * vec2(130., 40.)));

  /* lake: the sky upside down and duller, the shore's shadow, mist on the waterline, slow glints */
  float wl = .262;
  if (p.y < wl){
    vec2 m = vec2(p.x + .012 * sin(p.y * 160. + t * .5), 2. * wl - p.y + .09);
    vec3 w = mix(sky(m + vec2(0., lift()), sun + vec2(0., lift())), hex(50., 58., 74.), .42);
    w = mix(w, hex(30., 38., 48.), smoothstep(wl - .034, wl, p.y + .006 * noise(vec2(p.x * 40., t * .2))) * .7);
    float gl1 = smoothstep(.62, .9, noise(vec2(p.x * 5. + t * .05, p.y * 90.)));
    w += hex(240., 200., 160.) * (.10 * gl1 * glow + .42 * gl1 * exp(-abs(p.x - sun.x) * 9.));
    w += hex(246., 196., 150.) * .20 * exp(-abs(p.x - sun.x) * 7.) * smoothstep(wl - .12, wl, p.y);   /* the light's one clean streak */
    col = w;
  }
  col = mix(col, hex(182., 160., 156.), .30 * exp(-abs(p.y - wl) * 110.) * (.5 + .5 * noise(vec2(p.x * 7. + t * .03, 1.))));

  /* poplars: two by the house, three further along the shore, well clear of the words */
  float hx = .14 * asp;
  for (int i = 0; i < 5; i++){
    float fi = float(i);
    float tx = hx - .112;
    if (i == 1) tx = hx - .158;
    if (i == 2) tx = .335 * asp;
    if (i == 3) tx = .376 * asp;
    if (i == 4) tx = .425 * asp;
    float th = .098 + .078 * hash(vec2(fi, 8.));
    float wv = th * (.10 + .05 * hash(vec2(fi, 9.)));
    vec2 q = p - vec2(tx, gnd(tx) - .006 + th * .5);
    float d = length(q / vec2(wv * (1. - .5 * q.y / th), th * .52)) + (noise(p * vec2(170., 95.) + fi) - .5) * .6;
    if (d < 1.){
      float side = smoothstep(-.3, 1., q.x / wv);
      vec3 tc = mix(hex(19., 26., 25.), hex(54., 64., 52.), side * .7);
      tc += hex(214., 150., 110.) * .16 * smoothstep(.2, 1., q.x / wv) * glow;
      col = tc * (.85 + .3 * noise(p * vec2(240., 150.)));
      cls = .7;
    }
  }

  /* meadow, wind moving through it, and a worn path down from the door */
  float g = gnd(p.x);
  if (p.y < g){
    float v = g - p.y;
    float n = fbm(p * vec2(7., 20.) + vec2(t * .03, 0.));
    vec3 m = mix(hex(26., 31., 27.), hex(76., 88., 66.), smoothstep(.3, .75, n));
    m = mix(m, hex(150., 128., 86.), smoothstep(.62, .86, fbm(p * vec2(14., 30.) + 3.)) * .5);
    m = mix(m, hex(40., 52., 50.), smoothstep(.5, .8, noise(vec2(p.x * 3. + 8., p.y * 30.))) * .4);   /* cooler bands of shade */
    float px = hx + .02 + v * .62 + .034 * sin(v * 17.) * smoothstep(0., .05, v);
    float pw = .0035 + v * .12;
    float path = smoothstep(pw, pw * .45, abs(p.x - px)) * (.75 + .25 * noise(p * vec2(60., 200.)));
    m = mix(m, hex(132., 116., 96.) * (.9 - v * 1.6), path * .8);
    m += hex(214., 156., 120.) * .26 * smoothstep(.04, 0., v) * (.35 + glow);
    m += hex(255., 176., 104.) * .20 * exp(-length((p - vec2(hx + .018, gnd(hx) - .014)) * vec2(9., 28.)));   /* window light on the grass */
    m *= .55 + .45 * smoothstep(0., g, p.y);
    col = m;
    cls = .4;
  }

  /* the house, and someone still up */
  float hg = gnd(hx);
  vec2 h = p - vec2(hx, hg - .006);
  float roofY = .060 + .044 * (1. - abs(h.x) / .068);
  if (abs(h.x) < .068 && h.y > 0. && h.y < roofY) cls = 1.;
  if (abs(h.x) < .068 && h.y > 0. && h.y < roofY)
    col = h.y > .060 ? mix(hex(50., 42., 50.), hex(112., 84., 82.), smoothstep(-.068, .068, h.x) * .7) : mix(hex(28., 28., 34.), hex(70., 58., 58.), step(.039, h.x) * .6);
  if (abs(h.x + .031) < .007 && h.y > .075 && h.y < .122){ col = hex(40., 36., 40.); cls = 1.; }    /* chimney */
  vec2 w = h - vec2(.018, .031);
  col = mix(col, hex(255., 206., 138.), step(abs(w.x), .011) * step(abs(w.y), .0137));
  col += hex(255., 180., 110.) * .16 * exp(-length(w) * 19.);
  /* smoke leaning with the wind */
  float s = h.y - .122;
  if (s > 0. && s < .2){
    float cx = -.031 + s * .34 + .011 * sin(s * 48. - t * .9) + .006 * sin(s * 21. + t * .4);
    float sw = .005 + s * .10;
    col = mix(col, hex(176., 160., 164.), smoothstep(sw, 0., abs(h.x - cx)) * (1. - s / .2) * .5);
  }
  gl_FragColor = vec4(col, cls);
}`;

/* pass 2, run once per size: lay the motif down as overlapping brush strokes, five sizes, coarse to fine.
   The fine brushes go only where the motif has edges, and turn to follow them. */
const PAINT = NOISE + `
uniform sampler2D T;
uniform vec2 R;
uniform float prog, cell;
uniform vec3 LIGHT;
uniform vec3 FLASH;
float b2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
float b4(vec2 a){ return b2(.5 * a) * .25 + b2(a); }
vec2 FOC;   /* where the eye should land: the house */
float lum(vec3 c){ return dot(c, vec3(.3, .59, .11)); }
float flow(vec2 p){
  p.y -= lift();
  float a = (noise(p * 1.4 + 2.) + .5 * noise(p * 3.1 + 9.) - .75) * 2.6;
  a *= mix(.3, 1., smoothstep(.36, .8, p.y));        /* long level strokes toward the horizon */
  a += smoothstep(.30, .22, p.y) * 1.25;            /* grass reaches upward */
  a *= 1. - .8 * smoothstep(.2, .27, p.y) * smoothstep(.33, .27, p.y);  /* water lies flat */
  return a;
}
/* One mark of a flat bristle brush, in its own space: x runs -1..1 along the stroke, y -1..1 across it.
   Pressed down square at the start, slightly bent, each bristle running out of paint at its own length. */
float bS, bE, bB, bU, bY; vec2 bN;
bool brush(vec2 q, vec2 sd){
  q.y += (hash(sd + 7.7) - .5) * .9 * (q.x * q.x - .3);
  float yy = q.y / (1. - .22 * smoothstep(-.3, 1., q.x));
  float br = noise(vec2(yy * 5. + sd.x * 37., sd.y * 11.));
  float fn = noise(vec2(yy * 17. + sd.y * 23., q.x * 1.3 + sd.x * 5.));
  float en = mix(.15, 1., smoothstep(.15, .7, br)) + (fn - .5) * .35;
  float st = -1. + .10 * fn + .08 * abs(yy);
  float u = (q.x - st) / max(en - st, .1);
  bS = fn; bB = br; bU = u; bY = yy; bN = vec2(yy * 17. + sd.y * 23., q.x * 1.3 + sd.x * 5.);
  bE = max(abs(yy), smoothstep(.12, 0., u));
  return abs(yy) + .16 * (fn - .5) < 1. && u > 0. && u < 1. && fn > .40 * smoothstep(.45, 1., u);
}
vec4 strokes(vec2 p, float n, float L, float keep, float sky, float fine){
  vec2 id = floor(p * n);
  float seed = L + 1.;
  float best = -1., ba = 1.; vec3 bc = vec3(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    vec2 c = id + vec2(float(i), float(j));
    float r1 = hash(c + seed), r2 = hash(c + seed + 19.19), pr = hash(c + seed + 3.7);
    vec2 ctr = (c + .5 + (vec2(r1, r2) - .5) * .6) / n;
    vec2 tu = vec2(ctr.x / asp + .5, ctr.y);
    vec4 tx = texture2D(T, tu);
    float cloudy = step(.9, tx.a) * step(.45, ctr.y - lift());
    float up = smoothstep(.40, .50, ctr.y - lift()) * (1. - .55 * cloudy);        /* the storm gets more of the small brushes than the open sky */
    float kp = mix(keep, keep * sky, up);
    /* brush size is detail: the small brushes are spent near the house, and the corners stay loose */
    if (L > 2.5) kp *= mix(.4, 1., smoothstep(.95, .2, length(ctr - FOC)));
    float ang = flow(ctr) + (r1 - .5) * .7;
    vec2 fan = ctr - (stormC() + vec2(-.25, -.55) * stormW());                    /* and is swept up and out from below, in one gesture */
    ang = mix(ang, atan(fan.y, fan.x) + (r1 - .5) * .9, cloudy * .8);
    vec3 k = tx.rgb;
    if (fine > .5){
      float e0 = .6 / n;
      vec2 g = vec2(lum(texture2D(T, tu + vec2(e0 / asp, 0.)).rgb), lum(texture2D(T, tu + vec2(0., e0)).rgb)) - lum(k);
      float gm = length(g);
      kp = max(kp, smoothstep(.012, .06, gm));
      ang = mix(ang, atan(g.y, g.x + 1e-6) + 1.5708, smoothstep(.01, .05, gm) * .85 * (1. - .7 * cloudy));
    }
    if (pr > kp) continue;
    vec2 d = (p - ctr) * n;
    float cs = cos(ang), sn = sin(ang);
    d = vec2(cs * d.x + sn * d.y, -sn * d.x + cs * d.y);
    if (pr > best && brush(d / mix(vec2(.84, .52), vec2(.92, .31), up), c + seed)){
      best = pr;
      /* the brush picked up a second colour from beside it; the two run in streaks */
      vec3 k2 = texture2D(T, tu + vec2(-sn / asp, cs) * (.55 / n)).rgb;
      k = mix(k, k2, smoothstep(.38, .62, bB) * .65);
      float body = mix(1., .5, up) * mix(.55, 1.3, smoothstep(.18, .65, lum(k)));   /* thin in the sky and in the darks, loaded in the lights */
      k *= 1. + ((r1 - .5) * .14 + (bS - .5) * .20 - .07 * bU) * body;     /* bristle tracks, paint thinning out */
      /* relief under one raking light from the upper left: the ridge squeezed out along each side of the
         stroke and the grooves the bristles leave are lit or shaded by which way they face */
      float facing = dot(vec2(-sn, cs), vec2(-.66, .75));
      float groove = bS - noise(bN + vec2(1.1, 0.));
      k += body * facing * (.075 * smoothstep(.55, 1., abs(bY)) * sign(bY) + .16 * groove);
      bc = k;
      ba = mix(1., .8, up);
    }
  }
  return vec4(bc, step(0., best) * ba);
}
float dab(vec2 p, vec2 c, vec2 r){ vec2 w = p - c; return smoothstep(1., .5, length(w / r) + (noise(w * 700.) - .5) * .5); }
void main(){
  vec2 fc = gl_FragCoord.xy;
  vec2 u = VIEW.xy + fc / R * VIEW.zw;
  vec2 p = vec2((u.x - .5) * asp, u.y);
  /* the ground coat: thin paint scrubbed along the flow, so no gap between strokes ever shows a flat patch */
  float fa = flow(p);
  vec2 fd = vec2(cos(fa), sin(fa));
  vec2 sc = vec2(dot(p, fd), dot(p, vec2(-fd.y, fd.x)));
  vec2 wob = (vec2(noise(p * 23.), noise(p * 23. + 9.7)) - .5) * .03;
  vec3 col = texture2D(T, u + vec2(wob.x / asp, wob.y)).rgb;
  col *= .96 + .13 * (noise(vec2(sc.x * 7., sc.y * 110.)) - .5) + .08 * (noise(p * 60.) - .5);
  vec4 a;
  FOC = vec2(.14 * asp, gnd(.14 * asp) + lift() + .04);
  for (int L = 0; L < 5; L++){
    float n = 9., kp = 1., sk = 1., fn = 0.;
    if (L == 1){ n = 20.; fn = 1.; }
    if (L == 2){ n = 42.; kp = .8; sk = .46; fn = 1.; }
    if (L == 3){ n = 80.; kp = .42; sk = .08; fn = 1.; }
    if (L == 4){ n = 150.; kp = .03; fn = 1.; }
    a = strokes(p, n, float(L), kp, sk, fn);
    col = mix(col, a.rgb, a.a);
  }

  /* last touches with a small brush */
  float late = 1.;
  if (p.y > .5){                                                    /* stars, where the sky is dark enough */
    vec2 c = floor(p * 40.); float h = hash(c + 7.);
    if (h < .07){
      vec2 ctr = (c + .5 + (vec2(hash(c + 1.3), hash(c + 2.9)) - .5) * .5) / 40.;
      float vis = smoothstep(.34, .20, lum(texture2D(T, vec2(ctr.x / asp + .5, ctr.y)).rgb)) * smoothstep(.5, .75, ctr.y) * .7;
      float tw = .8;
      col = mix(col, vec3(.93, .90, .82), dab(p, ctr, vec2(.0015 + .0013 * hash(c + 5.))) * vis * tw * late);
    }
  }
  vec2 mc = vec2(-.34 * asp, .80 + .08 * lift());                                  /* a thin moon, lit from the sun's side */
  float moon = smoothstep(.021, .019, length(p - mc)) * smoothstep(.019, .022, length(p - mc - vec2(-.009, .007)));
  col = mix(col, vec3(.93, .89, .80) * (.86 + .2 * noise(p * 260.)), moon * late * smoothstep(.2, .5, noise(p * vec2(300., 120.)) + .35) * .9);
  for (int i = 0; i < 3; i++){                                      /* birds, far off: three flecks of dark paint */
    float fi = float(i);
    vec2 bc = vec2(asp * (.07 + .034 * fi + .012 * hash(vec2(fi, 1.))), .715 + .5 * lift() - .013 * fi + .012 * hash(vec2(fi, 2.)));
    vec2 q = p - bc; q = vec2(q.x + q.y * .5, q.y - abs(q.x) * .32);
    col = mix(col, vec3(.14, .15, .19), dab(vec2(q.x, q.y), vec2(0.), vec2(.0052, .0012)) * late * .8);
  }
  vec2 pl = vec2(p.x, p.y - lift());
  float gy = gnd(pl.x);
  if (pl.y < gy - .006 && pl.x > .02 * asp){                        /* flowers, in a few drifts on the open side */
    vec2 gs = vec2(120., 150.); vec2 c = floor(pl * gs); float h = hash(c + 11.);
    float drift = smoothstep(.56, .78, noise(pl * vec2(5., 11.) + 3.));
    if (h < .16 * drift){
      vec2 ctr = (c + .5 + (vec2(hash(c + 1.3), hash(c + 2.9)) - .5) * .5) / gs;
      vec3 fl = hash(c + 4.) < .4 ? vec3(.77, .59, .59) : hash(c + 4.) < .75 ? vec3(.84, .78, .67) : vec3(.59, .57, .71);
      float dep = clamp((gy - pl.y) / gy, 0., 1.);
      col = mix(col, fl * (.80 - .30 * dep), dab(pl, ctr, vec2(.0022, .0019) * (.7 + 1.3 * hash(c + 6.))) * late * .8);
    }
  }
  float hx = .14 * asp;                                             /* and the lit window */
  vec2 wc = vec2(hx + .018, gnd(hx) - .006 + .031);
  col = mix(col, vec3(1., .80, .52) * .9, dab(pl, wc, vec2(.0122, .015)));
  col += vec3(1., .66, .38) * .15 * exp(-length(pl - wc) * 20.);
  gl_FragColor = vec4(col, 1.);
}`;

/* pass 3, every frame: the finished painting is a texture now. Only the things that live are computed: stars, the
   lamp, light on the water, lightning, the pointer's candle, and the dither it arrives in. */
const COMP = NOISE + `
uniform sampler2D P;
uniform vec4 TC;     /* the part of the painted image this canvas shows */
uniform vec2 R;
uniform float prog, cell;
uniform vec3 LIGHT;
uniform vec3 FLASH;
float lum(vec3 c){ return dot(c, vec3(.3, .59, .11)); }
float b2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
float b4(vec2 a){ return b2(.5 * a) * .25 + b2(a); }
float dab(vec2 p, vec2 c, vec2 r){ vec2 w = p - c; return smoothstep(1., .5, length(w / r) + (noise(w * 700.) - .5) * .5); }
void main(){
  vec2 su = gl_FragCoord.xy / R;
  vec2 u = VIEW.xy + su * VIEW.zw;
  vec2 p = vec2((u.x - .5) * asp, u.y);
  vec2 pl = vec2(p.x, p.y - lift());
  vec3 col = texture2D(P, TC.xy + su * TC.zw).rgb;
  if (p.y > .5){                                                    /* stars twinkle */
    vec2 c = floor(p * 40.); float h = hash(c + 7.);
    if (h < .07){
      vec2 ctr = (c + .5 + (vec2(hash(c + 1.3), hash(c + 2.9)) - .5) * .5) / 40.;
      col *= 1. + .45 * sin(t * 1.3 + h * 300.) * dab(p, ctr, vec2(.0015 + .0013 * hash(c + 5.)));
    }
  }
  float hx = .14 * asp;                                             /* the lamp in the window breathes a little */
  if (abs(pl.x - hx) < .2 && pl.y < .5){
    vec2 wc = vec2(hx + .018, gnd(hx) - .006 + .031);
    float breath = .12 * sin(t * 2.3) * sin(t * .83 + 1.);
    col *= 1. + breath * dab(pl, wc, vec2(.0122, .015));
    col += vec3(1., .66, .38) * .17 * breath * exp(-length(pl - wc) * 20.);
  }
  if (pl.y < .262 && pl.y > .08 && abs(pl.x - .27 * asp) < .6){     /* light breaking on the water */
    float glint = smoothstep(.60, .86, noise(vec2(pl.x * 9. + t * .10, pl.y * 130. - t * .05)))
                * exp(-abs(pl.x - .27 * asp) * 5.5) * step(gnd(pl.x) + .004, pl.y) * (1. - smoothstep(.235, .262, pl.y));
    col += vec3(.96, .78, .60) * .20 * glint;
  }
  /* now and then lightning goes off somewhere inside the storm. No bolt: the cloud lights from within, brightest
     through the gaps between its billows, and the whole sky lifts by a breath */
  if (FLASH.z > .002){
    vec4 st = storm(p);
    vec2 sq = (p - stormC()) / stormW() - FLASH.xy;
    float through = .5 + .5 * (1. - clamp(st.z, 0., 1.));
    col += vec3(.60, .64, .92) * FLASH.z * exp(-dot(sq, sq) * 2.6) * smoothstep(-.3, .3, st.w) * through * .5;
    col += vec3(.016, .018, .03) * FLASH.z * smoothstep(.3, .6, u.y);
  }
  /* the pointer carries a small warm light across the canvas, barely there */
  float ld = length(gl_FragCoord.xy - LIGHT.xy) / (cell * 80.);
  float lg = exp(-ld * ld * 2.4) * LIGHT.z;
  col = col * (1. + .19 * lg) + vec3(.05, .037, .019) * lg;
  col += (hash(gl_FragCoord.xy) - .5) * .028;                                    /* tooth of the canvas */
  col *= 1. + .034 * mix(1.3, .45, smoothstep(.2, .7, lum(col))) * sin(gl_FragCoord.x * 2.1) * sin(gl_FragCoord.y * 2.1);   /* the weave */
  vec2 v = uv - .5;
  col *= 1. - dot(v, v) * .18;
  /* arrival: the picture comes up out of the dark canvas as an ordered dither, a few coarse tones first, spreading
     outward from the lit window, then settles into paint */
  if (prog < 1.){
    vec2 foc = vec2(.14 * asp, gnd(.14 * asp) + lift() + .04);
    float th = b4(floor(gl_FragCoord.xy / cell));
    float local = clamp(prog * 2.6 - length(p - foc) / (asp * .5 + .5) * 1.15, 0., 1.);
    float l = lum(col), lv = mix(1.4, 6., smoothstep(.2, .8, local));
    vec3 coarse = col * (floor(l * lv + th) + .25) / lv / max(l, .03);
    col = mix(vec3(.165, .15, .135), mix(coarse, col, smoothstep(.7, 1., local)), step(th * .7 + .02, local * 1.5));
  }
  gl_FragColor = vec4(col, 1.);
}`;

function program(fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
    p["s" + type] = s;
  }
  gl.bindAttribLocation(p, 0, "a");
  gl.linkProgram(p);
  return p;
}
/* On the page the painting itself comes as an image, rendered ahead of time by tools/bake.mjs, and only the light
   pass (COMP) runs here. The motif and the brush strokes (SCENE, PAINT) are compiled only on the bake page.
   Programs are handed to the driver without asking how they went: asking would hold the page until the compile is
   done. Where the browser can say "finished" without waiting, it is polled once a frame. */
const proc = !!opt.procedural, fixedSeed = opt.seed;
const comp = program(COMP), scene = proc && program(SCENE), paint = proc && program(PAINT);
const progs = proc ? [scene, paint, comp] : [comp];
const par = gl.getExtension("KHR_parallel_shader_compile");
const begin = () => {
for (const p of progs) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
  console.error(gl.getProgramInfoLog(p), gl.getShaderInfoLog(p["s" + gl.FRAGMENT_SHADER]));
  return;
}
const loc = (p, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)]));
const US = proc && loc(scene, ["asp", "t"]);
const UP = proc && loc(paint, ["asp", "t", "R", "prog", "cell", "VIEW"]);
const UC = loc(comp, ["asp", "t", "R", "prog", "cell", "LIGHT", "FLASH", "VIEW", "TC"]);

gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

const tex = gl.createTexture(), fbo = gl.createFramebuffer();       // the motif, small
const ptex = gl.createTexture(), pfbo = gl.createFramebuffer();     // the finished painting, at full size
let W = 0, H = 0, TW = 0, TH = 0, dpr = 1, A = 1, view = [0, 0, 1, 1], tc = [0, 0, 1, 1];
let ready = proc, start = performance.now(), group = null, loadedW = 0, wanted = "";
const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
function texParams(filter) {
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
}
/* w = 0 is a group's preview: a few dozen pixels, carried in the manifest, shown until a real file has arrived */
function load(src, w) {
  if (w) wanted = src;
  const img = new Image();
  img.decoding = "async";
  img.onload = () => {
    if (w ? src !== wanted : loadedW || group.tiny !== src) return;
    gl.bindTexture(gl.TEXTURE_2D, ptex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    texParams(gl.LINEAR);
    loadedW = w;
    if (!ready) { ready = true; start = performance.now(); }       /* the arrival starts when there is a picture */
    if (reduce) draw(performance.now());
  };
  img.src = src;
}
/* returns false when the canvas is the size it already was. A phone fires "resize" every time its address bar
   slides away, and redoing the picture for that is what made scrolling past it stutter. */
function resize() {
  dpr = Math.min(devicePixelRatio || 1, proc ? 1.5 : 2);
  const r = canvas.getBoundingClientRect();
  const w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
  if (w === W && h === H) return false;
  W = canvas.width = w;
  H = canvas.height = h;
  if (!proc) {
    /* the rendering whose shape is nearest to this canvas, then the part of it that covers the canvas */
    const ca = W / H;
    let g = opt.bakes[0], best = 1e9;
    for (const b of opt.bakes) { const d = Math.abs(Math.log(ca / (b.A * b.view[2] / b.view[3]))); if (d < best) { best = d; g = b; } }
    const bv = g.view;
    A = g.A;
    let cw, ch;
    if (ca >= A * bv[2] / bv[3]) { cw = bv[2]; ch = A * cw / ca; } else { ch = bv[3]; cw = ch * ca / A; }
    const [fu, fp, ay] = opt.focus || [bv[0] + bv[2] / 2, 0.5, 0];
    const x = Math.min(bv[0] + bv[2] - cw, Math.max(bv[0], fu - cw * fp)), y = bv[1] + (bv[3] - ch) * ay;
    view = [x, y, cw, ch];
    tc = [(x - bv[0]) / bv[2], (y - bv[1]) / bv[3], cw / bv[2], ch / bv[3]];
    /* the smallest file that still has a pixel for every pixel of the canvas (nearly), and that the card can hold */
    const files = g.files.filter((f) => f[0] <= maxTex && f[0] / (A * bv[2] / bv[3]) <= maxTex);
    const need = (W / tc[2]) * 0.9;
    const f = files.find((f) => f[0] >= need) || files[files.length - 1];
    if (f && (g !== group || f[0] > loadedW) && f[1] !== wanted) {
      if (g !== group) { loadedW = 0; if (g.tiny) { group = g; load(g.tiny, 0); } }
      group = g; load(f[1], f[0]);
    }
    return true;
  }
  A = opt.aspect || W / H;                       // the shape of the whole composition
  view = opt.view || [0, 0, 1, 1];
  TW = 1024; TH = Math.max(2, Math.round(1024 / A));
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, TW, TH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  texParams(gl.LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindTexture(gl.TEXTURE_2D, ptex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  texParams(gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, pfbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ptex, 0);
  return true;
}
let sceneDirty = proc;
resize();
let resizeTimer = 0;
addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (!resize()) return; sceneDirty = proc; if (reduce) draw(performance.now()); }, 150);
});

/* The pointer is a small lantern. It follows with a little lag and dims when the hand rests. */
const hero = opt.host;
let aimX = 0, aimY = 0, lightX = 0, lightY = 0, lightOn = 0, movedAt = -1e9;
hero.addEventListener("pointermove", (e) => {
  const r = canvas.getBoundingClientRect();
  aimX = (e.clientX - r.left) * dpr; aimY = (r.bottom - e.clientY) * dpr;
  if (lightOn < 0.02) { lightX = aimX; lightY = aimY; }
  movedAt = performance.now();
});
hero.addEventListener("pointerleave", () => { movedAt = -1e9; });
let onScreen = true;
if ("IntersectionObserver" in window) new IntersectionObserver((e) => { onScreen = e[0].isIntersecting; }).observe(hero);

let flash = null, nextFlash = performance.now() + 6000 + Math.random() * 3000;
function draw(now) {
  if (!ready) return;
  const el = (now - start) / 1000;
  let prog = reduce || !opt.reveal ? 1 : Math.min(1, el / 2.6);
  if (fixedProg !== null) prog = fixedProg;
  const t = fixedSeed + (reduce ? 0 : el);

  if (sceneDirty) {          // the expensive part happens once per size: the motif, then every brush stroke
    sceneDirty = false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, TW, TH);
    gl.useProgram(scene);
    gl.uniform1f(US.asp, A);
    gl.uniform1f(US.t, fixedSeed);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, pfbo);
    gl.viewport(0, 0, W, H);
    gl.useProgram(paint);
    gl.uniform2f(UP.R, W, H);
    gl.uniform1f(UP.asp, A);
    gl.uniform4f(UP.VIEW, view[0], view[1], view[2], view[3]);
    gl.uniform1f(UP.t, fixedSeed);
    gl.uniform1f(UP.prog, 1);
    gl.uniform1f(UP.cell, Math.round(3 * dpr));
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (opt.onBaked) {
      const px = new Uint8Array(W * H * 4);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
      opt.onBaked(px, W, H);
    }
  }

  // every frame after that is a light pass over the finished painting
  lightX += (aimX - lightX) * 0.14; lightY += (aimY - lightY) * 0.14;
  lightOn += ((now - movedAt < 4000 ? 1 : 0) - lightOn) * 0.05;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, W, H);
  gl.useProgram(comp);
  gl.uniform2f(UC.R, W, H);
  gl.uniform1f(UC.asp, A);
  gl.uniform4f(UC.VIEW, view[0], view[1], view[2], view[3]);
  gl.uniform4f(UC.TC, tc[0], tc[1], tc[2], tc[3]);
  gl.uniform1f(UC.t, t);
  gl.uniform1f(UC.prog, prog);
  gl.uniform1f(UC.cell, Math.round(3 * dpr));
  // lightning: every so often, two or three quick pulses somewhere in the cloud
  let fz = 0;
  if (!reduce && opt.weather && prog >= 1) {
    if (!flash && now > nextFlash) {
      flash = { t0: now, x: Math.random() * 1.3 - 0.7, y: 0.15 + Math.random() * 0.35,
        pulses: [[0, 90, 1], [140 + Math.random() * 80, 70, 0.55], [300 + Math.random() * 160, 480, 0.8]].slice(0, Math.random() < 0.3 ? 2 : 3) };
      nextFlash = now + 7000 + Math.random() * 10000;
    }
    if (flash) {
      const dt = now - flash.t0;
      for (const [at, dur, amp] of flash.pulses) if (dt >= at && dt < at + dur) fz = Math.max(fz, amp * Math.pow(1 - (dt - at) / dur, 1.5));
      const end = flash.pulses[flash.pulses.length - 1];
      if (dt > end[0] + end[1]) flash = null;
    }
  }
  if (q.has("flash")) fz = +q.get("flash") || 1;
  gl.uniform3f(UC.FLASH, flash ? flash.x : 0, flash ? flash.y : 0.4, fz);
  // a candle, not a lamp: it gutters a little and never quite holds still
  const fl = reduce ? 1 : 1 + 0.07 * Math.sin(el * 12.7) * Math.sin(el * 5.3 + 1) + 0.045 * Math.sin(el * 23.1 + 2) + 0.03 * Math.sin(el * 41.3);
  const wob = reduce ? 0 : 2.2 * dpr;
  gl.uniform3f(UC.LIGHT, lightX + wob * Math.sin(el * 9.1), lightY + wob * Math.sin(el * 7.3 + 2), lightOn * fl);
  gl.bindTexture(gl.TEXTURE_2D, ptex);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  if (q.has("perf")) { gl.finish(); (window.__ft = window.__ft || []).push(performance.now() - now); if (!window.__ff) window.__ff = performance.now(); }
}
let last = 0;
function loop(now) {
  if (!document.hidden && onScreen && now - last > 30) { last = now; draw(now); }
  requestAnimationFrame(loop);
}
if (reduce) draw(performance.now()); else requestAnimationFrame(loop);
};
const wait = () => {
  if (par && !progs.every((p) => gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR))) return requestAnimationFrame(wait);
  begin();
};
wait();
}

const BAKED = window.BAKED || {};
if (q.has("bake")) {
  /* the bake page (bake.html, driven by tools/bake.mjs): paint one view at an exact pixel size and hand the pixels over */
  const c = document.getElementById("c");
  mount(c, {
    host: c, procedural: true, seed: sky, aspect: +q.get("A"), view: q.get("view").split(",").map(Number),
    onBaked: (px, w, h) => {
      const out = document.createElement("canvas");
      out.width = w; out.height = h;
      const id = new ImageData(w, h);
      for (let y = 0; y < h; y++) id.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      out.getContext("2d").putImageData(id, 0, 0);
      window.__out(out);
    },
  });
} else {
  /* the hero: the whole picture, arriving in dither, with weather. Started after the first frame is on screen, so the
     words are never held back by it. When it has to be cropped, the lit window stays a little right of the middle
     and the sky is what goes. */
  const hero = document.querySelector(".hero");
  if (hero) requestAnimationFrame(() => setTimeout(() => mount(hero.querySelector("canvas"), { host: hero, reveal: true, weather: true, procedural: true, seed: sky }), 0));

  /* the closing frame: the same picture from closer in, on the lit window. Loaded only when it is nearly on screen. */
  const closing = document.querySelector(".closing canvas");
  const cs = BAKED.closing && (BAKED.closing[sky] ? sky : SKIES[0]);
  if (closing && cs && BAKED.closing[cs]) {
    const go = () => mount(closing, { host: closing.parentElement, bakes: BAKED.closing[cs], seed: cs });
    if ("IntersectionObserver" in window) new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); go(); } }, { rootMargin: "700px" }).observe(closing);
    else go();
  }
}
})();
