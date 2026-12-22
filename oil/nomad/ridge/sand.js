/* A desert, rendered the way an offline renderer does it: the camera is still, every frame adds one more sample per
   pixel (a new place inside the pixel, a new point on the sun, a new direction into the sky), and the average settles
   from noise into a picture. What moves (air, blown sand, the light) is drawn over that average in every frame.
   Any number of landscapes come out of the same code: a seed bends the ridge, moves the dunes and the building. */
import { figure, FIGURE_GLSL } from "../figure/figure.js";
import { pacer, within } from "../pace.js";


const COMMON = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec2 R;                 // drawing size
uniform vec4 CAM;               // focal length in heights, horizon (0..1 from the bottom), eye height, width of the frame / 1.6
uniform vec4 B0;                // building: x of its slot, distance, height scale, kind (0: none)
uniform vec4 L0, L1, L2, L3;    // the landscape, see land() below
uniform float FLIP, FT;         // FT: seconds, for the ground itself
float dither(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++){ s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; a *= .5; } return s; }
/* the wind keeps moving the edge: slow bends run along it, small ones over them. It holds still where somebody stands */
uniform float PEOPLE;   // how many walk there: one leads, the others come after
float behind(int i){ float n = float(i); return n * 8. - 1.6 * sin(n * 2.3); }
float still(float z){ float q = max(max(z - L3.w, L3.w - behind(int(PEOPLE) - 1) - z), 0.) / 15.; return 1. - exp(-q * q); }
float bend(float z){ return ((noise(vec2(z * .075 - FT * .055, 3. + FT * .035)) - .5) * 1.9 + (noise(vec2(z * .20 - FT * .17, 7. + FT * .06)) - .5) * .36) * still(z); }
/* the ridge we follow: where its crest is, and how high, at distance z. Worked out once a frame into a row of numbers (CR)
   and read back from there with a smooth curve through them: it is asked for hundreds of times a pixel */
uniform sampler2D CR;
float rawX(float z){
  float a = L0.x + L0.y * smoothstep(18., 95., z) + L0.z * smoothstep(70., 190., z) + L0.w * smoothstep(175., 420., z);
  return (a + 1.1 * sin(z * .062 + L3.x) + .35 * sin(z * .19 + 1. + L3.x * 2.)) * mix(1., CAM.w, .85) + bend(z);
}
float rawY(float z){ return L1.x + L1.y * smoothstep(20., 80., z) + L1.z * smoothstep(75., 330., z) + L1.w * smoothstep(350., 620., z) + .5 * sin(z * .045 + .6 + L3.y) + (noise(vec2(z * .12 - FT * .085, 19.)) - .5) * .5 * still(z); }
/* how softly it turns over the edge, sharp here and worn round there, and how steep the sand lies on the far side */
float rawR(float z){ return mix(.45, .36 + 1.10 * smoothstep(.22, .74, noise(vec2(z * .085 - FT * .03, 31.))), still(z)); }
float rawS(float z){ return .560 + .15 * (noise(vec2(z * .024 - FT * .006, 43.)) - .5) + .035 * (noise(vec2(z * .071 - FT * .012, 47.)) - .5); }
const float CRSTEP = .36;
vec4 crest(float z){ float f = clamp(z / CRSTEP, 1., 2044.), i = floor(f); f -= i; int n = int(i);
  vec4 a = texelFetch(CR, ivec2(n - 1, 0), 0), b = texelFetch(CR, ivec2(n, 0), 0), c = texelFetch(CR, ivec2(n + 1, 0), 0), d = texelFetch(CR, ivec2(n + 2, 0), 0);
  return b + .5 * f * (c - a + f * (2. * a - 5. * b + 4. * c - d + f * (3. * (b - c) + d - a))); }
float crestX(float z){ return crest(z).x; }
float crestY(float z){ return crest(z).y; }
/* across the ridge: a long back to the left, the slip face to the right with a swell or two in it, and one turns into the other */
float ridge(float d, vec4 c){
  float e = max(d, 0.), back = c.y - (.10 * -d + .0052 * d * d / (1. + .012 * abs(d))) * L3.z, slip = c.y - d * c.w / (1. + .0035 * e) - .40 * e / (e + 4.) * sin(e * .15 + c.w * 34.);
  float m = clamp(.5 + .5 * (slip - back) / c.z, 0., 1.); return mix(slip, back, m) - c.z * m * (1. - m);
}
const float HIGH = 2.42;
vec3 feet(int i){ float z = L3.w - behind(i); return vec3(crestX(z) - .95 + .25 * sin(float(i) * 1.7), crestY(z) - .10, z); }
/* a dune across the wind: a long back, an edge, a slip face at the angle sand rests at */
float dune(float u, float c){
  u = fract(u); float h;
  if (u < c){ float s = u / c; h = mix(s * s * (3. - 2. * s), s, .30); } else h = pow(1. - (u - c) / (1. - c), 1.22);
  h = 1. - h; return 1. - sqrt(h * h + .0007);      // the edge is a little worn
}
/* a great dune standing on its own far away: D is where its top is, how high, how long. The crest runs away from us in a bow */
uniform vec4 D0, D1;
float lone(vec2 p, vec4 D){
  if (D.z < 1.) return -1e3;
  vec2 q = p - D.xy; float along = q.y / D.w + .15 * sin(q.y / 90. + D.x), top = D.z * (1. - along * along) - 5. * smoothstep(.4, 1., abs(along)), d = q.x - .30 * q.y + .00070 * q.y * q.y + 7. * (noise(vec2(q.y / 120., D.x)) - .5);
  float back = top - (.20 * -d + .0007 * d * d / (1. + .003 * abs(d))), slip = top - d * .56, k = 2.6, m = clamp(.5 + .5 * (slip - back) / k, 0., 1.); return mix(slip, back, m) - k * m * (1. - m);
}
float sea(vec2 p){
  float far = smoothstep(150., 900., p.y), near = mix(.25, 1., smoothstep(60., 260., p.y));
  vec2 o = L2.xy;
  vec2 w = vec2(noise(p / 310. + o), noise(p / 280. + 7. + o)) - .5;
  vec2 a = p + w * 190., b = p + w.yx * 60. + 30. * (noise(p / 74. + 3. + o + vec2(-FT * .0065, 0.)) - .5);
  float h = dune(dot(a, vec2(.42, .91)) / 340. + o.x * .37 - .014 * sin(FT * .05 + o.y), .74) * mix(7., 40., far) * (.55 + .9 * noise(p / 420. + 11. + o));
  h += dune(dot(b, vec2(.62, .78)) / 104. + .3 + o.y * .37 - .075 * sin(FT * .062 + o.x), .72) * mix(3.2, 11., far) * (.3 + noise(p / 150. + 5. + o));
  h = h * near * L2.z - 2.;
  if (p.y > 150.){ float l = max(lone(p, D0), lone(p, D1)) - 60. * (1. - smoothstep(150., 290., p.y)), k = 9., m = clamp(.5 + .5 * (l - h) / k, 0., 1.); h = mix(h, l, m) + k * m * (1. - m); }
  return h;
}
float ground(vec2 p){
  vec4 cr = crest(p.y); float z = p.y, h = ridge(p.x - cr.x, cr), k = 3.2;
  /* the dunes behind cannot reach up to here, so there is no need to know them */
  float far = smoothstep(150., 900., z), most = mix(.25, 1., smoothstep(60., 260., z)) * L2.z * (mix(7., 40., far) * 1.45 + mix(3.2, 11., far) * 1.3) - 2.;
  if (h > most + k) return h;
  float s = sea(p);
  float m = clamp(.5 + .5 * (h - s) / k, 0., 1.);
  return mix(s, h, m) + k * m * (1. - m);
}
/* what is too small to march: ripples, the tongues of small slides, and one line of footprints along the crest */
uniform float RIP;      // how deep the ripples are, 1 as on the page
float skin(vec2 p, float t, float slipness){
  float z = p.y, d = p.x - crestX(z);
  vec2 q = p + .55 * (vec2(noise(p * .9), noise(p * .8 + 9.)) - .5) + 2.2 * (noise(p * .11) - .5);
  /* ripples lean downwind: a long side, a short one, a sharp top. They fork, fade in patches, and stay off steep ground */
  float x = q.x * 6.2 + q.y * 1.7 - FT * .85, r = .5 + .5 * sin(x + .9 * sin(x * .5 + q.y) + .45 * sin(x + .6)), flat_ = 1. - mix(.97, .64, smoothstep(.40, .72, noise(p * .085 + 21.))) * slipness, patch_ = smoothstep(.18, .62, noise(p * .17 + 2.));
  float h = pow(r, 1.45) * .058 * (.28 + .9 * patch_) * flat_ * (1. - smoothstep(110., 460., t));
  float x2 = q.x * 19. + q.y * 7.5 - FT * 1.9 + 2. * noise(p * 1.7); h += .0075 * (.5 + .5 * sin(x2)) * flat_ * (1. - smoothstep(18., 60., t));
  h *= RIP; h += (fbm(p * 2.3) - .5) * .035;
  h += slipness * smoothstep(-.5, 6., d) * (.15 * (noise(vec2(z * .34 + 2.4 * noise(p * vec2(.10, .16)), d * .11 - FT * .035)) - .5) + .045 * (noise(vec2(z * 1.1 + 2.6 * noise(p * .31), d * .34 + 5. - FT * .09)) - .5)) * (1. - smoothstep(120., 420., t));
  if (z < L3.w - 2. && z > 10. && L2.w > .5){
    float n = z / .82, i = floor(n), side = mod(i, 2.) < .5 ? -.17 : .17;
    vec2 f = vec2(d + 1.05 + side + .3 * sin(z * .13), (fract(n) - .5) * .82) + (vec2(hash(vec2(i, 1.)), hash(vec2(i, 2.))) - .5) * .16;
    float e = length(f * vec2(1.7, .95));
    h += -.085 * smoothstep(.34, .08, e) + .035 * exp(-pow((e - .40) / .12, 2.));
  }
  return h;
}
/* the building, seen flat: distance to its outline in metres, inside is negative. One mass, one slot */
float slot(vec2 q){ return max(abs(q.x) - 8.5, q.y - 330.); }
float mass(vec2 q){
  q /= B0.z;
  float d;
  if (B0.w < 1.5){            // a leaning wedge: a long ramp on one side, nearly upright on the other
    d = max(q.y - 500., max(dot(q - vec2(-540., 0.), normalize(vec2(-500., 330.))), dot(q - vec2(150., 0.), normalize(vec2(500., 40.)))));
    d = max(d, -slot(q));
  } else if (B0.w < 2.5){     // low and broad, with one tower to the side
    d = max(q.y - 300., max(dot(q - vec2(-330., 0.), normalize(vec2(-300., 62.))), dot(q - vec2(300., 0.), normalize(vec2(300., 62.)))));
    d = min(d, max(q.y - 470., max(-262. - q.x + q.y * .06, q.x + 6. + q.y * .06))); d = max(d, -slot(q + vec2(0., 60.)));
  } else if (B0.w < 3.5){     // a ring, more than half out of the sand
    float r = length(q - vec2(0., 150.)); d = max(r - 330., 236. - r);
  } else {                    // one slab with an eye
    d = max(abs(q.x) - 122., q.y - 600.); d = max(d, 21. - length(q - vec2(0., 172.)));
  }
  return d * B0.z;
}
/* how much of the sun's disc shows past the building, seen from p */
float past(vec3 p, vec3 S){
  if (S.z < .02 || B0.w < .5) return 1.;
  float k = (B0.y - p.z) / S.z; if (k < 0.) return 1.;
  vec2 q = p.xy + S.xy * k; float r = max(2., k * .0062);
  return smoothstep(-r, r, mass(vec2(q.x - B0.x, q.y)));
}
uniform float NEAR; uniform vec2 AIM;
float zoom(){ return exp(4.3 * NEAR * NEAR); }
vec2 closer(vec2 uv){ return AIM + (uv - mix(AIM, vec2(.5), smoothstep(.15, .85, NEAR))) / zoom(); }
vec2 back_(vec2 at){ return (at - AIM) * zoom() + mix(AIM, vec2(.5), smoothstep(.15, .85, NEAR)); }
vec3 eye(){ return vec3(0., CAM.z, 0.); }
vec3 look(vec2 uv){ return normalize(vec3((uv.x - .5) * FLIP * R.x / R.y, uv.y - CAM.y, CAM.x)); }
vec2 project(vec3 p){ p -= eye(); return vec2(FLIP * p.x / p.z * CAM.x * R.y / R.x + .5, p.y / p.z * CAM.x + CAM.y); }
`;
const QUAD = `#version 300 es
in vec2 a; out vec2 uv; void main(){ uv = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`;

/* heights in two maps, near and far: rays towards the light and the sky are walked in these */
const CREST = COMMON + `out vec4 o; void main(){ float z = (gl_FragCoord.x - .5) * CRSTEP; o = vec4(rawX(z), rawY(z), rawR(z), rawS(z)); }`;
const HEIGHTS = COMMON + `in vec2 uv; out vec4 o; uniform vec4 BOX; void main(){ o = vec4(ground(BOX.xy + uv * BOX.zw), 0., 0., 1.); }`;
const MAPS = `uniform sampler2D HN, HF; uniform vec4 BN, BF;
float hgt(vec2 p){ vec2 a = (p - BN.xy) / BN.zw, b = (p - BF.xy) / BF.zw;
  if (all(greaterThan(a, vec2(.004))) && all(lessThan(a, vec2(.996)))) return textureLod(HN, a, 0.).r;
  return textureLod(HF, clamp(b, .001, .999), 0.).r; }`;

/* the nearest thing around each pixel at the last look: where the next look starts from */
const START = COMMON + `in vec2 uv; out vec4 o; uniform sampler2D G;
void main(){ float m = 1e6; ivec2 c = ivec2(gl_FragCoord.xy), top = ivec2(R) - 1; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) m = min(m, texelFetch(G, clamp(c + ivec2(i, j), ivec2(0), top), 0).z); o = vec4(m, 0., 0., 1.); }`;

/* what the pixel sees. The first pass walks the whole way; later ones start just in front of what was there last time */
const HIT = COMMON + `in vec2 uv; layout(location = 0) out vec4 o; layout(location = 1) out vec4 o2;
uniform sampler2D G; uniform float FIRST; uniform vec2 JIT;
void main(){
  vec3 E = eye(), D = look(uv + JIT / R);
  float t = 6., far = 5200.; bool gone = false;
  if (FIRST < .5){ float m = textureLod(G, uv, 0.).r; if (m > 9e4){ o = vec4(0., 1., 99999., 0.); o2 = vec4(0.); return; } t = max(6., m * .9965 - .12); }
  float last = t, ga = 0., gb = 0.;      // how far above the ground it is, before and after it goes in
  for (int i = 0; i < 520; i++){
    vec3 p = E + D * t; float g = p.y - ground(p.xz);
    if (g < .0006 * t){ gb = g; break; }
    last = t; ga = g; t += max(g * .42, .0011 * t);
    if (t > far || (D.y > 0. && p.y > 95.)){ gone = true; break; }
  }
  if (gone){ o = vec4(0., 1., 99999., 0.); o2 = vec4(0.); return; }
  float lo = last, hi = t;
  if (gb < 0. && lo < hi){ for (int i = 0; i < 2; i++){ float m = mix(lo, hi, clamp(ga / (ga - gb), .05, .95)); vec3 p = E + D * m; float g = p.y - ground(p.xz); if (g < 0.){ hi = m; gb = g; } else { lo = m; ga = g; } } hi = mix(lo, hi, ga / (ga - gb)); }
  t = hi;
  vec3 p = E + D * t;
  float e = max(.02, .0011 * t);
  vec2 dx = vec2(e, 0.), dz = vec2(0., e);
  float gx = (ground(p.xz + dx) - ground(p.xz - dx)) / (2. * e), gz = (ground(p.xz + dz) - ground(p.xz - dz)) / (2. * e);
  float slip = smoothstep(.27, .56, length(vec2(gx, gz))), f = max(.010, .0008 * t);
  float s0 = 0., sx = 0., sz = 0., fade = 1. - smoothstep(160., 700., t);
  if (fade > 0.){ s0 = skin(p.xz, t, slip); sx = (skin(p.xz + vec2(f, 0.), t, slip) - s0) / f; sz = (skin(p.xz + vec2(0., f), t, slip) - s0) / f; }
  o = vec4(gx + sx * fade, gz + sz * fade, t, 1.); o2 = vec4(slip, p.y, s0, 1.);
}`;

/* averages that do not depend on the light: slope, distance, how much sky the place sees */
const SHAPE = COMMON + MAPS + `in vec2 uv; layout(location = 0) out vec4 o; layout(location = 1) out vec4 o2;
uniform sampler2D G, G2; uniform vec2 JIT; uniform float N;
void main(){
  vec4 g = texture(G, uv), g2 = texture(G2, uv);
  if (g.w < .5){ o = vec4(0.); o2 = vec4(0.); return; }
  vec3 p = eye() + look(uv + JIT / R) * g.z, n = normalize(vec3(-g.x, 1., -g.y));
  /* one ray into the sky, more of them straight out of the ground than along it */
  float u = fract(dither(gl_FragCoord.xy) + N * .61803), w = fract(dither(gl_FragCoord.yx + 91.) + N * .75488), a = 6.2832 * u, z = 2. * w - 1.;
  vec3 d = normalize(n + vec3(sqrt(max(0., 1. - z * z)) * vec2(cos(a), sin(a)), z).xzy * .999); d.y = abs(d.y) + .02;
  float s = .5 + .0016 * g.z, open = 1.; p.y += .06 + .0014 * g.z;
  for (int i = 0; i < 18; i++){ vec3 q = p + d * s; float h = q.y - hgt(q.xz); if (h < 0.){ open = 0.; break; } if (q.y > 95.) break; s += max(h * .7, .35 + s * .22); }
  /* where the pixel is sky all of this is 0, so after averaging w is how much of it is ground, and the rest is scaled by that */
  o = vec4(g.x, g.y, exp(-g.z / 900.), 1.);
  o2 = vec4(open, g2.x, g2.y / 100., clamp(.5 + g2.z * 9., 0., 1.));
}`;
/* averages that do: r sunlight that lands, g the haze in front that the sun reaches, b the bare shadow */
const LIGHT = COMMON + MAPS + `in vec2 uv; out vec4 o;
uniform sampler2D G; uniform vec3 SUN; uniform vec2 JIT; uniform float N, K;
void main(){
  vec4 g = texture(G, uv); vec3 E = eye(), D = look(uv + JIT / R);
  float j0 = dither(gl_FragCoord.xy + 7.), j1 = dither(gl_FragCoord.yx + 37.), u = fract(j0 + N * .61803), w = fract(j1 + N * .75488);
  float lit = 0., direct = 0.;
  if (g.w > .5){
    vec3 p = E + D * g.z, n = normalize(vec3(-g.x, 1., -g.y));
    /* a point on the sun: wide, because there is dust in front of it */
    vec3 X = normalize(cross(SUN, vec3(0., 1., 0.))), Y = cross(X, SUN), S = normalize(SUN + (X * cos(6.2832 * u) + Y * sin(6.2832 * u)) * sqrt(w) * .011);
    /* start from the map the ray is walked in, a hair above it: with a low sun every bit of height lets light over the crests */
    float hair = .018 + .00022 * g.z; p.y = mix(hgt(p.xz), p.y, .25) + hair; float s = .15 + .35 * w, best = 1.;
    for (int i = 0; i < 40; i++){
      vec3 q = p + S * s; float d = q.y - hgt(q.xz);
      best = min(best, .5 + .5 * d / (.4 * hair + mix(.006, .016, K) * s)); if (best < .02 || q.y > 95.) break;
      s += clamp(d * .6, .18 + s * .032, 60.);
    }
    lit = mix(clamp(best, 0., 1.), .22, .85 * smoothstep(800., 2000., g.z));     // far off, crests are thinner than a pixel
    float nl = dot(n, SUN), diff = max(0., mix(nl, sqrt(max(nl, 0.)), mix(.28, .05, K)));      // sand scatters light back, it does not fall off like paint; from a low sun that would light what is turned away
    float rim = pow(1. - max(dot(n, -D), 0.), 4.) * pow(max(dot(D, SUN), 0.), 3.);
    lit *= mix(1., past(p, S), .66); direct = lit * (diff + rim * 1.5 * K);
  }
  float T = g.w > .5 ? min(g.z, 2600.) : 2600., sum = 0., ws = 0.;
  for (int i = 0; i < 10; i++){ float f = (float(i) + u) / 10.; vec3 p = E + D * T * f * f; sum += f * past(p, SUN); ws += f; }
  o = vec4(direct, sum / max(ws, .01), lit, 1.);
}`;

const LIGHTS = `
uniform vec3 SUN, SUNC, SKYC, HAZE, AWAY, GLOW, TOP, SANDC; uniform float K, TIME, GUST, DENS;
float smoke(vec2 p){ return textureLod(NOISE, p / 256., 0.).r; }
float cloud(vec2 p){ return .5 * smoke(p) + .27 * smoke(p * 2.1 + 31.) + .15 * smoke(p * 4.3 + 77.) + .08 * smoke(p * 8.9 + 13.); }
float phase(float c, float g){ return (1. - g * g) / pow(max(1. + g * g - 2. * g * c, .0004), 1.5); }
/* the colour of the air in direction D: bone by day; at dusk ember round the sun, and slate away from it and above */
vec3 air(vec3 D){
  float c = dot(D, SUN), up = max(D.y, 0.), off = 1. - exp(-max(0., acos(clamp(c, -1., 1.)) - .06) * 3.4);
  vec3 base = mix(mix(HAZE, AWAY, off), TOP, 1. - exp(-up * 5.2));
  return base + GLOW * (mix(.055 * phase(c, .72), .032 * phase(c, .80), K) + .010 * phase(c, .93));
}
/* where sand runs over the ground: long thin snakes, in gusts */
float gusts(vec2 p){ return smoothstep(.41, .63, cloud(vec2(p.x * .55 - TIME * 3.2, p.y * .55 + 40.))) * GUST; }
float snakes(vec2 p){ float wob = 2.4 * cloud(vec2(p.x * .7 - TIME * 4., p.y * 1.1)); return cloud(vec2(p.x * 1.15 - TIME * 13., (p.y + wob) * 9.)) * .6 + .4 * smoke(vec2(p.x * 5. - TIME * 62., (p.y + wob) * 34.)); }`;

const VIEW = COMMON + `in vec2 uv; out vec4 o;
uniform sampler2D A1, A2, S, G, NOISE; uniform float NG, CLEAR; uniform vec4 M0, M1; uniform sampler2D FS; uniform mat4 FM;` + FIGURE_GLSL + LIGHTS + `
/* the ground was worked out for the far view: from nearer it is read with a smooth curve, or its edges come in steps */
vec4 big(sampler2D t, vec2 u, float Z){ if (Z < 1.4) return texture(t, u);
  vec2 n = vec2(textureSize(t, 0)), q = u * n - .5, f = fract(q); q -= f; vec2 f2 = f * f, f3 = f2 * f, w0 = (1. - 3. * f + 3. * f2 - f3) / 6., w1 = (4. - 6. * f2 + 3. * f3) / 6., w3 = f3 / 6., w2 = 1. - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, h0 = (q - .5 + w1 / g0) / n, h1 = (q + 1.5 + w3 / g1) / n;
  return g0.y * (g0.x * texture(t, h0) + g1.x * texture(t, vec2(h1.x, h0.y))) + g1.y * (g0.x * texture(t, vec2(h0.x, h1.y)) + g1.x * texture(t, h1)); }
void main(){
  vec2 pos = uv; float Z = zoom(), clear_ = smoothstep(.06, .78, NEAR);
  #define uv at_
  vec2 at_ = closer(pos);
  vec3 E = eye(), D = look(uv);
  vec4 a1 = big(A1, uv, Z), a2 = big(A2, uv, Z), s = big(S, uv, Z);
  vec3 A = air(D); float cs = dot(D, SUN);
  /* behind everything: air, the sun soft through dust, the building */
  float disc = exp(-pow(acos(clamp(cs, -1., 1.)) / .0078, 3.));
  vec3 c = A + SUNC * disc * mix(26., 10., K);
  /* moons: lit from where the sun is, seen through the same dust */
  for (int i = 0; i < 2; i++){
    vec4 M = i == 0 ? M0 : M1; if (M.z <= 0.) continue;
    vec2 q = (uv - M.xy) * vec2(R.x / R.y, 1.) / M.z; q.x *= FLIP; float r2 = dot(q, q), px = 1.2 / (R.y * M.z);
    float on = 1. - smoothstep(1. - px, 1. + px, sqrt(r2)); if (on <= 0.) continue;
    vec3 n = vec3(q, -sqrt(max(0., 1. - r2))); float sea_ = smoothstep(.42, .62, cloud(q * 1.7 + float(i) * 5.)), pits = cloud(q * 6. + 9.);
    vec2 from = normalize((project(eye() + SUN * 900.) - M.xy) * vec2(R.x / R.y, 1.)); from.x *= FLIP;
    float day = max(0., dot(n, normalize(vec3(from, mix(-.75, -.30, K))))); day = pow(day, .8) * (1. - .34 * sea_) * (.8 + .4 * pits);
    c = c + on * mix(vec3(.30, .30, .29), vec3(.62, .50, .38), K) * day * mix(.62, .80, K) * M.w;
  }
  if (B0.w > .5){
    float ts = B0.y / D.z; vec3 q = E + D * ts; q.x -= B0.x; float px = ts / (CAM.x * R.y * Z), d = mass(q.xy);
    float cov = smoothstep(px * .7, -px * .7, d);
    if (cov > 0.){
      vec2 h = q.xy / B0.z;
      /* worn stone: courses you can only just make out, and one face turned to the side */
      float grain = cloud(h * vec2(.42, .13)) - .5, course = smoothstep(.0, .06, abs(fract(h.y / 52.) - .5) - .44);
      float turn = B0.w < 1.5 ? smoothstep(2., -2., dot(h - vec2(-292., 0.), normalize(vec2(500., -120.)))) : 0.;
      float face = mix(1., mix(1.75, .62, smoothstep(-.2, .5, SUN.z)), turn);
      /* from near: one casting on top of another, a hair of shadow between them, and long marks where sand has run down */
      float ln = max(px * 1.1 / B0.z, .10), jy = abs(fract(h.y / 26. + .5) - .5) * 26., cut = smoothstep(ln * 1.8, ln * .6, jy) * smoothstep(.05, .5, clear_);
      grain += clear_ * (.62 * (cloud(vec2(h.x * .34, h.y * .022) + 60.) - .5) + .80 * (cloud(h * vec2(1.1, .8) + 20.) - .5) + .35 * (cloud(h * 7.) - .5) + .22 * (hash(vec2(floor(h.y / 26. + .5), 3.)) - .5));
      vec3 stone = SANDC * .27 * (SKYC * 1.15 + SUNC * .05 * max(0., -SUN.z)) * face * (1. + .4 * grain) * (1. - .22 * course) * (1. - .5 * cut);
      stone += SUNC * .020 * K * exp(-abs(d) / 9.) * step(abs(h.x), 40.);        // the walls of the slot catch the sun
      float thick = 1. - exp(-ts * mix(1., CLEAR, clear_) * DENS * (1.05 * exp(-max(q.y, 0.) / 190.) + mix(.41, .40, K)));
      /* the marks have to be laid over the haze as well, or the air in front would drown them */
      vec3 built = mix(stone, A * mix(1., .80, K), thick) * (1. - clear_ * mix(.13, .24, K) * cut) * (1. + clear_ * .26 * (1. - thick * .6) * grain);
      c = mix(c, built, cov);
    }
  }
  c *= mix(1., s.g, .62 * K);
  float cover = a1.w;
  if (cover > .002){
    float t = -900. * log(clamp(a1.z / cover, 1e-6, 1.)), y = a2.z / cover * 100., slip = a2.y / cover, sky = a2.x / cover, high = a2.w / cover;
    vec3 p = E + D * t, N = normalize(vec3(-a1.x / cover, 1., -a1.y / cover)), V = -D, H = normalize(V + SUN);
    float direct = s.r / cover, lit = s.b / cover;
    /* the shadow of whoever walks there, and the dark where they stand */
    if (L2.w > .5 && abs(p.z - L3.w + 30.) < 95.) for (int i = 0; i < int(PEOPLE); i++){ vec3 q = (p - feet(i)) / HIGH; q.y *= .10;      /* laid along the ground: over a crest that falls away it would miss the sand */
      if (dot(q, q) > 520.) continue; vec2 k = figureShade(FS, FM, q, .012 + .0016 * length(q)); direct *= k.x; lit *= k.x; sky *= k.y; }
    /* the heavier, darker grains gather in the hollows */
    vec3 alb = SANDC * (.86 + .28 * smoke(p.xz * .9)) * mix(1., .93, slip) * (1. - .10 * smoothstep(.45, .75, cloud(p.xz * vec2(3.1, 1.2))) * (1. - slip));
    /* every pixel is a grain: a little lighter or darker than its neighbour, and tilted its own way, which shows most where
       the light only grazes. Close by a grain is wider than a pixel */
    float big = mix(2., 1., smoothstep(24., 70., t)), near = 1. - .55 * smoothstep(60., 420., t);
    vec2 cell = floor(gl_FragCoord.xy / big); float gt = dither(cell + 401.) - .5, tilt = dither(cell + 907.) + dither(cell.yx + 211.) - 1.;
    alb *= (1. + .30 * gt * near) * mix(.76, 1.09, high);
    direct *= max(0., 1. + tilt * near * mix(.75, .26, smoothstep(.05, .7, direct)));
    vec3 L = SUNC * direct + (SKYC * (.42 + .58 * (.5 + .5 * N.y)) + SUNC * .10 * SANDC * max(0., .5 - .35 * N.y)) * mix(.34, 1., sky);
    /* what lies in the shade is lit by all the sand around it that does not */
    L += SUNC * SANDC * mix(.080, .010, K) * sky * (1. - smoothstep(0., .55, direct));
    L += GLOW * .13 * max(0., dot(N, normalize(vec3(SUN.x, .25, SUN.z)))) * sky;
    vec3 g = alb * L;
    vec2 gp = floor(gl_FragCoord.xy); vec3 gn = normalize(N + (vec3(dither(gp + 3.), dither(gp + 71.), dither(gp + 137.)) - .5) * 1.5);
    /* here and there a grain catches the sun: in the colour of its sand, and only where the sand is in the sun itself */
    g += SUNC * SANDC * lit * step(.955, dither(gp + 29.)) * pow(max(dot(gn, H), 0.), 60.) * 2.1 * mix(.15, 1., smoothstep(.02, .22, direct)) * (1. - smoothstep(50., 260., t));
    float run = smoothstep(.44, .68, snakes(p.xz)) * gusts(p.xz) * (1. - slip) * (1. - smoothstep(160., 760., t));
    g = mix(g, SANDC * 1.30 * (SUNC * lit * (.42 + .10 * phase(cs, .55) * K) + SKYC * 1.1), min(.8, run * .66));
    float yy = max(y - 4., 0.), dd = DENS * (exp(-yy / 42.) * .8 + .42) * (1. + .85 * (cloud(vec2(p.x * .05 - TIME * .7, p.z * .02)) - .5));
    g = mix(g, A * mix(1., .30 + .70 * s.g, .75 * K), 1. - exp(-pow(t * dd, 1.18)));
    c = mix(c, g, cover);
  }
  o = vec4(c, 1.);
}`;

/* grains are worked out from their age alone, so there is no state to keep. KIND 0: hair-thin streaks torn off the
   crest; 1: wide soft puffs, the body of that veil; 2: sand running low over the open ground, up to the crest */
const GRAIN_V = COMMON + MAPS + `layout(location = 0) in vec2 a; out vec2 q; out vec4 col;
uniform sampler2D G, S, A1, NOISE; uniform float KIND, LEAN;` + LIGHTS + `
uvec4 pcg(uvec4 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; v ^= v >> 16u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; return v; }
vec4 rnd(uint i, uint j){ return vec4(pcg(uvec4(i, j, i ^ 77u, 5u)) >> 8u) / 16777216.; }
vec3 torn(float z0, vec4 r, float age, float t0){
  float U = mix(6.5, 11.5, r.x) * (1. + .25 * LEAN), wob = t0 * .25;
  vec4 c = crest(z0); vec3 p = vec3(c.x - .4 * r.w, ridge(-.4 * r.w, c) + .02, z0);
  /* most of it hugs the edge and pours down the far side; a little is lifted off and carried */
  float lift = r.y * r.y * r.y * r.y, up = (.10 + 2.2 * lift) * (.6 + .8 * GUST);
  p.x += U * age * mix(.55, 1. - .10 * age, smoothstep(.02, .4, lift));
  p.y += up * (1. - exp(-age * 1.7)) - (.34 + .5 * r.z) * age * age * mix(1.1, .55, lift);
  /* the air rolls in long slow bends, and neighbours go the same way */
  p.z += 3.2 * age * (smoke(vec2(z0 * .22 + wob, p.x * .16 - wob * 2.)) - .5);
  p.y += .9 * smoothstep(0., 1.2, age) * (smoke(vec2(p.x * .30 - wob * 5., z0 * .30 + 50.)) - .5) * age;
  c = crest(p.z); p.y = max(p.y, ridge(p.x - c.x, c) + .05 + .30 * r.z * age);
  return p;
}
vec3 running(vec4 r, vec4 r2, float age){
  float z = mix(13., 330., pow(r2.z, 1.9)), wide = 26. + z * .5, x = crestX(min(z, 420.)) + (r.y < .45 ? -.55 * pow(r2.w, 1.7) * wide : (r2.w * 2.3 - 1.75) * wide) + mix(9., 14.5, r.x) * age;
  z += 1.3 * sin(x * .11 + z * .3); float hop = fract(age * mix(2., 4., r.y) + r.z);
  return vec3(x, hgt(vec2(x, z)) + .03 + mix(.05, .34, r.w * r.w) * 4. * hop * (1. - hop), z);
}
/* a slide: starts somewhere under the crest, runs down the slip face, spreads, and stops */
vec3 slide(vec4 r, vec4 r2, float age, out float g){
  float n = floor(r2.x * 46.), per = 4.5 + 5. * hash(vec2(n, 3.)), u = TIME / per + hash(vec2(n, 5.)), k = floor(u), f = fract(u) * per;
  float z = mix(15., 210., pow(hash(vec2(n, k + 11.)), 1.7)), wide = mix(.5, 1.9, hash(vec2(n, k + 23.))), top = 1. + 7. * hash(vec2(n, k + 31.)) * hash(vec2(n, 1.));
  float front = top + 15. * (1. - exp(-f * .34)), lag = r2.y * (front - top), d = front - lag + .35 * sin(TIME * (1. + 3. * r.x) + r.y * 6.3);
  float side = (r2.z + r2.w - 1.) * wide * (.45 + .10 * d); z += side + .3 * sin(d * .8 + n);
  g = smoothstep(0., .5, f) * smoothstep(per, per * .5, f) * (1. - .75 * r2.y) * step(front, 40.);
  vec2 q = vec2(crestX(z) + d, z); return vec3(q.x, hgt(q) + .02 + .09 * r.w * r.w * abs(sin(TIME * (5. + 9. * r.x) + r.z * 6.3)), z);
}
void main(){
  bool down = KIND > 2.5, low = KIND > 1.5, puff = KIND > .5 && !low;
  /* streaks are lines, two ends each; only puffs have corners */
  uint id = (puff ? uint(gl_InstanceID) : uint(gl_VertexID) >> 1u) + uint(KIND) * 900000u; float end = float(gl_VertexID & 1) * 2. - 1.;
  vec4 r = rnd(id, 1u), r2 = rnd(id, 2u);
  float life = low ? mix(.5, 1.3, r2.x) : mix(.9, 3.1, r2.x) * (puff ? 1.35 : 1.), u = TIME / life + r2.y * 7.3, age = fract(u) * life, t0 = TIME - age;
  uint n = uint(floor(u));
  vec3 p, p2; float g, z0 = 0.;
  if (down){ age = life * .3; float g1; p = slide(r, r2, 0., g); p2 = p + vec3(.075, -.045, 0.) * (1. - r2.y * .7); if (g < .02){ gl_Position = vec4(2., 2., 2., 1.); return; } }
  else if (low){ vec4 r3 = rnd(id, 7u + n); vec4 at = vec4(r2.xy, r3.xy); p = running(r, at, age);
    float d = p.x - crestX(p.z), there = d < 0. ? 1. : smoothstep(38., 52., d);
    /* most of them are in still air at any moment: find that out before the expensive part */
    g = there > 0. ? gusts(p.xz) * there : 0.; if (g < .02){ gl_Position = vec4(2., 2., 2., 1.); return; }
    g *= smoothstep(.42, .66, snakes(p.xz)); p2 = running(r, at, age + .024); }
  else {
    z0 = mix(puff ? 42. : 17., 430., pow(rnd(id, 3u + n).x, 1.6));
    /* it comes over in ribbons, which last, and wander along the edge */
    g = smoke(vec2(z0 * 1.5 - t0 * .9, t0 * .55)) * .55 + .45 * smoke(vec2(z0 * 5.2 - t0 * 2.2, 90. + t0 * .8));
    g = smoothstep(.50 - .24 * GUST, .76, g); p = torn(z0, r, age, t0); p2 = torn(z0, r, age + .028, t0);
  }
  vec2 s = project(p), s2 = project(p2); float dist = p.z;
  float ages = smoothstep(0., low ? .15 : .06, age) * (1. - smoothstep(low ? .6 : .35, 1., age / life));
  if (g * ages < .01 || s.x < -.1 || s.x > 1.1 || s.y < -.1 || texture(G, clamp(s, 0., 1.)).z < dist - (low ? 1.2 : .4)){ gl_Position = vec4(2., 2., 2., 1.); return; }
  float fog = exp(-pow(dist * DENS * .8, 1.18));
  /* lit where it is above the shadow of its own ridge */
  float tanE = SUN.y / max(length(SUN.xz), .05), side = dot(normalize(SUN.xz + 1e-4), vec2(-1., 0.));
  vec4 cr = crest(p.z); float over = p.y - cr.y + .25 * cr.z, dx = p.x - cr.x, lit = low || down ? textureLod(S, s, 0.).b / max(textureLod(A1, s, 0.).w, .05) : side < .05 ? 1. : smoothstep(-.5, .5, over + dx * tanE / side);
  vec3 D = normalize(p - eye()); float ph = mix(.36, .24, K) + mix(.10, .085, K) * phase(dot(D, SUN), .62);
  vec3 c = SANDC * (puff ? 1.25 : .62 + 1.5 * r.z * r.z) * (SUNC * lit * ph + SKYC * .75);
  float px = 1. / R.y; vec2 dir = (s2 - s) * vec2(R.x / R.y, 1.); float len = length(dir); dir = len > 1e-6 ? dir / len : vec2(1., 0.); vec2 nor = vec2(-dir.y, dir.x);
  float w, l, alpha;
  if (puff){ float rad = (.12 + .95 * age) * (.45 + .9 * r.y); w = rad / dist * CAM.x * .42; l = w * mix(3.6, 7.5, r.z) * mix(1.6, 1., clamp(age, 0., 1.)); alpha = mix(.105, .040, K) * g * ages * smoothstep(20., 60., dist); }
  else { float grain = min(mix(.004, .011, r.x * r.x) / dist * CAM.x, px * 1.1); w = max(grain, px * .5); l = max(len * mix(.16, .42, r.y), w); alpha = min(1., mix(1.7, 4.6, smoothstep(30., 260., dist)) * grain / w) * g * ages * (down ? .75 : low ? .36 : mix(.60, .40, K)) * mix(1., .72, K); }
  /* the traveller walks in a lull, or the dust would hide them */
  if (L2.w > .5){ vec2 k = vec2(R.x / R.y, 1.), a_ = project(feet(0) + vec3(0., 1.2, 0.)) - s, b_ = project(feet(int(PEOPLE) - 1) + vec3(0., 1.2, 0.)) - s - a_, m = a_ + b_ * clamp(-dot(a_ * k, b_ * k) / max(dot(b_ * k, b_ * k), 1e-6), 0., 1.); alpha *= smoothstep(.016, .060, length(m * vec2(R.x / R.y, 1.))); }
  q = puff ? a : vec2(0.); col = vec4(mix(air(D), c, fog), alpha * mix(.4, 1., fog));
  vec2 pos = back_(s) + (puff ? dir * a.x * l + nor * a.y * w : dir * end * l) * vec2(R.y / R.x, 1.);
  gl_Position = vec4(pos * 2. - 1., 0., 1.);
}`;
const GRAIN_F = `#version 300 es
precision highp float; in vec2 q; in vec4 col; out vec4 o; uniform float KIND;
void main(){ float a = KIND > .5 && KIND < 1.5 ? pow(max(0., 1. - dot(q, q)), 1.6) : .72; a *= col.a; o = vec4(col.rgb * a, a); }`;

const DOWN = COMMON + `in vec2 uv; out vec4 o; uniform sampler2D T; uniform vec2 STEP;
void main(){ vec3 c = texture(T, uv).rgb * .25; for (int i = 0; i < 4; i++){ vec2 d = vec2(i < 2 ? -1. : 1., (i & 1) == 0 ? -1. : 1.); c += texture(T, uv + d * STEP).rgb * .1875; } o = vec4(min(c, vec3(12.)), 1.); }`;
/* the negative, developed. While SEEN is small the picture is still arriving: each cell has had only so many samples,
   some none yet, and the ones it has had land near where they belong, closer every time */
const LAST = COMMON + `in vec2 uv; out vec4 o; uniform sampler2D T, B1, B2, B3; uniform float K, TIME, EXPO, SEEN, CELL; uniform vec3 PAPER, DOOR, SUNC, SKYC; uniform sampler2D G, WHO; uniform vec4 FB; uniform float MIST;` + FIGURE_GLSL + `
/* how much sand stands in front of a place at distance z, smooth also when the picture is enlarged */
float infront(vec2 uv, float z){ vec2 n = vec2(textureSize(G, 0)), q = uv * n - .5, f = fract(q); ivec2 i = ivec2(floor(q)); vec4 d = vec4(texelFetch(G, i, 0).z, texelFetch(G, i + ivec2(1, 0), 0).z, texelFetch(G, i + ivec2(0, 1), 0).z, texelFetch(G, i + 1, 0).z); d = step(d, vec4(z - 1.2)); return mix(mix(d.x, d.y, f.x), mix(d.z, d.w, f.x), f.y); }
vec3 film(vec3 x){ x *= EXPO; vec3 a = x * (2.35 * x + .06), b = x * (2.05 * x + .74) + .12; return clamp(a / b, 0., 1.); }
void main(){
  /* walking up to the slot: the same picture from closer and closer, until there is only the light in it */
  vec2 at = uv; float have = 1., est = 1.; const float P = .10;
  if (SEEN < 11.){
    vec2 cell = floor(gl_FragCoord.xy / CELL); 
    float N = exp2(max(0., SEEN - 1.4 * (FLIP > 0. ? uv.x : 1. - uv.x))) - .9; int full = int(min(N, 28.)); float got = step(1. - P * fract(min(N, 28.)), dither(cell + 700.));
    for (int i = 0; i < full; i++) got += step(1. - P, dither(cell + float(i) * 23.7 + 40.));
    have = got > 0. ? 1. : smoothstep(5.0, 6.6, SEEN);
    float few = got / max(P * min(N, 28.), .05) * (1. - pow(1. - P, max(min(N, 28.), 1.))), many = 1. + (dither(cell + 311.) + dither(cell + 517.) - 1.) * 2.4 * sqrt((1. - P) / (P * max(N, 1.)));
    est = mix(1., max(0., mix(few, many, smoothstep(12., 40., N))), .7);
    float a = 6.2832 * dither(cell + 211.), rad = sqrt(dither(cell + 97.)) * 90. * exp(-SEEN * .75); at += vec2(cos(a), sin(a)) * rad * CELL / R;
  }
  vec3 m = texture(T, at).rgb; const vec3 W = vec3(.3, .55, .15);
  /* somebody, walking away. Drawn here and not with the sand, so that they are as sharp from near as from afar */
  if (FB.z > 0.) for (int i = 0; i < int(PEOPLE); i++){
    vec3 F = feet(i); float zoom_ = zoom(), tall = HIGH * (i == 0 ? 1. : .955 + .05 * sin(float(i) * 4.)) / F.z * CAM.x; vec2 q = (closer(at) - project(F)) * vec2(R.x / R.y, 1.) / tall; q.x *= FLIP;
    if (abs(q.x) > .8 || q.y < -.06 || q.y > 1.1) continue;
    vec4 f = figureAt(WHO, FB, q, mix(1., 2.2, smoothstep(1.3, 3., zoom_)) / (tall * R.y * zoom_)); if (f.a < .002) continue;
    vec3 cloth = vec3(.112, .092, .074) * (SUNC * (f.r + f.b) + SKYC * f.g * 1.1);
    m = mix(m, mix(cloth, texture(B1, at).rgb, MIST), f.a * (1. - infront(closer(at), F.z)));
  }
  vec3 bloom = texture(B1, at).rgb * .3 + texture(B2, at).rgb * .35 + texture(B3, at).rgb * .35;
  vec3 c = m + (bloom - m) * mix(.09, .15, K) + max(bloom - 1.1, 0.) * vec3(.34, .16, .07) * (1. - .75 * smoothstep(.3, .8, NEAR));
  c *= est; c = mix(c, DOOR, smoothstep(.75, .92, NEAR));
  float L0 = max(dot(c, W), 1e-4); vec3 f1 = film(c), f2 = c / L0 * film(vec3(L0)); c = mix(f1, min(f2, vec3(1.)), mix(.15, .50, K));
  vec2 v = uv - .5; c *= 1. - dot(v, v) * mix(.30, .62, K) * (1. - smoothstep(.75, .92, NEAR));
  c = pow(c, vec3(1. / 2.2)); c = mix(vec3(dot(c, W)), c, .92);
  float g = dither(gl_FragCoord.xy + floor(TIME * 24.) * 17.3) + dither(gl_FragCoord.yx + 411. + floor(TIME * 24.) * 9.1) - 1.;
  c += g * mix(.030, .021, K) * (1. - .55 * dot(c, W));
  /* less than a step of colour, each channel for itself, or a wide sky breaks up into pink and green when it is saved */
  c += (vec3(dither(gl_FragCoord.xy + 5.), dither(gl_FragCoord.xy + 59.), dither(gl_FragCoord.xy + 113.)) - .5) * .008; o = vec4(mix(PAPER, c, have), 1.);
}`;

/* ── light at every moment between day (0) and dusk (1) ── */
const mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => a.map((x, i) => mix(x, b[i], t)), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const KEYS = {                 /*  day                   low sun                dusk  */
  SUNC: [[1.98, 1.66, 1.24], [2.20, 1.24, 0.64], [1.36, 0.655, 0.308]],
  SKYC: [[0.275, 0.248, 0.220], [0.165, 0.140, 0.130], [0.0150, 0.0225, 0.0345]],
  HAZE: [[1.215, 1.115, 0.955], [0.60, 0.400, 0.255], [0.070, 0.054, 0.048]],
  AWAY: [[1.215, 1.115, 0.955], [0.47, 0.360, 0.275], [0.0215, 0.0330, 0.0500]],
  TOP: [[0.90, 0.800, 0.675], [0.24, 0.195, 0.170], [0.0078, 0.0160, 0.0290]],
  GLOW: [[0.20, 0.165, 0.12], [0.50, 0.29, 0.14], [0.290, 0.145, 0.066]],
  SANDC: [[0.525, 0.432, 0.325], [0.54, 0.415, 0.29], [0.52, 0.395, 0.295]],
};
export const key = (n, k) => { const [a, b, c] = KEYS[n]; return k < 0.55 ? mix3(a, b, ease(k / 0.55)) : mix3(b, c, ease((k - 0.55) / 0.45)); };
const PAPER = [[0.878, 0.859, 0.827], [0.066, 0.060, 0.062]];

export const warm = (k) => ease((k - 0.35) / 0.65);

/* what fills the doorway: haze by day, fire at dusk. The hall starts from the same colour */
const door = (k) => mix3([1.02, 0.90, 0.72], [1.35, 0.78, 0.40], ease(k));
/* and as it looks on the screen, for whoever takes over from there: the same steps as LAST takes */
export function doorway(k) {
  const K = warm(k), film = (x) => { x *= mix(0.84, 0.98, ease(k)); return clamp(x * (2.35 * x + 0.06) / (x * (2.05 * x + 0.74) + 0.12)); }, w = [0.3, 0.55, 0.15], lum = (c) => c.reduce((s, x, i) => s + x * w[i], 0);
  const c = door(k), l = lum(c), f = film(l), o = c.map((x) => Math.pow(mix(film(x), Math.min(1, x / l * f), mix(0.15, 0.50, K)), 1 / 2.2)), g = lum(o); return o.map((x) => mix(g, x, 0.92));
}

/* ── a landscape from a number. 0 is the one the page opens with ── */
export function land(seed) {
  let s = (seed * 2654435761) >>> 0; const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, f = (a, b) => a + (b - a) * r();
  if (!seed) return { x: [-11, 9, 25, -34], y: [13.6, -1.4, 14.6, -22], off: [0, 0], sea: 1, phase: [0, 0], back: 1.35, walk: 176, gap: 0.705, dist: 2600, size: 1, flip: 1, kind: 1, lens: 1, eye: 21, line: 0, far: [[214, 590, 36, 300], [268, 980, 53, 300]] };
  const bend = f(8, 32), back = f(-46, -12);
  return { x: [f(-15, -7), f(2, 13), bend, back], y: [f(12.6, 14.6), f(-2.2, 0.4), f(9, 17.5), f(-26, -14)], off: [f(1, 60), f(1, 60)], sea: f(0.7, 1.35), phase: [f(0, 6), f(0, 6)], back: f(1.05, 1.7), walk: f(120, 200), gap: f(0.58, 0.80), dist: f(2100, 3600), size: f(0.8, 1.12), flip: r() < 0.5 ? -1 : 1, kind: [1, 1, 1, 1, 2, 2, 3, 3, 4, 4][Math.floor(r() * 10)], lens: f(0.88, 1.16), eye: f(19.5, 25), line: f(-0.05, 0.06), far: [0, 1].map(() => { const z = f(420, 1100), side = r() < 0.75 ? 1 : -1; return r() < 0.7 ? [side * z * f(0.24, 0.44), z, f(30, 38) + z * 0.012, f(180, 360)] : [0, 0, 0, 1]; }) };
}

export function sand(canvas, opt = {}) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, powerPreference: "high-performance" });
  if (!gl || !gl.getExtension("EXT_color_buffer_float") || !gl.getExtension("OES_texture_float_linear")) return null;
  const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const program = (v, f) => { const p = gl.createProgram(), a = shader(gl.VERTEX_SHADER, v), b = shader(gl.FRAGMENT_SHADER, f); gl.attachShader(p, a); gl.attachShader(p, b); gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p); return { p, a, b, u: null }; };
  const ready = (o) => { if (!gl.getProgramParameter(o.p, gl.LINK_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(o.a), gl.getShaderInfoLog(o.b), gl.getProgramInfoLog(o.p)); o.u = {}; for (let i = 0; i < gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(o.p, i).name; o.u[n] = gl.getUniformLocation(o.p, n); } };
  const P = { crest: program(QUAD, CREST), heights: program(QUAD, HEIGHTS), hit: program(QUAD, HIT), start: program(QUAD, START), shape: program(QUAD, SHAPE), light: program(QUAD, LIGHT), view: program(QUAD, VIEW), grain: program(GRAIN_V, GRAIN_F), down: program(QUAD, DOWN), last: program(QUAD, LAST) };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const target = (w, h, formats, filter = gl.LINEAR) => {
    const f = gl.createFramebuffer(), t = formats.map(([i, fmt, type]) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, fmt, type, null);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filter); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return x; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); t.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0)); gl.drawBuffers(t.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return { f, t, w, h };
  };
  const drop = (o) => { if (o) { gl.deleteFramebuffer(o.f); o.t.forEach((x) => gl.deleteTexture(x)); } };
  const F32 = [gl.RGBA32F, gl.RGBA, gl.FLOAT], F16 = [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], R32 = [gl.R32F, gl.RED, gl.FLOAT];
  const smokeTex = gl.createTexture(); { const n = 256, d = new Uint8Array(n * n), m = 64; let q = 7; const r = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
    /* smooth noise that tiles, one lump about four pixels wide */
    const g = Array.from({ length: m * m }, r), s = (x) => x * x * (3 - 2 * x);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const fx = x / 4, fy = y / 4, ix = fx | 0, iy = fy | 0, u = s(fx - ix), v = s(fy - iy), G = (a, b) => g[((b + m) % m) * m + ((a + m) % m)];
      d[y * n + x] = 255 * mix(mix(G(ix, iy), G(ix + 1, iy), u), mix(G(ix, iy + 1), G(ix + 1, iy + 1), u), v); }
    gl.bindTexture(gl.TEXTURE_2D, smokeTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, d);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); }

  const BN = [-200, 0, 400, 560], BF = [-1700, 0, 3400, 3400], PARTS = 4, KEEP = 0.11;
  const tC = target(2048, 1, [F32], gl.NEAREST);
  let W = 0, H = 0, cam, bld, tQ, tP, fresh = true, tD, tJ, tA, tS, tV, bl = [], hN, hF, scale = 1, grains = 1, share = 1, nShape = 0, nLight = 0, seen = 0, fixed = null, map = land(opt.seed || 0), person = true, people = 1, who = null, building = true, stale = 0, relight = 0, done = false, sized = "", air = { haze: 1, dunes: 1, ripples: 1, sand: [1, 1, 1], sky: [1, 1, 1], moons: 0 }, compiled = false;
  let k = opt.light || 0, kTo = k, v = 0, clock = opt.time || 40, then = 0, lean = 0, leanTo = 0, gustTo = 0, gustP = 0, wind = 0.5, still = false, visible = true, raf = 0, nap = 0, win = null, turns = 0, awake = { seen: true }, busy = false, rest = false, near = 0, flow = 0, band = 0, turn = 0, strip = 0;

  const use = (o) => { gl.useProgram(o.p); const u = o.u; if (u.R) gl.uniform2f(u.R, W, H); if (u.CAM) gl.uniform4fv(u.CAM, cam); if (u.B0) gl.uniform4fv(u.B0, bld); if (u.FLIP) gl.uniform1f(u.FLIP, map.flip); if (u.FT) gl.uniform1f(u.FT, flow);
    if (u.L0) gl.uniform4fv(u.L0, map.x); if (u.L1) gl.uniform4fv(u.L1, map.y); if (u.L2) gl.uniform4f(u.L2, ...map.off, map.sea * air.dunes, person ? 1 : 0); if (u.L3) gl.uniform4f(u.L3, ...map.phase, map.back, map.walk);
    if (u.PEOPLE) gl.uniform1f(u.PEOPLE, people);
    if (u.NEAR) gl.uniform1f(u.NEAR, near); if (u.CLEAR) gl.uniform1f(u.CLEAR, 0.10);
    if (u.AIM) gl.uniform2f(u.AIM, ...aim());
    if (u.D0) { for (const i of [0, 1]) { const [x, z, h, l] = map.far[i]; gl.uniform4f(u["D" + i], x, z, h ? Math.max(0, 21 + (h - 21) * air.dunes) : 0, l); } }
    if (u.RIP) gl.uniform1f(u.RIP, air.ripples);
    if (u.CR) { gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, tC.t[0]); gl.uniform1i(u.CR, 15); }
    if (u.BN) { gl.uniform4fv(u.BN, BN); gl.uniform4fv(u.BF, BF); } return u; };
  const bind = (u, list) => list.forEach(([n, t], i) => { if (!u[n]) return; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[n], i); });
  const draw = (t, w = t ? t.w : canvas.width, h = t ? t.h : canvas.height) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };

  /* what a change of each setting asks for. 1: the light, 2: a fresh average, 3: a new first look, 4: new maps too. The rest is only colour */
  const ASKS = { gap: 1, size: 1, kind: 1, ripples: 2, eye: 3, lens: 3, dunes: 4 };
  function ground(asks = 4) {       /* the maps and the first look, once per landscape and size */
    const A = canvas.width / canvas.height, tall = A < 1, f = (tall ? 1.25 : 1.86) * map.lens, dist = tall ? map.dist * 0.73 : map.dist;
    /* a tall frame uses a wider lens and brings the building nearer the middle */
    cam = [f, (tall ? 0.40 : 0.395) + map.line + Math.max(0, map.eye - 23) * 0.0088, map.eye, Math.min(1.25, A / 1.6)];
    bld = [((tall ? 0.5 + (map.gap - 0.5) * 0.72 : map.gap) - 0.5) * A / f * dist, dist, map.size * (tall ? 0.86 : 1) * dist / 2600, building ? map.kind : 0];
    stale = 0; if (asks === 1) { relight = 12; return; }
    gl.disable(gl.BLEND);
    if (asks > 3) { use(P.crest); draw(tC); for (const [t, b] of [[hN, BN], [hF, BF]]) { const u = use(P.heights); gl.uniform4fv(u.BOX, b); draw(t); } }
    /* the first look is rough, one pixel in sixteen: it only says where the real ones may start. It needs no G, but whatever is bound in its place must not be what is drawn into: the browser would drop the draw */
    if (asks > 2) { let u = use(P.hit); gl.uniform2f(u.R, tQ.w, tQ.h); bind(u, [["G", tP.t[0]]]); gl.uniform1f(u.FIRST, 1); gl.uniform2f(u.JIT, 0, 0); draw(tQ); u = use(P.start); gl.uniform2f(u.R, tQ.w, tQ.h); bind(u, [["G", tQ.t[0]]]); draw(tP); fresh = true; }
    nShape = nLight = band = 0;
  }
  function resize() {
    const r = canvas.getBoundingClientRect(); sized = r.width + "x" + r.height; const dpr = Math.min(devicePixelRatio || 1, 2), w = fixed ? fixed[0] : Math.max(2, Math.round(r.width * dpr)), h = fixed ? fixed[1] : Math.max(2, Math.round(r.height * dpr));
    canvas.width = w; canvas.height = h;
    const q = fixed ? 1 : Math.min(1, Math.sqrt((opt.small ? 1.25e6 : 2.6e6) / (w * h))) * scale; W = Math.round(w * q); H = Math.round(h * q); share = Math.min(1, Math.sqrt(W * H / scale ** 2 / 2.6e6));      /* a small picture needs fewer grains */
    [tQ, tP, tD, tJ, tA, tS, tV, ...bl].forEach(drop); { const w = Math.ceil(W / 4), h = Math.ceil(H / 4); tQ = target(w, h, [F32, F16], gl.NEAREST); tP = target(w, h, [R32], gl.NEAREST); }
    tD = target(W, H, [R32], gl.NEAREST); tJ = target(W, H, [F32, F16], gl.NEAREST); tA = target(W, H, [F16, F16]); tS = target(W, H, [F16]); tV = target(W, H, [F16]);
    bl = [4, 12, 40].map((d) => target(Math.max(2, Math.round(W / d)), Math.max(2, Math.round(H / d)), [F16]));
    if (!hN) { hN = target(1024, 1024, [R32]); hF = target(2048, 2048, [R32]); }
    ground();
  }
  function sun(k) {
    /* it swings round first, then comes down behind the building and into the slot */
    const at = Math.atan2(bld[0], bld[1]), low = Math.atan2((map.kind === 3 ? 215 : 172) * bld[2] - map.eye, bld[1]), a = mix(-1.42, at, ease(k / 0.62)), e = mix(0.60, 0.36, ease(k / 0.6)) + (low - 0.36) * ease((k - 0.45) / 0.55);
    return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
  }
  /* on the way to the building only the middle of the picture is seen, enlarged: which part, in pixels, with a margin */
  const aim = () => [0.5 + map.flip * (map.gap - 0.5) * (canvas.width < canvas.height ? 0.72 : 1), cam[1] + 0.40 * (150 * bld[2] - cam[2]) / bld[1] * cam[0] * 2.2];
  function seenPart() { if (near < 0.12 || seen < 11 || fixed) return null; const z = Math.exp(-4.3 * near * near), s = ease((near - 0.15) / 0.7), [x, y, w, h] = aim().map((a) => a - mix(a, 0.5, s) * z - 0.06).map((a, i) => Math.max(0, Math.floor(a * [W, H][i]))).concat([W, H].map((n) => Math.ceil(n * (z + 0.12)))); return [x, y, Math.min(w, W - x), Math.min(h, H - y)]; }
  const cut = (r) => { if (r) { gl.enable(gl.SCISSOR_TEST); gl.scissor(...r); } };
  /* one more look at everything, or, once the picture has settled, at a quarter of it: the ground keeps moving, so the
     looking never ends, and old looks are slowly forgotten */
  function sample(S, moving, part) {
    const live = part >= 0, x = ((turn + 1) * 0.7548776662) % 1 - 0.5, y = ((turn + 1) * 0.5698402910) % 1 - 0.5, [wx, wy, ww, wh] = live && win && turns % 4 ? win : [0, 0, W, H], y0 = wy + Math.floor(wh * part / PARTS), y1 = wy + Math.floor(wh * (part + 1) / PARTS);
    if (live) cut([wx, y0, ww, y1 - y0]); if (live && part === PARTS - 1) turns++;      // every fourth round goes over all of it, for the way back
    if (!live || part === 0) { nShape++; if (!moving) nLight++; }
    gl.disable(gl.BLEND);
    let u = use(P.hit); bind(u, [["G", (fresh ? tP : tD).t[0]]]); fresh = false; gl.uniform1f(u.FIRST, 0); gl.uniform2f(u.JIT, x, y); draw(tJ);
    u = use(P.start); bind(u, [["G", tJ.t[0]]]); draw(tD);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA, gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
    gl.blendColor(0, 0, 0, Math.max(1 / nShape, fixed ? 0 : KEEP)); u = use(P.shape); bind(u, [["G", tJ.t[0]], ["G2", tJ.t[1]], ["HN", hN.t[0]], ["HF", hF.t[0]]]); gl.uniform2f(u.JIT, x, y); gl.uniform1f(u.N, turn); draw(tA);
    if (moving) { gl.disable(gl.SCISSOR_TEST); nLight = 3; }          // the light changes everywhere at once
    gl.blendColor(0, 0, 0, moving ? 0.3 : Math.max(1 / nLight, fixed ? 0 : KEEP));
    u = use(P.light); bind(u, [["G", tJ.t[0]], ["HN", hN.t[0]], ["HF", hF.t[0]]]); gl.uniform2f(u.JIT, x, y); gl.uniform1f(u.N, turn); gl.uniform1f(u.K, warm(k)); gl.uniform3fv(u.SUN, S); draw(tS);
    gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); if (!live || part === PARTS - 1) turn++;
  }
  /* the maps the light is walked in follow the ground, a strip at a time */
  function follow() {
    gl.disable(gl.BLEND);
    strip = (strip + 1) % 16; gl.enable(gl.SCISSOR_TEST);
    for (const [t, b, n] of [[hN, BN, 4], [hF, BF, 16]]) { const u = use(P.heights), h = t.h / n; gl.scissor(0, (strip % n) * h, t.w, h); gl.uniform4fv(u.BOX, b); draw(t); }
    gl.disable(gl.SCISSOR_TEST);
  }
  function frame(moving) {
    if (stale && !fixed) ground(stale);
    if (relight > 0) { relight--; moving = true; }
    const S = sun(k), gust = clamp(mix(0.12, 1.05, wind) + 0.30 * Math.sin(clock * 0.31) * Math.sin(clock * 0.13 + 1) + gustP, 0, 1.5), dens = mix(0.00135, 0.00150, k) * mix(0.8, 1.45, Math.max(0, wind - 0.3)) * air.haze;
    const lights = (u) => { for (const n in KEYS) if (u[n]) gl.uniform3fv(u[n], key(n, k).map((c, i) => c * (n === "SANDC" ? air.sand[i] : /HAZE|AWAY|TOP|GLOW/.test(n) ? air.sky[i] : 1))); gl.uniform3fv(u.SUN, S); for (const [n, x] of [["K", warm(k)], ["TIME", clock], ["GUST", gust], ["DENS", dens]]) if (u[n]) gl.uniform1f(u[n], x); };
    win = seenPart();
    if (!fixed && !calm) {
      gl.disable(gl.BLEND); use(P.crest); draw(tC);
      if (nShape < 20) { if (!(rest = busy && !rest) || moving) sample(S, moving, -1); }
      else { follow(); band = (band + 1) % PARTS; sample(S, moving, band); }
    }
    /* drawn at the size they have on the screen now */
    const f = person && near < 0.85 && body.ready() ? body.draw({ px: 2.42 / map.walk * cam[0] * canvas.height * Math.exp(4.3 * near * near), time: calm ? 7 : clock, wind: mix(0.25, 0.9, wind), yaw: 0.45, pitch: 0.02, sun: S }) : null;
    if (f) who = f;
    let u = use(P.view); bind(u, [["A1", tA.t[0]], ["A2", tA.t[1]], ["S", tS.t[0]], ["G", tJ.t[0]], ["NOISE", smokeTex], ["FS", who ? who.shade.tex : null]]); gl.uniform4f(u.L2, ...map.off, map.sea * air.dunes, person && who ? 1 : 0); if (who) gl.uniformMatrix4fv(u.FM, false, who.shade.m); lights(u); { const tall = canvas.width < canvas.height, d = Math.max(0.5, Math.min(2, map.lens)); gl.uniform4fv(u.M0, air.moons > 0 ? [tall ? 0.70 : 0.30, tall ? 0.83 : 0.80, (tall ? 0.050 : 0.075) * d, 1] : [0, 0, 0, 0]); gl.uniform4fv(u.M1, air.moons > 1 ? [tall ? 0.86 : 0.375, tall ? 0.755 : 0.665, (tall ? 0.018 : 0.026) * d, 0.8] : [0, 0, 0, 0]); } draw(tV);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    u = use(P.grain); bind(u, [["G", tJ.t[0]], ["NOISE", smokeTex], ["HN", hN.t[0]], ["HF", hF.t[0]], ["S", tS.t[0]], ["A1", tA.t[0]]]); lights(u); gl.uniform1f(u.LEAN, lean);
    for (const [kind, n] of [[3, 60000], [2, 170000], [1, 14000], [0, 320000]]) { gl.uniform1f(u.KIND, kind); if (kind === 1) { gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); continue; }
      /* lines take nothing from the buffer of corners, and with it switched on the browser would refuse to draw them */
      gl.disableVertexAttribArray(0); gl.drawArrays(gl.LINES, 0, 2 * Math.round(n * (fixed ? 2.2 : grains * share))); gl.enableVertexAttribArray(0); }
    gl.disable(gl.BLEND);
    let src = tV; for (const b of bl) { u = use(P.down); bind(u, [["T", src.t[0]]]); gl.uniform2f(u.STEP, 1.1 / b.w, 1.1 / b.h); draw(b); src = b; }
    u = use(P.last); gl.uniform2f(u.R, canvas.width, canvas.height); bind(u, [["T", tV.t[0]], ["B1", bl[0].t[0]], ["B2", bl[1].t[0]], ["B3", bl[2].t[0]], ["G", tJ.t[0]], ["WHO", who ? who.tex : null]]); lights(u); gl.uniform4fv(u.FB, f ? f.box : [0, 0, 0, 0]); gl.uniform1f(u.MIST, Math.min(0.5, mix(0.06, 0.09, k) * air.haze));
    for (const [n, x] of [["K", warm(k)], ["TIME", clock % 61], ["EXPO", mix(0.84, 0.98, ease(k))], ["SEEN", seen], ["CELL", canvas.width / Math.max(1, canvas.clientWidth) >= 2 ? 2 : 1]]) gl.uniform1f(u[n], x);
    gl.uniform3fv(u.DOOR, door(k));
    gl.uniform3fv(u.PAPER, mix3(PAPER[0], PAPER[1], ease(k))); draw(null);
  }
  function tick(now) {
    raf = requestAnimationFrame(tick); const keep = pace.pace(now, k === kTo && nShape > 20); if (keep === 1 || !awake.seen && nShape > 20) return; if (keep && scale > 0.55) { scale = Math.max(0.55, scale * keep); grains *= keep; resize(); }
    const dt = Math.min(0.05, (now - then) / 1000 || 0.016); then = now; clock += dt * 0.8; flow += dt * mix(0.35, 1.45, wind); busy = dt > 0.036;
    seen = Math.min(12, seen + dt * mix(4.6, 6.6, clamp(seen / 8)));
    let moving = false;
    if (k !== kTo) { moving = true; if (opt.drag) k += clamp(kTo - k, -dt * 1.4, dt * 1.4); else { const d = Math.sign(kTo - k); v = mix(v, d / 4.4, Math.min(1, dt * 3)); k = clamp(k + v * dt); if ((d > 0 && k >= kTo) || (d < 0 && k <= kTo)) { k = kTo; v = 0; } } } else v = 0;
    lean += (leanTo - lean) * dt * 1.6; gustP += (gustTo - gustP) * dt * 1.2; gustTo *= Math.exp(-dt * 0.9); leanTo *= Math.exp(-dt * 0.5);
    if (moving && opt.onlight) opt.onlight(k);
    frame(moving);
  }
  function whole() { if (stale) ground(stale); relight = 0; done = true; k = kTo; if (opt.onlight) opt.onlight(k); seen = 12; clock = 41.7; fixed = fixed || [canvas.width, canvas.height]; nShape = nLight = 0; for (let i = 0; i < 40; i++) sample(sun(k), false, -1); frame(false); fixed = null; }
  function rest_() { [tQ, tP, tD, tJ, tA, tS, tV, ...bl].forEach(drop); tQ = tP = tD = tJ = tA = tS = tV = null; bl = []; sized = ""; done = false; }
  /* the cloth takes a moment to be worked out; a still picture is made again when it is there */
  const pace = pacer({ yields: !!opt.small }), body = figure(gl, { pose: "walk", again: true }); if (calm) { const wait = () => body.ready(true) ? run() : setTimeout(wait, 120); setTimeout(wait, 120); }
  function run(changed = true) {
    cancelAnimationFrame(raf); clearTimeout(nap); if (changed) done = false; if (!compiled || fixed) return; then = performance.now();
    /* out of sight for a good while: give the large textures back */
    if (!visible || still || document.hidden) { if (tV) nap = setTimeout(rest_, 45000); } else if (!tV) resize();
    if (calm) { if (visible && !done) whole(); } else if (!still && visible && !document.hidden) raf = requestAnimationFrame(tick);
  }
  /* shaders are compiled in the background where the browser can say when they are done */
  const par = gl.getExtension("KHR_parallel_shader_compile");
  const wait = () => { if (par && !Object.values(P).every((o) => gl.getProgramParameter(o.p, par.COMPLETION_STATUS_KHR))) return setTimeout(wait, 16); Object.values(P).forEach(ready); compiled = true; resize(); run(); new ResizeObserver(() => { const r = canvas.getBoundingClientRect(); if (fixed || !tV || sized === r.width + "x" + r.height) return; resize(); if (calm) run(); }).observe(canvas); };
  wait();
  let px = 0; addEventListener("pointermove", (e) => { const d = clamp(Math.abs(e.clientX - px) / 90), way = (e.clientX > px ? 1 : -1) * map.flip; leanTo = clamp(leanTo + (way > 0 ? 0.25 : -0.15) * d, -0.5, 0.5); gustTo = Math.min(0.45, gustTo + d * 0.12); px = e.clientX; }, { passive: true });
  document.addEventListener("visibilitychange", run);
  awake = within(canvas, (a, n) => { if (n === "near") { visible = a.near; run(false); } });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cancelAnimationFrame(raf); }); canvas.addEventListener("webglcontextrestored", () => location.reload());

  /* when the graphics card has really done what it was given; the page stays alive meanwhile */
  const drawn = () => new Promise((r) => { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); const look = () => gl.isContextLost() || gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED ? (gl.deleteSync(s), r()) : setTimeout(look, 8); setTimeout(look); });
  /* from the left of the picture to the left of the land and back: some landscapes are mirrored */
  const across = (x) => map.flip < 0 ? 1 - x : x;
  return {
    light(x) { if (kTo === clamp(x)) return; kTo = clamp(x); if (calm) run(); },
    wind(x) { wind = clamp(x); if (calm) run(); },
    pause(x) { if (still === x) return; still = x; run(false); },
    /* the light is already at x: no swinging round to it */
    at(x) { k = kTo = clamp(x); v = 0; nLight = 0; band = PARTS - 1; },
    /* how far along the way to the building: 0 here, 1 in its doorway */
    near(x) { if (near === clamp(x)) return; near = clamp(x); if (calm && compiled) frame(false); },
    show(what) { if ("people" in what) { person = what.people > 0; people = Math.max(1, what.people); } if ("person" in what) person = what.person; if ("building" in what) building = what.building; if ("kind" in what) map.kind = what.kind; stale = Math.max(stale, "people" in what || "person" in what ? 4 : 1); if (calm) run(); },
    /* other dunes; keep: with the same view and building as now */
    seed(n, keep) { const { eye, lens, size, kind } = map, gap = across(map.gap); map = land(n); if (keep) Object.assign(map, { eye, lens, size, kind, gap: across(gap) }); stale = 4; seen = 0; if (calm) run(); },
    /* any of: haze, dunes, ripples, sand, sky, moons, and eye, lens, size, gap, kind */
    set(o) { for (const n in o) { const x = n === "gap" ? across(o[n]) : o[n], to = n in air ? air : map; if (to[n] === x) continue; to[n] = x; stale = Math.max(stale, ASKS[n] || 0); } if (calm) run(); },
    get: () => ({ ...air, eye: map.eye, lens: map.lens, size: map.size, gap: across(map.gap), kind: map.kind }),
    /* what is seen now, for something to stand in while the canvas is busy */
    still(to) { to.width = canvas.width; to.height = canvas.height; frame(false); to.getContext("2d").drawImage(canvas, 0, 0); },
    /* a picture of any size: as many samples as the page never waits for, then one frame of blown sand over it */
    async picture(w, h, step) {
      cancelAnimationFrame(raf); const was = [seen, scale, k]; fixed = [w, h]; k = kTo; seen = 12; resize(); const S = sun(k);
      /* one batch is always waiting behind the one that is being drawn, so that the card never idles */
      let last = null; for (let i = 0; i < 40; i++) { sample(S, false, -1); if (i % 2) { const next = drawn(); if (last) await last; last = next; step && step((i - 1) / 41); } }
      /* the picture has to be read in the same breath as it is drawn: a moment later the browser has wiped the canvas */
      await drawn(); frame(false); const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.96));
      fixed = null; [seen, scale] = was; resize(); run(); return blob;
    },
    probe(x) { k = kTo = x; whole(); }, state: () => ({ k, nShape, nLight, seen, scale, W, H }),
  };
}
