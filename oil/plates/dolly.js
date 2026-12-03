/* dolly: "Waymarks". A high pass under towering cumulus; a footpath climbs to the saddle past a line of cairns left by
   earlier walkers, and by the nearest one somebody has left a lantern burning for whoever comes next.
   Plan: skyline at about .43 with the saddle a little right of centre, a rock peak on the right, a grass shoulder on
   the left. Sun from the upper left, late afternoon: cream lights, blue-violet shadows. Carried by dusty cerulean,
   cream and sage. The eye lands lower left: the sunlit cairn, its cast shadow, and the lantern glowing inside it. */
(window.PLATES = window.PLATES || {}).dolly = `
const float SAD = .08;                                   /* where the pass is */
const float PY = .43;
float ridgeH(float x){
  float h = .43 + .30 * pow(max(1. - abs(x - .58) / .48, 0.), 1.25) + .21 * pow(max(1. - abs(x + .85) / .9, 0.), 1.3);
  h += .045 * (fbm3(vec2(x * 6. + 2., 1.)) - .44) * smoothstep(.04, .3, abs(x - SAD));
  return h + .008 * (noise(vec2(x * 40., 4.)) - .5);
}
float fgH(float x){ return .25 + .035 * sin(x * 2.6 + .8) + .03 * (noise(vec2(x * 5., 7.)) - .5) + .01 * (noise(vec2(x * 31., 2.)) - .5); }
float pathX(float y){ float t = clamp(y / PY, 0., 1.); return mix(-.10, SAD, t) + .20 * pow(1. - t, .9) * sin(t * 9.5 + 2.3); }
float pathW(float y){ float t = clamp(y / PY, 0., 1.); return .008 + .068 * pow(1. - t, 2.); }

vec3 skyc(vec2 p){
  vec3 c = mix(hex(230., 224., 206.), hex(152., 182., 208.), smoothstep(.42, .62, p.y));
  c = mix(c, hex(86., 124., 176.), smoothstep(.58, 1., p.y));
  return mix(c, hex(240., 228., 204.), .3 * (1. - smoothstep(-.75, .2, p.x)) * (1. - smoothstep(.45, .8, p.y)));
}
/* one cumulus: a heap of round lobes standing on a flat base, lit from the upper left */
void cumulus(inout vec3 c, vec2 p, vec2 ctr, float w, float h, float sd, float far){
  vec2 b = p - ctr;
  if (abs(b.x) > w * 1.3 || b.y < -.02 || b.y > h * 1.15 + w * .08) return;
  float n1 = noise(b / w * 6. + sd), n2 = noise(b / w * 6. + sd + 31.7);
  vec2 q = b + (vec2(n1, n2) - .5) * w * .12;
  float best = 9.; vec2 nn = vec2(0.);
  float tw = floor(2.5 + 4. * hash(vec2(sd, 9.)));
  for (int j = 0; j < 13; j++){
    float fj = float(j), r1 = hash(vec2(fj, sd)), r2 = hash(vec2(sd + 2.3, fj)), r3 = hash(vec2(fj + 7.1, sd * 1.7));
    r3 = max(r3, 1. - abs(fj - tw) * .3);
    float t = (fj + .5) / 4.5 - 1. + (r1 - .5) * .16;
    float env = pow(max(1. - t * t, 0.), .8);
    float r = w * (.17 + .13 * r2) * (.55 + .45 * env);
    float cy = max(h * env * (.5 + .5 * r3) - r, r * .2);
    vec2 o = (q - vec2(w * .82 * t, clamp(q.y, 0., cy))) / r;
    if (q.y < cy) o.x *= .55 + .45 * smoothstep(.5, 1., abs(o.x));
    if (j > 8){                                        /* round bellies in front of the columns */
      t = (fj - 8.5) / 2. - 1. + (r1 - .5) * .3;
      env = max(1. - t * t, 0.);
      r = w * (.15 + .09 * r2);
      o = (q - vec2(w * .7 * t, r * .75 + h * env * (.10 + .28 * r3))) / r;
      o *= .88;
    }
    float dd = dot(o, o);
    if (dd < best){ best = dd; nn = o; }
  }
  if (best > 1.) return;
  float g = -b.x / w * .35 + (b.y / h - .45) * .9;                    /* the whole heap turns from the light too */
  float s = dot(nn, vec2(-.62, .6)) * .7 + g * .8 + (n1 - .5) * .2 + (noise(b / w * 15. + sd) - .5) * .22;
  vec3 col = mix(hex(118., 132., 170.), hex(184., 186., 204.), smoothstep(-.4, -.12, s));
  col = mix(col, hex(248., 240., 222.), smoothstep(-.04, .12, s));
  col = mix(col, hex(104., 118., 156.), .75 * (1. - smoothstep(0., .22 * h, b.y)));
  col = mix(col, hex(200., 208., 216.), far);
  float m = (1. - smoothstep(.8, 1., best)) * smoothstep(0., .012, b.y + (n2 - .5) * .012);
  c = mix(c, col, m);
}
vec3 slope(vec2 p, float rh){
  float f = fbm3(vec2(p.x * 5. + p.y * 5., p.y * 10. - p.x * 3.) + 11.);
  float crest = .58 + (rh - p.y) * .30 + .10 * (f - .44);
  float form = 1. - smoothstep(-.015, .015, p.x - crest);
  float lf = 1. - smoothstep(-.5, SAD, p.x);
  float lit = smoothstep(.38 + .07 * lf, .45 + .07 * lf, f) * form;
  float rock = smoothstep(.47, .56, p.y + .15 * (f - .44) + .12 * smoothstep(.2, .6, p.x));
  vec3 c = mix(mix(hex(92., 114., 112.), hex(166., 170., 118.), lit), mix(hex(108., 112., 146.), hex(206., 190., 172.), lit), rock);
  float sn = smoothstep(.60, .66, p.y) * smoothstep(.52, .6, noise(vec2(p.x * 16. + p.y * 12., p.y * 7. + 3.)));
  c = mix(c, mix(hex(150., 166., 200.), hex(240., 236., 226.), form), sn);
  return mix(c, hex(172., 188., 208.), .16);
}
vec3 ground(vec2 p){
  float v = .36 - p.y, z = 1. / v;
  vec2 G = vec2(p.x * z, z);
  float f = fbm3(G * vec2(1.3, .5) + 3.);
  vec3 g = mix(hex(120., 134., 90.), hex(202., 184., 112.), smoothstep(.36, .5, f));
  g *= .88 + .24 * noise(vec2(G.x * 22., G.y * 3.));
  float scree = smoothstep(.44, .56, fbm3(G * vec2(.9, .35) + 21.));
  g = mix(g, hex(166., 158., 150.), scree * .55);
  if (z < 9.){
    vec2 cg = G * vec2(7., 2.2), id = floor(cg), fr = fract(cg) - .5;
    if (hash(id) < .22 + .6 * scree){
      vec2 o = fr - (vec2(hash(id + 3.), hash(id + 5.)) - .5) * .3;
      float r = .18 + .2 * hash(id + 9.), d = length(o * vec2(1., 1.25)) / r;
      if (d < 1.) g = mix(hex(100., 102., 128.), hex(224., 214., 198.), smoothstep(-.3, .3, (-o.x * .5 + o.y) / r));
      else if (d < 1.5 && o.y < 0.) g *= .68;
    }
  }
  return g;
}
void cairn(inout vec3 c, vec2 p, vec2 b, float h, float sd, float sun){
  vec2 q = p - b;
  float sh = 1. - smoothstep(.6, 1., length((q - vec2(h * .95, -h * .05)) / vec2(h * 1.2, h * .14)));
  c = mix(c, c * vec3(.36, .40, .56), sh * sun);
  if (abs(q.x) > h * .5 || q.y < -h * .08 || q.y > h * 1.08) return;
  for (int k = 0; k < 6; k++){
    float fk = float(k), r1 = hash(vec2(fk, sd)), r2 = hash(vec2(sd, fk + 4.));
    float hh = h * .132 * (1.15 - fk * .09), hw = h * (.40 - fk * .08) * (.88 + .24 * r1);
    vec2 o = q - vec2((r2 - .5) * h * .15, h * (.14 + fk * .25));
    if (k > 3){ hh = h * .07; hw = h * .15; o = q - (k == 4 ? vec2(-.40, .05) : vec2(.37, .04)) * h; }   /* chock stones at the foot */
    o.y += o.x * (r1 - .5) * .5;
    vec2 e = abs(o / vec2(hw, hh));
    float d = pow(pow(e.x, 2.6) + pow(e.y, 2.6), .385) + (noise(o / h * 14. + sd) - .5) * .2;
    if (d < 1.07 && o.y < 0.) c = hex(52., 52., 70.);
    if (d < 1.){
      float s = -q.x / h * 2.6 + .12 - o.x / hw * .3 + o.y / hh * .22;     /* the pile is lit as one form first, stone by stone second */
      vec3 lt = mix(hex(246., 234., 206.), hex(222., 212., 204.), r2);
      vec3 k3 = mix(hex(84., 84., 110.), mix(hex(120., 124., 150.), lt, sun), smoothstep(-.1, .1, s));
      c = mix(k3, hex(60., 60., 80.), smoothstep(.55, .95, -o.y / hh) * .75);
    }
  }
}
void lantern(inout vec3 c, vec2 q){
  c += hex(255., 176., 96.) * (.42 * exp(-length(q - vec2(0., .026)) * 42.) + .52 * exp(-length((q - vec2(0., -.004)) / vec2(1., .32)) * 36.));
  if (abs(q.x) > .03 || q.y < -.004 || q.y > .075) return;
  vec3 dk = hex(38., 36., 46.);
  if (abs(abs(length(q - vec2(0., .058)) - .009) ) < .0022 && q.y > .05) c = dk;
  if (abs(q.x) < .018 && q.y > -.002 && q.y < .007) c = dk;
  if (abs(q.x) < .0145 && q.y >= .007 && q.y < .042){
    c = mix(hex(255., 242., 196.), hex(240., 172., 92.), smoothstep(.25, 1.1, length((q - vec2(0., .022)) / vec2(.012, .018))));
    if (abs(q.x) > .0118) c = dk;
  }
  if (q.y >= .042 && q.y < .053 && abs(q.x) < .019 - (q.y - .042) * 1.1) c = mix(hex(92., 86., 92.), dk, smoothstep(-.01, .006, q.x));
}
vec3 motif(vec2 p){
  float rh = ridgeH(p.x), sun = 1.;
  vec3 c;
  if (p.y > rh){
    c = skyc(p);
    float f1 = 1., f2 = 1.;
    if (p.y < .56){
      f2 = .50 + .06 * fbm3(vec2(p.x * 2.5 + 7., 3.)) + .03 * abs(noise(vec2(p.x * 9., 8.)) - .5);
      f1 = .452 + .05 * fbm3(vec2(p.x * 4. + 1., 5.)) + .05 * abs(noise(vec2(p.x * 7. + 2., 6.)) - .5);
    }
    if (p.y < f1 && p.y < .56){
      c = mix(hex(118., 140., 178.), hex(184., 184., 196.), smoothstep(.44, .5, noise(vec2(p.x * 14. + p.y * 26., p.y * 12.))));
    } else if (p.y < f2 && p.y < .56){
      c = mix(hex(164., 182., 208.), hex(196., 204., 216.), smoothstep(.46, .52, noise(vec2(p.x * 9. + p.y * 20., p.y * 9. + 4.))));
    } else {
      /* far rank, small and pale near the horizon */
      cumulus(c, p, vec2(-.62, .53), .12, .06, 1., .55);
      cumulus(c, p, vec2(-.36, .548), .09, .045, 2., .6);
      cumulus(c, p, vec2(-.12, .535), .10, .05, 9., .6);
      cumulus(c, p, vec2(.22, .545), .11, .055, 3., .55);
      /* middle ranks */
      cumulus(c, p, vec2(-.19, .605), .15, .10, 10., .35);
      cumulus(c, p, vec2(.70, .76), .16, .11, 5., .3);
      cumulus(c, p, vec2(-.50, .63), .25, .22, 4., .15);
      /* the tower */
      cumulus(c, p, vec2(.27, .78), .19, .20, 12., .0);
      cumulus(c, p, vec2(.20, .61), .38, .37, 6., .0);
      /* near rank, overhead, cut by the frame */
      cumulus(c, p, vec2(-.62, .88), .34, .20, 7., 0.);
      cumulus(c, p, vec2(-.10, .935), .18, .10, 11., 0.);
      cumulus(c, p, vec2(.72, .91), .26, .16, 8., 0.);
    }
  } else {
    float fg = fgH(p.x);
    if (p.y > fg){
      c = slope(p, rh);
      vec2 tq = (p - vec2(-.43, .345)) / vec2(.075, .011);                      /* a tarn on the shoulder, holding the sky */
      float td = length(tq) + (noise(p * 40.) - .5) * .3;
      if (td < 1.) c = mix(hex(196., 212., 226.), hex(120., 148., 186.), smoothstep(-.6, .7, tq.y));
      else if (td < 1.35 && tq.y > 0.) c *= .72;
      c = mix(c, hex(150., 168., 176.), .35 * (1. - smoothstep(0., .05, p.y - fg)));       /* air behind the near ground */
    } else {
      c = ground(p);
    }
    float y = min(p.y, PY), pw = pathW(y), pd = abs(p.x - pathX(y)) + (noise(p * 45.) - .5) * pw * .5;
    vec3 pc = mix(hex(232., 214., 182.), hex(224., 212., 190.), smoothstep(.1, .4, p.y)) * (.92 + .16 * noise(vec2(p.x * 30., p.y * 90.)));
    float pm = 1. - smoothstep(pw * .75, pw, pd);
    c = mix(c, pc, pm);
    /* cloud shadows crossing the land; a patch of sun kept on the nearest cairn, the high rock always in light */
    sun = smoothstep(.40, .48, fbm3(vec2(p.x * 2. - p.y * 2.5 + 5., p.y * 6.)));
    sun = max(sun, 1. - smoothstep(.16, .34, length((p - vec2(-.24, .15)) * vec2(1., 1.5))));
    sun = max(sun, smoothstep(.50, .60, p.y));
    sun = min(sun, 1. - smoothstep(.2, .5, p.x - p.y * 1.2));
    c = mix(c * vec3(.56, .62, .78), c, max(sun, pm * .8));
  }
  /* a boulder in the near corner, its top catching the sun */
  if (p.x > .3 && p.y < .2){
    vec2 bq = (p - vec2(.58, .035)) / vec2(.17, .11);
    float bn = noise(p * 18.) - .5;
    float bd = max(length(bq), (bq.y + abs(bq.x + .15) * .8) / .8) + bn * .12;
    c = mix(c, c * vec3(.45, .48, .62), (1. - smoothstep(.7, 1., length((bq - vec2(.9, -.25)) / vec2(1.3, .5)))) * step(0., bd - 1.));
    if (bd < 1.){
      float top = smoothstep(-.04, .04, bq.y - .18 + bq.x * .35 + bn * .3);
      float rt = smoothstep(-.03, .03, bq.x - .12 - bq.y * .4 + bn * .2);
      c = mix(mix(hex(132., 126., 138.), hex(70., 72., 96.), rt), hex(228., 216., 194.), top * (1. - rt * .6));
      c = mix(c, hex(62., 62., 84.), (1. - smoothstep(.02, .06, abs(bq.y + .25 - bq.x * .3 + bn * .3))) * (1. - top) * .7);     /* a crack */
      c = mix(c, hex(120., 136., 100.), .5 * smoothstep(.55, .7, noise(p * 30. + 4.)) * top);      /* lichen */
    }
  }
  if (p.y < .46 && abs(p.x) < .5){
    cairn(c, p, vec2(SAD + .03, .428), .024, 6., sun);
    sun = max(sun, .65);
    float y5 = .385, y4 = .335, y3 = .285, y2 = .205, y1 = .125;
    cairn(c, p, vec2(pathX(y5) - pathW(y5) - .012, y5), .028, 5., sun);
    cairn(c, p, vec2(pathX(y4) + pathW(y4) + .018, y4), .04, 4., sun);
    cairn(c, p, vec2(pathX(y3) - pathW(y3) - .026, y3), .058, 3., sun);
    cairn(c, p, vec2(pathX(y2) + pathW(y2) + .05, y2), .085, 2., sun);
    vec2 b1 = vec2(pathX(y1) - pathW(y1) - .085, y1);
    cairn(c, p, b1, .19, 1., 1.);
    lantern(c, (p - b1 - vec2(.115, -.016)) / 1.5);
  }
  return c;
}
float dir(vec2 p){
  float rh = ridgeH(p.x);
  if (p.y > rh) return (noise(p * 3.2 + 7.) - .5) * 2.4 * smoothstep(.45, .6, p.y);
  float y = min(p.y, PY);
  if (abs(p.x - pathX(y)) < pathW(y) * 1.3) return atan(.02, pathX(y + .01) - pathX(y - .01));
  if (p.y > fgH(p.x)) return (p.x > .58 ? -.75 : p.x > SAD ? .6 : -.3) + (noise(p * 4.) - .5) * .7;
  return .12 + (noise(p * 5.) - .5) * .6;
}
`;
