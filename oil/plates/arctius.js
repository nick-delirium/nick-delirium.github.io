/* Arctius: a northern archipelago at the end of dusk. Many small snow islands, no two alike, each with its own people
   and its own light, and lamps strung over the water between them: separate places that talk to each other, which is
   what a federated network is.
   Plan: horizon at .60 with one apricot band of last light (brightest left of centre) behind a far white range; above
   it bars of cloud, stars and two folded curtains of aurora, green below and rose above. The sea gives all of it back,
   darker and combed by ripples. From far to near: a windmill against the band, a few single huts, a pine grove with a
   cabin, an observatory with its slit open, a village of five gables joined to its neighbour by a rope bridge with
   lamps, a lighthouse on a crag (right, the one upright; its beam lies along the sky), a glasshouse, two tents round a
   fire on a floe, and the near island with a log house, pines, a woodpile and a jetty where somebody stands with a
   lantern, watching a rowing boat come in. Strings of floating lamps mark the lanes; on our own bank, bottom right, a
   finger post has an arm for each neighbour. Carried by slate blue, snow
   lavender and lamp yellow. The eye lands on the window of the near house and its long reflection, then follows the
   lamps out. */
(window.PLATES = window.PLATES || {}).arctius = `
const float HZ = .60;
const vec3 LAMP = vec3(1., .80, .47);

/* ── small tools: everything on an island is laid in with a slightly soft edge, d < 0 inside ── */
void lay(inout vec4 o, vec3 c, float d, float px){ o = mix(o, vec4(c, 1.), 1. - smoothstep(-px, px, d)); }
float box(vec2 q, vec2 b){ vec2 d = abs(q) - b; return max(d.x, d.y); }
float sq(float x){ return x * x; }
float seg(vec2 q, vec2 a, vec2 b){ vec2 e = b - a; return length(q - a - e * clamp(dot(q - a, e) / dot(e, e), 0., 1.)); }

vec3 stars(vec2 p){
  vec3 c = vec3(0.);
  for (int i = 0; i < 2; i++){
    vec2 g = p * (i == 0 ? 21. : 37.) + float(i) * 7.3, k = floor(g), f = fract(g) - .5;
    float h = hash(k + 3.1);
    if (h < .79) continue;
    vec2 o = (vec2(hash(k + 1.7), hash(k + 5.9)) - .5) * .7;
    float r = length(f - o) / (i == 0 ? 21. : 37.), b = pow((h - .79) / .21, 2.5);
    c += mix(hex(206., 218., 255.), hex(255., 228., 196.), hash(k + 8.)) * (.35 + .65 * b) * exp(-r * r / (3.4e-6 * (1. + 2.4 * b)));
  }
  return c;
}
/* one curtain: a sharp folded hem, rays standing on it */
vec3 curtain(vec2 p, float y0, float sd, float len){
  float x = p.x + .035 * sin(p.x * 11. + sd) + .018 * sin(p.x * 27. + sd * 3.);
  float hem = y0 + .055 * sin(p.x * 3.1 + sd) + .018 * sin(p.x * 9. + sd * 2.);
  float u = (p.y - hem) / len;
  if (u < -.25) return vec3(0.);
  float ray = .35 + .65 * noise(vec2(x * 15. + sd, .5)) * (.55 + .75 * noise(vec2(x * 58., sd)));
  float hgt = .55 + .6 * noise(vec2(x * 6. + sd, 3.));
  float a = smoothstep(-.10, .06, u) * exp(-max(u, 0.) / hgt * 2.3) * ray;
  return a * mix(hex(122., 190., 158.), hex(138., 104., 160.), smoothstep(.10, .80, u / hgt));
}
vec3 sky(vec2 p){
  float h = (p.y - HZ) / (1. - HZ);
  vec3 c = mix(hex(244., 192., 142.), hex(196., 138., 140.), smoothstep(0., .13, h));
  c = mix(c, hex(104., 104., 146.), smoothstep(.09, .30, h));
  c = mix(c, hex(44., 56., 94.), smoothstep(.24, .62, h));
  c = mix(c, hex(22., 30., 60.), smoothstep(.55, 1.05, h));
  c = mix(c, hex(255., 214., 158.), .85 * exp(-(sq((p.x + .27) * 2.3) + h * h * 130.)));
  float sh = smoothstep(.22, .55, h);
  c += stars(p) * sh * .85;
  float fade = smoothstep(-.75, -.25, p.x) * .5 + .5;
  c += curtain(p, .795, 1.1, .20) * .50 * fade + curtain(p + vec2(0., .02), .875, 4.0, .16) * .30;
  /* bars of cloud, their undersides still holding the light */
  float cl = fbm3(vec2(p.x * 1.7 + 4., p.y * 9.)) + .10 * fbm3(p * vec2(9., 30.));
  float d = smoothstep(.44, .54, cl) * smoothstep(.07, .20, h) * (1. - smoothstep(.36, .60, h));
  float un = fbm3(vec2(p.x * 1.7 + 4., p.y * 9. - .11)) + .10 * fbm3(p * vec2(9., 30.) - vec2(0., .4));
  vec3 cc = mix(hex(60., 66., 102.), mix(hex(222., 150., 132.), hex(132., 108., 146.), smoothstep(.12, .42, h)), smoothstep(.0, .07, cl - un) * .9);
  c = mix(c, cc, d * .86);
  /* a far white range */
  float mt = .010 + .062 * pow(noise(vec2(p.x * 4.3 + 3., 1.)), 1.6) + .026 * noise(vec2(p.x * 13., 4.)) + .007 * noise(vec2(p.x * 41., 2.));
  mt *= .55 + .45 * smoothstep(.05, .5, abs(p.x + .22));
  float e = mt - (p.y - HZ);
  if (e > -.004){
    float f = noise(vec2(p.x * 44. + (p.y - HZ) * 60., (p.y - HZ) * 34.));
    vec3 m = mix(hex(92., 94., 138.), hex(178., 164., 190.), smoothstep(.42, .62, f + e * 2.));
    m = mix(m, hex(168., 138., 154.), smoothstep(.022, .0, p.y - HZ) * .8);
    c = mix(c, m, smoothstep(-.003, .003, e));
  }
  return c;
}

/* ── the things people have built ── */
/* a gabled house, gable towards us and its long side running right; one unit is about a storey and a half */
void house(inout vec4 o, vec2 q, float s, float px, vec3 wall, float far, float fine){
  q /= s; px /= s;
  if (q.x < -.9 || q.x > 2. || q.y < -.2 || q.y > 1.7) return;
  float a = .5, b = 1.05, h = .60, r = .50, t = (q.y - h) / r;
  vec3 hz = hex(112., 114., 150.), sn = mix(hex(196., 200., 226.), hz, far * .5), sd = mix(hex(108., 122., 170.), hz, far * .5), win = mix(hex(255., 214., 124.), hex(255., 176., 104.), far);
  vec3 wd = mix(wall, hz, far * .35);
  lay(o, wd * (.50 + .10 * step(.5, fract(q.y * 7.)) * fine), box(q - vec2(a + b * .5, h * .5), vec2(b * .5, h * .5)), px);                 /* long side */
  lay(o, win * .92, box(q - vec2(a + b * .68, h * .54), vec2(.13, .13)), px);
  if (fine > .5){
    lay(o, hex(34., 26., 30.), box(q - vec2(a + b * .26, h * .36), vec2(.13, .23)), px);
    lay(o, hex(120., 70., 44.), min(box(q - vec2(a + b * .68, h * .54), vec2(.016, .13)), box(q - vec2(a + b * .68, h * .54), vec2(.13, .016))), px * .6);
  }
  if (q.y > h - .1){                                                                                                                       /* chimney */
    lay(o, hex(58., 46., 52.), box(q - vec2(b * .62, h + r + .02), vec2(.085, .20)), px);
    lay(o, sn, box(q - vec2(b * .62, h + r + .24), vec2(.11, .035)), px);
  }
  float rx = q.x - a * (1. - t);
  lay(o, mix(sd, sn, smoothstep(.15, 1., t) * .55), max(max(-rx - .03, rx - b - .06), max(-t - .10, t - 1.)), px);                          /* snow on the long roof */
  lay(o, wd * (1. - .12 * step(.5, fract(q.y * 7.)) * fine), max(abs(q.x) - a * min(1., 1. - t), max(-q.y, q.y - h - r)), px);              /* gable */
  float gs = max(abs(abs(q.x) - a * (1. - t) - .03) * .70 - .055, max(h - .10 - q.y, q.y - h - r - .10));
  lay(o, q.x < 0. ? sn * 1.06 : sn * .90, gs, px);                                                                                          /* its snow edges */
  lay(o, win, box(q - vec2(0., h * .56), vec2(.17, .17)), px);
  if (fine > .5){
    lay(o, hex(132., 78., 44.), min(box(q - vec2(0., h * .56), vec2(.018, .17)), box(q - vec2(0., h * .56), vec2(.17, .018))), px * .6);
    lay(o, win * .85, length(q - vec2(0., h + r * .40)) - .07, px);
  }
}
void pine(inout vec4 o, vec2 q, float s, float px, float sd, float far){
  q /= s; px /= s;
  if (abs(q.x) > .5 || q.y < -.1 || q.y > 1.1) return;
  float t = clamp(q.y, 0., 1.), k = t * 4.6, f = fract(k);
  float w = (1.03 - t) * (.40 - .20 * f) + .012;
  float d = max(abs(q.x + .02 * sin(q.y * 13. + sd)) - w + .05 * (noise(vec2(q.x * 22. + sd, q.y * 22.)) - .5), max(.10 - q.y, q.y - 1.));
  lay(o, hex(40., 34., 44.), box(q - vec2(0., .06), vec2(.035, .08)), px);
  vec3 g = mix(hex(24., 38., 52.), hex(52., 72., 84.), smoothstep(.3, -.4, q.x / w));
  float sn = smoothstep(.62, .20, f + .25 * noise(q * vec2(16., 9.) + sd)) * smoothstep(.9, -.5, q.x / w);
  lay(o, mix(mix(g, hex(190., 198., 226.), sn * .9), hex(104., 108., 146.), far * .55), d, px);
}
void folk(inout vec4 o, vec2 q, float s, float px, vec3 coat){
  q /= s; px /= s;
  lay(o, coat, seg(q, vec2(0., .22), vec2(0., .58)) - .15 + .10 * q.y, px);
  lay(o, hex(30., 28., 38.), seg(vec2(abs(q.x), q.y), vec2(.06, .0), vec2(.06, .2)) - .05, px);
  lay(o, hex(214., 164., 132.), length(q - vec2(.02, .80)) - .10, px);
  lay(o, coat * 1.5, max(length(q - vec2(0., .84)) - .12, .82 - q.y), px);
}

/* ── the islands ── x, waterline, half width, what stands there. Far ones first */
vec4 I(int i){
  if (i == 0) return vec4(-.66, .585, .045, 0.);
  if (i == 1) return vec4(.06, .583, .042, 0.);
  if (i == 2) return vec4(.40, .580, .055, 0.);
  if (i == 3) return vec4(-.36, .566, .080, 1.);               /* windmill */
  if (i == 4) return vec4(.69, .562, .070, 2.);                /* pines */
  if (i == 5) return vec4(-.635, .505, .130, 2.);              /* pine grove and cabin */
  if (i == 6) return vec4(-.155, .490, .100, 3.);              /* observatory */
  if (i == 7) return vec4(.440, .486, .068, 0.);               /* the village's neighbour */
  if (i == 8) return vec4(.150, .470, .135, 4.);               /* village */
  if (i == 9) return vec4(-.680, .355, .155, 6.);              /* glasshouse */
  if (i == 10) return vec4(.575, .345, .195, 5.);              /* lighthouse */
  if (i == 11) return vec4(.095, .325, .135, 7.);              /* tents on a floe */
  return vec4(-.280, .165, .430, 8.);                          /* the near one */
}
/* height of the ground: domes, crags and flat ice */
float prof(float x, float k, float sd){
  float a = max(1. - x * x, 0.);
  if (k == 7.) return .085 * smoothstep(0., .12, a) + .02 * noise(vec2(x * 7., 3.)) * a;
  if (k == 5.) return pow(a, .55) * (.18 + .30 * smoothstep(.72, .15, abs(x + .10)) + .12 * noise(vec2(x * 7., 5.)));
  if (k == 8.) return .44 * pow(a, .8) * (.50 + .34 * cos((x + .38) * 2.7) + .20 * (noise(vec2(x * 4., 13.)) - .5)) + .02 * noise(vec2(x * 15., 4.)) * a;
  return pow(a, .8) * (.13 + .30 * noise(vec2(x * 1.9 + sd * 3.1, sd))) + .03 * (noise(vec2(x * 9. + sd, sd * 2.)) - .5) * a;
}
vec4 isle(vec2 q, float k, float sd, float px, float far){
  vec4 o = vec4(0.);
  vec3 hz = hex(112., 114., 150.);
  float x = q.x, g = prof(x, k, sd), y = q.y;
  float fine = far < .45 ? 1. : 0.;
  /* what stands behind the brow */
  if (k == 8.){
    pine(o, q - vec2(-.60, .13), .30, px, 1., 0.); pine(o, q - vec2(-.47, .19), .42, px, 2., 0.); pine(o, q - vec2(-.31, .26), .33, px, 3., 0.);
    pine(o, q - vec2(.47, .07), .26, px, 5., 0.);
  }
  if (k == 2.){ pine(o, q - vec2(-.52, .10), .62, px, 1., far); pine(o, q - vec2(-.24, .16), .88, px, 2., far); pine(o, q - vec2(.08, .15), .66, px, 3., far); pine(o, q - vec2(.66, .06), .55, px, 7., far); }
  if (k == 0.) pine(o, q - vec2(-.35 + .5 * step(.5, hash(vec2(sd, 3.))), .08), .5, px, sd, far);
  /* the ground: lit from the band at the left and from the sky; rock at the water's edge, or ice */
  float sl = (prof(x + .04, k, sd) - prof(x - .04, k, sd)) * 12.5;
  float n1 = noise(vec2(x * 6. + sd, y * 15.)), n2 = noise(vec2(x * 17. + sd, y * 30. - x * 9.));
  float lt = smoothstep(-.35, .5, sl + .9 * (n1 - .5) + .35 * (n2 - .5) + .25 * (y / max(g, .01) - .5));
  vec3 snow = mix(hex(84., 98., 150.), hex(198., 198., 224.), lt);
  snow = mix(snow, hex(240., 208., 190.), .55 * smoothstep(.55, 1., lt) * smoothstep(.45, 1., y / max(g, .01)));
  float rk;
  if (k == 7.){
    rk = smoothstep(.052, .040, y + .012 * n1);
    snow = mix(snow, mix(hex(72., 104., 146.), hex(150., 180., 204.), n1), rk);
  } else {
    rk = smoothstep(.012, -.012, y - .025 - .085 * noise(vec2(x * 8. + sd, 3.)));
    float cr = k == 5. ? .62 : .72;
    rk = max(rk, smoothstep(cr - .03, cr + .05, noise(vec2(x * 8. + sd * 2., y * 13.)) + .15 * n2 - .05) * (1. - smoothstep(.3, .75, lt)) * smoothstep(1.05, .8, y / max(g, .01)));
    vec3 rock = mix(hex(26., 30., 50.), hex(78., 78., 104.), smoothstep(.45, .8, n2 + .35 * lt));
    snow = mix(snow, rock, rk);
  }
  if (k == 8.) snow *= .90 + .20 * noise(vec2(x * 46. + y * 30., y * 120. - x * 20.));                  /* wind crust */
  /* lamp light lying on the snow by the doors */
  vec2 lp = k == 8. ? vec2(.10, .055) : k == 7. ? vec2(.02, .08) : vec2(.05, .10);
  snow += LAMP * .42 * exp(-length((q - lp) * vec2(1., 2.4)) * (k == 8. ? 8. : 5.)) * (1. - .6 * far);
  if (k == 8.){                                                                           /* a trodden path from the door to the jetty */
    float py = .075 - .055 * smoothstep(.24, .72, x) + .012 * sin(x * 21.);
    float tt = clamp((y - .10) / .24, 0., 1.), tk = x - mix(-.225, -.40, tt) - .045 * sin(tt * 6.5);          /* and ski tracks down the hill */
    snow = mix(snow, hex(92., 104., 154.), .85 * smoothstep(.0085, .0035, abs(abs(tk) - .013)) * step(.10, y));
    if (x > .20 && x < .74) snow = mix(snow, hex(92., 100., 146.), .75 * smoothstep(.014, .004, abs(y - py)));
  }
  lay(o, mix(snow, hz, far * .5), max(y - g, abs(x) - 1.), px * .8);

  /* what stands on it */
  if (k == 0.) house(o, q - vec2(-.12, .09), .30, px, hex(112., 62., 54.), far, 0.);
  else if (k == 1.){                                                                      /* windmill */
    lay(o, mix(hex(70., 56., 70.), hex(150., 124., 128.), smoothstep(.15, -.15, x + .1)), max(abs(x) - mix(.20, .115, y / .95), max(.06 - y, y - .95)), px);
    lay(o, hex(58., 46., 62.), max(length((q - vec2(0., .93)) * vec2(1., .9)) - .15, .93 - y), px);
    for (int i = 0; i < 4; i++){
      float a = .42 + 1.5708 * float(i); vec2 d = vec2(cos(a), sin(a)), r = q - vec2(0., .92);
      lay(o, hex(66., 52., 66.), abs(dot(r, vec2(-d.y, d.x)) - .05) - .055 + step(dot(r, d), .16) * .03 + step(dot(r, d), 0.) * 9. + step(.80, dot(r, d)) * 9., px);
    }
    lay(o, hex(255., 190., 112.), box(q - vec2(0., .42), vec2(.045, .06)), px);
  } else if (k == 2.) house(o, q - vec2(.24, .08), .27, px, hex(104., 66., 52.), far, 0.);
  else if (k == 3.){                                                                      /* observatory: a drum, a dome, the slit open and a telescope */
    lay(o, mix(hex(160., 160., 190.), hex(82., 86., 124.), smoothstep(-.2, .3, x)), box(q - vec2(0., .32), vec2(.30, .16)), px);
    lay(o, hex(255., 204., 124.), box(q - vec2(-.10, .30), vec2(.05, .07)), px);
    vec2 r = q - vec2(0., .48);
    lay(o, mix(hex(206., 208., 230.), hex(88., 94., 136.), smoothstep(-.22, .30, r.x - r.y * .3)), max(length(r) - .335, -r.y), px);
    lay(o, hex(255., 192., 118.), max(abs(r.x + .02 - r.y * .55) - .048, max(length(r) - .335, .03 - r.y)), px);
    lay(o, hex(36., 34., 50.), seg(r, vec2(.02, .10), vec2(.26, .44)) - .034, px);
    house(o, q - vec2(.52, .10), .19, px, hex(94., 74., 70.), far, 0.);
  } else if (k == 4.){                                                                    /* the village */
    house(o, q - vec2(-.10, .27), .27, px, hex(148., 72., 60.), far, 0.);
    house(o, q - vec2(.22, .23), .24, px, hex(84., 96., 110.), far, 0.);
    house(o, q - vec2(-.62, .10), .27, px, hex(176., 126., 66.), far, 0.);
    house(o, q - vec2(.42, .08), .27, px, hex(150., 68., 58.), far, 0.);
    house(o, q - vec2(-.14, .06), .31, px, hex(74., 104., 98.), far, 0.);
  } else if (k == 5.){                                                                    /* the lighthouse */
    float ty = (y - .38) / 1.30, tw = mix(.135, .085, clamp(ty, 0., 1.));
    vec2 r = q - vec2(-.10, 0.);
    float bd = step(.5, fract(ty * 2.4 + .28)), side = smoothstep(-.6, .75, r.x / tw);
    vec3 tc = mix(mix(hex(214., 206., 208.), hex(94., 98., 138.), side), mix(hex(152., 76., 64.), hex(72., 44., 62.), side), bd);
    house(o, q - vec2(.12, .36), .22, px, hex(150., 132., 120.), far, 1.);
    lay(o, tc, max(abs(r.x) - tw, max(-ty, ty - 1.)), px);
    lay(o, hex(255., 206., 126.), min(box(r - vec2(-.02, .74), vec2(.022, .04)), box(r - vec2(-.01, 1.18), vec2(.02, .036))), px * .8);
    lay(o, hex(34., 32., 48.), box(r - vec2(0., 1.70), vec2(.145, .022)), px);
    lay(o, hex(34., 32., 48.), box(r - vec2(0., 1.765), vec2(.135, .010)), px * .7);
    lay(o, hex(255., 240., 190.), box(r - vec2(0., 1.82), vec2(.075, .10)), px);
    lay(o, hex(40., 36., 50.), min(abs(r.x) - .010, abs(abs(r.x) - .078) - .012) + step(.10, abs(y - 1.82)), px * .6);
    lay(o, hex(58., 44., 60.), max(length((r - vec2(0., 1.92)) * vec2(1., .85)) - .105, 1.92 - y), px);
    lay(o, hex(58., 44., 60.), box(r - vec2(0., 2.05), vec2(.010, .06)), px * .7);
    pine(o, q - vec2(.66, .10), .34, px, 3., far);
  } else if (k == 6.){                                                                    /* a glasshouse, green inside */
    vec2 r = q - vec2(.06, .14);
    float w = .50, h = .24, ap = .20, t = (r.y - h) / ap;
    float in_ = max(abs(r.x) - w * min(1., 1.25 - t * .95), max(-r.y, r.y - h - ap));
    vec3 lf = mix(hex(226., 194., 118.), hex(62., 92., 62.), smoothstep(.38, .58, noise(r * vec2(15., 17.)) + .55 * smoothstep(.36, .0, r.y) - .14));
    lay(o, mix(lf, hex(248., 218., 148.), .55 * exp(-length((r - vec2(0., .30)) * vec2(2.2, 5.)))), in_, px);
    float rib = min(abs(fract(r.x * 6.) - .5) / 6. - .010, min(abs(r.y - h) - .014, abs(r.y) - .02));
    lay(o, hex(60., 66., 74.), max(rib, in_), px * .7);
    lay(o, hex(190., 196., 220.), max(abs(in_) - .016, h + .10 - r.y), px);
    house(o, q - vec2(-.66, .10), .19, px, hex(120., 74., 58.), far, 0.);
    pine(o, q - vec2(.80, .04), .42, px, 9., far);
  } else if (k == 7.){                                                                    /* tents, a fire, two people at it */
    for (int i = 0; i < 2; i++){
      vec2 r = q - (i == 0 ? vec2(-.46, .09) : vec2(.48, .09)); float s = i == 0 ? 1. : -1.;
      float d = max(abs(r.x) - .25 * (1. - r.y / .36), -r.y);
      vec3 tc = i == 0 ? hex(208., 128., 74.) : hex(120., 140., 132.);
      lay(o, mix(tc * 1.1, tc * .5, smoothstep(-.02, .06, -r.x * s)), d, px);
      lay(o, hex(255., 206., 122.), max(abs(r.x - .07 * s) - .055 * (1. - r.y / .20), -r.y), px);
    }
    folk(o, q - vec2(-.17, .085), .27, px, hex(120., 60., 60.));
    folk(o, q - vec2(.17, .085), .27, px, hex(62., 78., 112.));
    float f = noise(vec2(x * 20., y * 12.));
    lay(o, mix(hex(255., 236., 160.), hex(250., 140., 62.), smoothstep(.10, .26, y)), max(abs(x - .02) - .075 * (1. - (y - .07) / .20) + .05 * (f - .5), .075 - y), px);
  } else if (k == 8.){                                                                    /* the log house and its yard */
    house(o, q - vec2(.06, .045), .180, px, hex(142., 86., 58.), 0., 1.);
    vec2 r = q - vec2(-.135, .055);                                                        /* woodpile under its own roof */
    float wp = box(r - vec2(0., .030), vec2(.062, .032));
    lay(o, mix(hex(66., 46., 44.), hex(196., 148., 104.), smoothstep(.5, .25, length(fract(r * 42.) - .5))), wp, px * .6);
    lay(o, hex(190., 196., 222.), box(r - vec2(0., .072), vec2(.075, .012)), px);
    for (int i = 0; i < 6; i++){                                                            /* a fence going down to the water */
      vec2 a = q - vec2(-.24 - .085 * float(i), .075 + .012 * float(i) - .003 * float(i * i));
      lay(o, hex(48., 42., 56.), box(a - vec2(0., .018), vec2(.0055, .030)), px * .6);
      lay(o, hex(204., 206., 228.), box(a - vec2(0., .050), vec2(.009, .006)), px * .6);
      lay(o, hex(62., 54., 68.), abs(a.y - .024 + a.x * .05) - .0035 + step(.0425, abs(a.x + .0425)) * 9., px * .5);
    }
    vec2 s = q - vec2(.52, .055);                                                          /* a snowman, looking out to sea */
    lay(o, hex(212., 212., 232.), min(length(s) - .028, min(length(s - vec2(0., .040)) - .020, length(s - vec2(.001, .068)) - .014)), px * .7);
    lay(o, hex(178., 84., 70.), box(s - vec2(0., .054), vec2(.017, .005)), px * .6);
    lay(o, hex(34., 32., 44.), box(s - vec2(0., .083), vec2(.010, .008)), px * .6);
  }
  return o;
}
/* its lamps: place and size, in the island's own measure */
vec3 lampOf(float k, int j){
  if (k == 8.) return j == 0 ? vec3(.06, .105, .036) : j == 1 ? vec3(.189, .100, .018) : vec3(.0, 0., 0.);
  if (k == 5.) return j == 0 ? vec3(-.10, 1.82, .085) : j == 1 ? vec3(.12, .43, .035) : vec3(-.12, .74, .018);
  if (k == 4.) return j == 0 ? vec3(-.14, .17, .060) : j == 1 ? vec3(-.62, .19, .050) : vec3(.42, .17, .050);
  if (k == 7.) return j == 0 ? vec3(.02, .13, .085) : vec3(0.);
  if (k == 6.) return j == 0 ? vec3(-.10, .26, .090) : j == 1 ? vec3(.28, .26, .090) : vec3(-.66, .16, .030);
  if (k == 3.) return j == 0 ? vec3(-.10, .30, .055) : j == 1 ? vec3(.03, .62, .045) : vec3(0.);
  if (k == 2.) return j == 0 ? vec3(.24, .17, .055) : vec3(0.);
  if (k == 1.) return j == 0 ? vec3(0., .42, .05) : vec3(0.);
  return j == 0 ? vec3(-.12, .19, .075) : vec3(0.);
}

/* a light over water: its glow in the air, and the broken column it lets down to us */
void light(inout vec3 c, vec2 p, vec2 at, float wy, float r, float pw, float ln, vec3 col){
  float far = smoothstep(.10, .585, wy);
  c += col * pw * .50 * exp(-length(p - at) / (r * 2.5));
  float dy = wy - p.y;
  if (dy < 0. || abs(p.x - at.x) > .09) return;
  float len = (.07 + .16 * (1. - far)) * ln, z = HZ + .05 - p.y;
  float wv = sin(p.y * 26. / z) * .5 + sin(p.y * 61. / z + at.x * 40.) * .35;
  float w = r * (.75 + 2.6 * dy) + .001, x = p.x - at.x - w * .8 * wv * smoothstep(0., .03, dy);
  float br = smoothstep(.28, .52, noise(vec2(p.x * 14. + at.x * 90., p.y * 60. / z)));
  c = mix(c, col * vec3(1., .93, .80), (1. - smoothstep(w * .35, w * 1.35, abs(x))) * exp(-dy / len * 1.5) * smoothstep(len * 1.8, len * .9, dy) * br * min(pw, 1.) * .92);
}

/* the sea, before anything stands in it: the sky upside down, combed sideways, over deep blue */
vec3 sea(vec2 p){
  float t = (HZ - p.y) / HZ, z = t + .035;
  float n = noise(vec2(p.x * 2.6 / z, 9. / z)), m = noise(vec2(p.x * 7. / z + 5., 23. / z));
  vec2 r = vec2(p.x + (n - .5) * .05 * smoothstep(0., .3, t), HZ + (HZ - p.y) * .88 + (n - .5) * .16 * t + (m - .5) * .05 * t + .004);
  vec3 c = sky(r);
  c = mix(c, hex(30., 42., 80.), .30 + .44 * smoothstep(.0, .75, t));
  c = mix(c, hex(17., 24., 52.), .75 * smoothstep(.40, .62, n) * smoothstep(.05, .8, t));
  c = mix(c, hex(132., 146., 184.), .34 * smoothstep(.60, .80, m) * smoothstep(.02, .15, t) * (1. - .6 * t));
  return c;
}
void rowboat(inout vec4 o, vec2 q, float px){
  lay(o, hex(70., 46., 44.), max(abs(q.x) - .92 + .55 * smoothstep(.12, -.12, q.y), max(-.10 - q.y, q.y - .10 - .12 * q.x * q.x)), px);
  lay(o, hex(168., 112., 78.), abs(q.y - .10 - .12 * q.x * q.x) - .022 + step(.95, abs(q.x)), px);
  folk(o, q - vec2(-.12, .06), .80, px, hex(150., 92., 82.));
  folk(o, q - vec2(.42, .06), .76, px, hex(112., 132., 150.));
  lay(o, hex(150., 112., 86.), seg(q, vec2(-.05, .34), vec2(-.72, -.10)) - .022, px);
  lay(o, hex(46., 38., 46.), seg(q, vec2(.86, .15), vec2(.90, .66)) - .02, px);
  lay(o, hex(255., 232., 160.), length(q - vec2(.90, .68)) - .085, px);
}
void steamer(inout vec4 o, vec2 q, float px){
  lay(o, hex(34., 34., 50.), max(abs(q.x + .1 * q.y) - .95 - .5 * q.y * sign(q.x), max(-.06 - q.y, q.y - .16)), px);
  lay(o, hex(158., 74., 64.), max(abs(q.x) - .93, abs(q.y - .005) - .022), px);
  lay(o, hex(182., 178., 190.), box(q - vec2(-.10, .27), vec2(.52, .11)), px);
  lay(o, hex(150., 148., 170.), box(q - vec2(.18, .45), vec2(.20, .08)), px);
  lay(o, hex(255., 208., 124.), max(box(q - vec2(-.12, .27), vec2(.44, .045)), abs(fract(q.x * 5.5) - .5) - .28), px);
  lay(o, hex(255., 214., 138.), box(q - vec2(.20, .45), vec2(.15, .035)), px);
  lay(o, hex(166., 78., 64.), box(q - vec2(-.24, .54), vec2(.085, .17)), px);
  lay(o, hex(34., 34., 48.), box(q - vec2(-.24, .69), vec2(.09, .035)), px);
  lay(o, hex(60., 56., 70.), min(box(q - vec2(.66, .46), vec2(.012, .32)), box(q - vec2(-.78, .36), vec2(.010, .22))), px * .8);
}

vec3 motif(vec2 p){
  vec3 c = p.y >= HZ ? sky(p) : sea(p);
  /* the beam of the lighthouse, lying along the sky both ways */
  vec2 b = p - vec2(.5555, .7000);
  float bl = -b.x, bw = .006 + .085 * max(bl, 0.), by = b.y - .05 * bl;
  c += LAMP * .30 * smoothstep(0., .02, bl) * exp(-by * by / (bw * bw)) * exp(-bl * 1.9);
  bw = .006 + .10 * max(-bl, 0.); by = b.y + .10 * bl;
  c += LAMP * .20 * smoothstep(0., .02, -bl) * exp(-by * by / (bw * bw));

  for (int i = 0; i < 13; i++){
    vec4 a = I(i);
    vec2 q = (p - a.xy) / a.z;
    float far = smoothstep(.20, .60, a.y), sd = float(i) + 1.;
    if (abs(q.x) < 1.25 && q.y > -2.3 && q.y < 2.2){
      float px = .0030 / a.z;
      if (q.y >= 0.){ vec4 o = isle(q, a.w, sd, px, far); c = c * (1. - o.a) + o.rgb; }
      else {
        /* the same island hanging in the water, shaken more the further down it reaches */
        float z = HZ + .05 - p.y, d = -q.y;
        float rp = noise(vec2(p.x * 5. / z, 11. / z)) - .5, r2 = noise(vec2(p.x * 13. / z, 29. / z)) - .5;
        vec2 m = vec2(q.x + (rp * .26 + r2 * .14) * min(d * 2., 1.), d * 1.06 + (rp * .46 + r2 * .26) * min(d * 1.6, .7));
        vec4 o = isle(m, a.w, sd, px * 2.2, far);
        float k = .66 * exp(-d * 1.1) * (1. - .55 * smoothstep(.05, .30, r2));
        c = c * (1. - o.a * k) + (o.rgb * vec3(.66, .72, .86) + vec3(.02, .03, .07) * o.a) * k;
        c = mix(c, hex(150., 160., 194.), .36 * smoothstep(.016, .004, d * a.z / .5) * step(abs(q.x), .97) * smoothstep(.35, .6, noise(vec2(p.x * 60., 1.))));   /* where it meets the shore */
      }
    }
    for (int j = 0; j < 3; j++){
      vec3 l = lampOf(a.w, j);
      if (l.z > 0.) light(c, p, a.xy + l.xy * a.z, a.y, max(l.z * a.z, .0034), (a.w == 5. && j == 0 ? 1.5 : 1.) * mix(1., .72, far), a.w == 5. && j == 0 ? 1.5 : 1.15, mix(LAMP, vec3(1., .66, .38), far * .7));
    }
    if (i == 6){                                                                          /* a sail against the band, a long way off */
      vec2 s = (p - vec2(-.045, .566)) / .036; vec4 o = vec4(0.);
      if (abs(s.x) < 1.2 && s.y > -1.4 && s.y < 1.4){
        vec2 m = vec2(s.x + step(s.y, 0.) * .10 * sin(s.y * 14.), abs(s.y));
        lay(o, hex(214., 172., 156.), max(abs(m.x - .10) - .42 * (1. - m.y / 1.15), .18 - m.y), .08);
        lay(o, hex(120., 92., 112.), max(m.x - .02, max(-m.x - .34 * (1. - m.y / 1.0), .18 - m.y)), .08);
        lay(o, hex(52., 44., 62.), max(abs(m.x) - .50, abs(m.y - .07) - .07), .08);
        o *= s.y < 0. ? .5 * smoothstep(-1.4, -.2, s.y) : 1.;
        c = c * (1. - o.a) + o.rgb;
      }
    }
    if (i == 8){                                                                          /* the rope bridge from the village to its neighbour, lamps hung along it */
      float u = (p.x - .268) / .115;
      if (u > -.03 && u < 1.03){
        float dk = .500 - .022 * (1. - sq(2. * u - 1.)), rl = dk + .022 - .006 * (1. - sq(2. * u - 1.));
        c = mix(c, hex(30., 34., 62.), .5 * smoothstep(.008, .002, abs(p.y - .438 - .02 * (1. - sq(2. * u - 1.)))) * step(.4, noise(vec2(p.x * 90., 1.))));
        c = mix(c, hex(38., 32., 48.), smoothstep(.0042, .0022, abs(p.y - dk)));
        c = mix(c, hex(150., 154., 188.), smoothstep(.0024, .0008, abs(p.y - dk - .0040)));
        c = mix(c, hex(52., 44., 60.), smoothstep(.0024, .0010, abs(p.y - rl)));
        if (p.y > dk && p.y < rl) c = mix(c, hex(52., 44., 60.), smoothstep(.10, .05, abs(fract(u * 9.) - .5)));
        for (int j = 0; j < 4; j++){
          float w = (float(j) + .5) / 4.;
          vec2 at = vec2(.268 + .115 * w, .521 - .028 * (1. - sq(2. * w - 1.)));
          light(c, p, at, .462, .0036, .5, .35, LAMP);
          c = mix(c, hex(255., 222., 150.), smoothstep(.0052, .0030, length(p - at)));
        }
      }
    }
    if (i == 9){                                                                          /* the steamer, and its wake */
      vec2 s = (p - vec2(-.300, .415)) / .062; vec4 o = vec4(0.);
      if (abs(s.y) < 1.3 && s.x > -7. && s.x < 1.4){
        float wk = -s.x - .8;
        if (wk > 0.) c = mix(c, hex(186., 194., 220.), .75 * smoothstep(.05 + .035 * wk, .0, abs(s.y + .07 + .012 * wk + .02 * sin(wk * 9.))) * exp(-wk * .5) * smoothstep(.25, .55, noise(vec2(p.x * 60., p.y * 260.))));
        if (abs(s.x) < 1.4){
          vec2 m = s.y > -.06 ? s : vec2(s.x + .06 * sin(s.y * 26.), -s.y - .12);
          steamer(o, m, .05);
          if (s.y <= -.06) o *= .55 * smoothstep(-1.2, -.1, s.y);
          c = c * (1. - o.a) + o.rgb;
        }
        float sm = s.y - .74;                                                              /* its smoke */
        if (sm > 0.) c = mix(c, hex(96., 92., 124.), .55 * smoothstep(.10 + sm * .5, .0, abs(s.x + .24 + sm * 1.7 + .10 * sin(sm * 9.))) * smoothstep(.62, .1, sm));
      }
      light(c, p, vec2(-.312, .432), .411, .0060, .7, .8, LAMP);
    }
    if (i == 11){                                                                         /* the rowing boat coming in, a lantern in its bow */
      vec2 s = (p - vec2(.395, .205)) / .066; s.x = -s.x; vec4 o = vec4(0.);
      if (abs(s.x) < 4.5 && abs(s.y) < 1.5){
        float wk = -s.x - .85;
        if (wk > 0.) c = mix(c, hex(150., 162., 198.), .6 * smoothstep(.07, .0, abs(abs(s.y + .06) - .10 * wk)) * exp(-wk * .8));
        vec2 m = s.y > -.10 ? s : vec2(s.x + .07 * sin(s.y * 19.), -s.y - .20);
        rowboat(o, m, .042);
        if (s.y <= -.10) o *= .55 * smoothstep(-1.4, -.1, s.y);
        c = c * (1. - o.a) + o.rgb;
      }
      light(c, p, vec2(.395 - .90 * .066, .205 + .68 * .066), .197, .0060, .95, .75, LAMP);
    }
  }
  /* the jetty off the near island, somebody at the end of it with a lantern */
  vec2 A = vec2(.020, .176), B = vec2(.215, .118);
  float tx = (p.x - A.x) / (B.x - A.x), wd = mix(.011, .017, clamp(tx, 0., 1.));
  if (tx > -.02 && tx < 1.12 && p.y < .30){
    float e = p.y - mix(A.y, B.y, clamp(tx, 0., 1.));
    float ps = abs(fract(tx * 5. + .5) - .5) / 5. * .195;
    if (tx < 1.02){
      float rf = smoothstep(-.075, -.02, e) * step(e, -.012);
      c = mix(c, hex(16., 20., 42.), rf * (.45 + .4 * smoothstep(.005, .003, ps + .002 * sin(e * 400.))));
      if (e < 0.) c = mix(c, hex(40., 32., 44.), smoothstep(.0052, .0034, ps) * smoothstep(-.044, -.040, e));
      c = mix(c, hex(44., 36., 46.), smoothstep(-.012, -.009, e) * step(e, .001));
      float pl = step(.16, fract(tx * 26.));
      c = mix(c, mix(hex(78., 72., 100.), hex(184., 186., 212.), smoothstep(.30, .6, noise(vec2(p.x * 60., p.y * 90.)))) * (.72 + .28 * pl), smoothstep(-.001, .001, e) * smoothstep(wd + .001, wd - .001, e));
    }
    vec4 o = vec4(0.);
    folk(o, p - vec2(.190, .134), .050, .0026, hex(150., 76., 62.));
    lay(o, hex(150., 76., 62.), seg(p, vec2(.193, .160), vec2(.207, .166)) - .0030, .002);
    lay(o, hex(255., 236., 170.), length(p - vec2(.2085, .1600)) - .0052, .002);
    c = c * (1. - o.a) + o.rgb;
    c += LAMP * .35 * exp(-length((p - vec2(.205, .130)) * vec2(1., 2.6)) * 30.) * step(0., e) * step(e, wd);
  }
  light(c, p, vec2(.2085, .1600), .112, .0056, .9, .8, LAMP);
  /* strings of floating lamps: jetty to camp, camp to village, camp to the lighthouse, grove to glasshouse */
  for (int i = 0; i < 4; i++){
    vec2 a = i == 0 ? vec2(.235, .135) : i == 1 ? vec2(.150, .345) : i == 2 ? vec2(.215, .318) : vec2(-.640, .478);
    vec2 d = i == 0 ? vec2(.165, .300) : i == 1 ? vec2(.140, .448) : i == 2 ? vec2(.430, .322) : vec2(-.600, .378);
    float bow = i == 0 ? .045 : i == 1 ? .025 : i == 2 ? .0 : -.03, sg = i == 2 ? -.022 : 0.;
    if (p.x < min(a.x, d.x) - .08 || p.x > max(a.x, d.x) + .08) continue;
    for (int j = 0; j < 6; j++){
      float t = float(j) / 5.; t = mix(t, t * (2. - t), .5);
      vec2 at = mix(a, d, t) + vec2(bow, sg) * sin(t * 3.1416);
      float s = mix(.0046, .0026, (at.y - .13) / .36);
      light(c, p, at, at.y - s, s * .8, .55, .30, LAMP);
      c = mix(c, hex(255., 218., 146.), smoothstep(s, s * .5, length(p - at)));
    }
  }
  /* smoke from the near chimney */
  vec2 s = p - vec2(-.204, .296);
  if (s.y > -.02 && s.y < .26 && abs(s.x) < .22){
    float w = s.x - .30 * s.y - .9 * s.y * s.y + .020 * sin(s.y * 34.) * smoothstep(0., .1, s.y);
    c = mix(c, hex(148., 144., 174.), .62 * exp(-sq(w / (.007 + .14 * max(s.y, 0.)))) * smoothstep(-.02, .01, s.y) * (1. - smoothstep(.07, .25, s.y)) * (.5 + .8 * noise(vec2(w * 50., s.y * 26.))));
  }
  /* loose ice in the near water */
  for (int i = 0; i < 4; i++){
    vec3 f = i == 0 ? vec3(-.62, .060, .070) : i == 1 ? vec3(-.40, .030, .040) : i == 2 ? vec3(.02, .040, .055) : vec3(-.70, .140, .030);
    vec2 q = (p - f.xy) / f.z;
    if (abs(q.x) > 1.2 || abs(q.y) > .6) continue;
    float a = max(1. - q.x * q.x, 0.), tp = (.10 + .26 * noise(vec2(q.x * 2.2 + f.x * 9., 1.))) * smoothstep(0., .5, a);
    float ed = tp - q.y;
    if (q.y > -.12) c = mix(c, mix(hex(196., 200., 226.), hex(88., 108., 156.), smoothstep(.05, .13, ed + .05 * noise(q * 7.))), smoothstep(-.03, .03, ed) * smoothstep(.0, .06, a));
    else c = mix(c, hex(92., 116., 160.), .45 * smoothstep(-.42, -.12, q.y) * smoothstep(.1, .5, a) * smoothstep(.3, .6, noise(vec2(p.x * 40., p.y * 190.))));
  }
  float yb = -.07 + .235 * smoothstep(.30, .82, p.x) + .022 * noise(vec2(p.x * 9., 4.));
  float e = yb - p.y;
  /* a finger post on the bank: an arm for each neighbour, a lantern under the lowest */
  vec2 g = p - vec2(.640, .085);
  if (abs(g.x) < .13 && g.y > -.03 && g.y < .22){
    vec4 o = vec4(0.);
    lay(o, mix(hex(158., 112., 80.), hex(66., 48., 50.), smoothstep(-.005, .006, g.x)), box(g - vec2(0., .072), vec2(.0082, .104)), .0022);
    for (int i = 0; i < 3; i++){
      float d = i == 1 ? 1. : -1., y = i == 0 ? .158 : i == 1 ? .128 : .098, ln = i == 0 ? .062 : i == 1 ? .054 : .070;
      vec2 a = vec2(g.x * d, g.y - y - g.x * (i == 0 ? -.10 : i == 1 ? .07 : .02));
      float bx = max(max(-.012 - a.x, a.x + abs(a.y) * .8 - ln), abs(a.y) - .0105);
      lay(o, i == 2 ? hex(168., 112., 72.) : i == 1 ? hex(112., 78., 66.) : hex(92., 68., 66.), bx, .0022);
      lay(o, hex(200., 204., 228.), max(max(-.012 - a.x, a.x - ln + .008), abs(a.y - .0125) - .0036), .0020);
    }
    lay(o, hex(204., 208., 230.), length((g - vec2(0., .177)) * vec2(1., 1.5)) - .0105, .0022);
    vec2 l = g - vec2(-.044, .058);
    lay(o, hex(34., 28., 36.), min(max(abs(l.x) - .0014, abs(l.y - .020) - .012), min(box(l - vec2(0., .012), vec2(.0085, .0026)), box(l + vec2(0., .012), vec2(.0085, .0026)))), .0018);
    lay(o, hex(255., 226., 150.), box(l, vec2(.0066, .0095)), .0020);
    c = c * (1. - o.a) + o.rgb;
    c += LAMP * .42 * exp(-length(l) * 34.);
  }
  if (e > -.004){
    float n = noise(p * vec2(17., 34.) + 3.), l = smoothstep(.055, .0, e + .035 * (n - .5));
    vec3 k = mix(hex(66., 78., 124.), hex(170., 174., 206.), l);
    k = mix(k, hex(40., 48., 86.), smoothstep(.06, .19, e));
    k = mix(k, mix(hex(26., 26., 42.), hex(74., 74., 98.), smoothstep(.02, .0, abs(n - .78))), smoothstep(.74, .79, n) * smoothstep(.02, .04, e));
    k += LAMP * .42 * exp(-length((p - vec2(.600, .098)) * vec2(1., 1.7)) * 17.);
    for (int i = 0; i < 6; i++){                                                          /* footprints coming up to it */
      vec2 a = p - vec2(.700 - .020 * float(i) + .008 * mod(float(i), 2.), .078 - .017 * float(i));
      k = mix(k, hex(52., 60., 104.), .8 * smoothstep(1.2, .8, length(a / vec2(.0065, .0042))));
    }
    c = mix(c, k, smoothstep(-.003, .003, e));
  }
  /* the whole a little greyer, as dusk is */
  c = mix(vec3(lum(c)), c, .87);
  return c;
}
float dir(vec2 p){
  if (p.y >= HZ){
    vec3 a = curtain(p, .795, 1.1, .20);
    return mix((noise(p * 3.) - .5) * .5 + .08, 1.52 + (noise(p * 5.) - .5) * .3, smoothstep(.10, .25, a.g));
  }
  vec2 q = (p - vec2(-.28, .165)) / .43;
  if (abs(q.x) < 1. && q.y > 0. && q.y < prof(q.x, 8., 13.)) return atan((prof(q.x + .05, 8., 13.) - prof(q.x - .05, 8., 13.)) * 10.) * .8;
  return (noise(p * 4.) - .5) * .12;
}
`;
