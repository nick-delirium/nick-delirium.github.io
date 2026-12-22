/* Off the clock: a watchmaker's desk at night, seen by someone sitting at it.
   Plan: two halves. Below, a bench magnifier on a jointed arm fills the desk, and in it, enlarged and brightly lit, the
   movement of a watch from the back. It is laid out as a real one is: mainspring barrel under the big snailed ratchet
   wheel, upper left, with the crown wheel beside it; from there the train runs down through the centre, third and
   fourth wheels to the escape wheel, lower left; the lever rocks between that and the balance, lower right, a gold rim
   with its screws over a blued hairspring. Striped bridges hold them, every pivot turns in a ruby, every screw is blue.
   Above, what else the evenings go on: books, a racing helmet, a flask from the chemistry years, and in the window a
   night sky with traffic in it. Round the lens lie the tools, a dish of small parts, and the watch that is worn. One lamp, upper left, warm; the window is cool and only edges things.
   Dark, middle and light are kept apart: the recesses nearly black, steel in the middle, gold and rubies on top. */
(window.PLATES = window.PLATES || {}).offclock = `
const vec2 LC = vec2(.0, .305);                          /* the lens */
const vec2 LR = vec2(.278, .266);
const vec2 W0 = vec2(.13, .67), W1 = vec2(-.34, .37), W2 = vec2(.17, .15), W3 = vec2(.58, .29), W4 = vec2(-.27, -.15), WE = vec2(-.50, -.49), BC = vec2(.25, -.40);
const vec2 HC = vec2(.258, .765);                        /* the helmet */
vec3 lt(vec3 a, float l){ return a * mix(vec3(.30, .36, .52), vec3(1.24, 1.05, .80), clamp(l, 0., 1.)); }
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)); }
/* a bar from a to b, w0 wide at a and w1 at b; < 0 inside */
float bar(vec2 p, vec2 a, vec2 b, float w0, float w1){ vec2 pa = p - a, ba = b - a; float t = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * t) - mix(w0, w1, t); }
float sunray(float a){ float c = cos(a - 2.2); c *= c; return .74 + .44 * c * c; }

/* ── the movement ── q: the watch is a circle of radius 1 */
/* a toothed wheel laid over k: teeth, a rim turned on the lathe, spokes, a hub. sp: how many spokes (0: a solid wheel) */
void wheel(inout vec3 k, vec2 q, vec2 c, float r, float n, float ph, float sp, vec3 metal){
  vec2 d = q - c, s = d + vec2(-.030, .034);             /* the shadow falls down and to the right */
  float rr = length(d) / r, rs = length(s) / r;
  if (rs < 1.06 && (sp < .5 || rs > .66)) k *= .42;
  if (rr > (sp < .5 ? 1.19 : 1.14)) return;
  float a = atan(d.y, d.x), t = smoothstep(-.35, .35, cos(a * n + ph));
  if (rr > .90 + .22 * t){ if (sp < .5) k = hex(44., 38., 50.) * (d.y - d.x > 0. ? .8 : 1.5); return; }      /* a solid wheel lies in a sink of its own, so its teeth show */
  float b = sunray(a);
  vec3 g = metal * b;
  if (rr > .90) k = g * 1.12;
  else if (rr > .66 || sp < .5){
    k = g * (.90 + .16 * sin(rr * 60.));                 /* fine turning */
    if (abs(rr - .87) < .03) k = g * .58;
    if (rr < .72 && sp > .5) k = g * (d.y - d.x > 0. ? .62 : 1.25);
  } else {
    float sk = abs(sin((a + ph) * sp * .5)) * rr / (sp * .5);
    if (sk < .075) k = g * (sin((a + ph) * sp) > 0. ? 1.10 : .78);
    if (rr < .24) k = g * (rr > .19 ? .60 : 1.1);
  }
}
/* a ruby pressed into a gold setting */
void jewel(inout vec3 k, vec2 q, vec2 c, float r){
  vec2 d = (q - c) / r; float l = length(d);
  if (length(d + vec2(-.18, .20)) < 1.12) k *= .55;
  if (l > 1.) return;
  k = hex(255., 212., 122.) * (.72 + .50 * smoothstep(-.7, .7, dot(d, vec2(-.7, .7))));
  if (l < .72) k = hex(92., 14., 34.);
  if (l < .62) k = mix(hex(148., 18., 44.), hex(238., 66., 82.), smoothstep(-.5, .5, dot(d, vec2(.7, -.7))));   /* light gathers on the side away from the lamp */
  if (length(d - vec2(-.24, .26)) < .20) k = hex(255., 224., 214.);
  if (l < .13) k = hex(52., 12., 28.);
}
/* a blued screw, slot and all */
void screw(inout vec3 k, vec2 q, vec2 c, float r, float a){
  vec2 d = (q - c) / r; float l = length(d);
  if (l > 1.25) return;
  if (l > 1.){ k *= .45; return; }
  k = mix(hex(24., 44., 116.), hex(96., 142., 222.), smoothstep(-.7, .8, dot(d, vec2(-.7, .7))));
  if (l > .80) k = d.y - d.x > 0. ? hex(156., 192., 244.) : hex(18., 28., 78.);
  if (abs(dot(d, vec2(cos(a), sin(a)))) < .17) k = hex(12., 14., 40.);
  if (length(d - vec2(-.38, .40)) < .17) k = hex(226., 236., 250.);
}
/* the bridges that lie over the train: tapering fingers, each reaching from the edge to a pivot */
float fingers(vec2 q){
  float d = bar(q, vec2(.86, -.02), W2, .115, .080);
  d = min(d, bar(q, vec2(.78, .56), W3, .110, .080));
  d = min(d, bar(q, vec2(-.90, -.10), W4, .115, .080));
  return min(d, bar(q, vec2(-.72, -.70), WE, .075, .060));
}
float barrelBr(vec2 q){
  float d = min(length(q - W1) - .43, length(q - W0) - .245);
  d = min(d, bar(q, vec2(-.70, .30), vec2(.10, .74), .20, .14));
  return max(d, length(q) - .90);
}
/* a plate of nickel, striped, with a polished slope all round it. d: its own distance, dl: the same a step toward the lamp */
vec3 nickel(vec2 q, float d, float dl){
  float st = fract((q.x * .80 + q.y * .60) * 4.6);
  vec3 k = mix(hex(132., 130., 142.), hex(226., 216., 200.), smoothstep(.02, .60, st) * (1. - smoothstep(.90, .98, st)));
  float bv = clamp((dl - d) / .028, -1., 1.), e = smoothstep(-.042, -.022, d);
  return mix(k, bv > 0. ? hex(255., 248., 226.) : hex(96., 88., 100.), e * smoothstep(.1, .5, abs(bv)));
}
vec3 movement(vec2 q){
  float rr = length(q), a = atan(q.y, q.x);
  const vec2 L = vec2(-.02, .02);
  if (rr > .92){                                         /* the ring it sits in */
    vec3 k = mix(hex(188., 180., 170.), hex(236., 226., 204.), .5) * sunray(a);
    if (rr < .945) k = q.y - q.x > 0. ? hex(58., 52., 62.) : hex(250., 240., 214.);
    screw(k, q, vec2(cos(2.62), sin(2.62)) * .985, .05, .4); screw(k, q, vec2(cos(-.55), sin(-.55)) * .985, .05, 1.2);
    return k;
  }
  /* the bottom plate, in shadow, ground all over in small overlapping rounds */
  vec2 g = q * 6.6; g.x += .5 * step(1., mod(floor(g.y), 2.)); g = fract(g) - .5;
  vec3 k = hex(94., 86., 94.) * (.62 + .55 * (1. - smoothstep(.1, .55, length(g))) + .25 * (g.y - g.x));
  k *= .55 + .45 * smoothstep(-.02, .26, min(min(length(q - W2) - .25, length(q - W3) - .2), min(length(q - W4) - .2, length(q - BC) - .40)));
  vec3 gold = hex(238., 184., 92.), pale = hex(246., 212., 136.), steel = hex(206., 208., 216.);
  wheel(k, q, W3, .215, 20., .4, 4., gold);
  wheel(k, q, W4, .225, 20., 1.2, 5., gold);
  wheel(k, q, W2, .285, 26., 0., 5., pale);
  /* the escape wheel: hooked teeth */
  vec2 d = q - WE; float er = length(d) / .192, ea = atan(d.y, d.x);
  float hk = fract(ea * 9. / 6.2832 + .3);
  if (er < 1.32) k = mix(hex(30., 26., 38.), k, smoothstep(1.16, 1.32, er));
  if (er < .68 + .48 * hk * hk && (er > .46 || abs(sin(ea * 2.)) * er < .11 || er < .2)) k = steel * sunray(ea) * (er > .6 ? 1.15 : .92);
  /* fingers, and the shadow they throw */
  float fs = fingers(q + vec2(-.034, .040)), f = fingers(q);
  if (fs < 0.) k *= .40;
  if (f < 0.) k = nickel(q, f, fingers(q + L));
  jewel(k, q, W2, .078); jewel(k, q, W3, .074); jewel(k, q, W4, .074); jewel(k, q, WE, .060);
  screw(k, q, vec2(.79, .00), .062, .9); screw(k, q, vec2(.72, .515), .058, 2.2); screw(k, q, vec2(-.82, -.108), .062, 2.7); screw(k, q, vec2(-.655, -.635), .054, .3);
  /* the well the balance swings in */
  vec2 db = q - BC; float r1 = length(db) / .40, ab = atan(db.y, db.x);
  if (r1 < 1.14) k = mix(hex(24., 21., 34.), hex(58., 50., 62.), smoothstep(.75, 1.14, r1) * (db.y - db.x > 0. ? .3 : 1.));
  /* the lever, with its two pale stones, between the escape wheel and the balance */
  vec2 lv = vec2(-.265, -.455);
  if (bar(q, lv, vec2(.02, -.425), .030, .020) < 0. || bar(q, lv + vec2(-.05, .085), lv + vec2(-.04, -.085), .024, .024) < 0.) k = steel * (q.y > lv.y ? 1.1 : .8);
  if (length(q - lv - vec2(-.065, .088)) < .026 || length(q - lv - vec2(-.055, -.088)) < .026) k = hex(208., 126., 126.);
  jewel(k, q, lv, .050);
  if (r1 < 1.12){
    if (r1 < .60 && r1 > .10){                           /* the hairspring, a blue spiral */
      float s = fract(r1 * 7.6 - ab / 6.2832);
      if (s < .52) k = mix(hex(70., 104., 186.), hex(196., 216., 250.), smoothstep(-.4, .9, dot(normalize(db), vec2(-.7, .7))));
    }
    float arm = abs(dot(db, vec2(.50, .866)));           /* two arms */
    if (r1 < .86 && arm < .030) k = pale * (dot(db, vec2(.50, .866)) > 0. ? 1.10 : .74);
    float ph = fract(ab * 14. / 6.2832) - .5;
    if (r1 > .96 && r1 < 1.09 && abs(ph) < .24) k = gold * (ph > 0. ? 1.15 : .8);             /* the timing screws round the rim */
    if (r1 > .78 && r1 < 1.0){
      k = pale * (.82 + .36 * pow(abs(cos(ab - 2.2)), 4.));
      if (r1 < .815 || r1 > .975) k *= db.y - db.x > 0. == (r1 > .9) ? 1.18 : .60;
    }
  }
  /* the balance cock: one arm out over it */
  vec2 CF = vec2(.62, -.66);
  float cs = bar(q + vec2(-.036, .042), CF, BC, .155, .088), cc = bar(q, CF, BC, .155, .088);
  if (cs < 0.) k *= .40;
  if (cc < 0. && rr < .915) k = nickel(q, cc, bar(q + L, CF, BC, .155, .088));
  if (abs(length(q - BC) - .118) < .016 && cc > -.05 && q.y > BC.y) k = steel;
  if (bar(q, BC + vec2(-.08, .09), BC + vec2(-.19, .19), .020, .010) < 0.) k = steel * 1.1;                      /* the regulator's pointer */
  jewel(k, q, BC, .090);
  screw(k, q, vec2(.60, -.645), .078, .5);
  /* the barrel bridge, and the two steel wheels on top of it */
  float bs = barrelBr(q + vec2(-.034, .040)), bb = barrelBr(q);
  if (bs < 0. && bb > 0.) k *= .40;
  if (bb < 0.) k = nickel(q, bb, barrelBr(q + L));
  wheel(k, q, W0, .170, 16., .3, 0., steel);
  wheel(k, q, W1, .320, 32., .0, 0., steel);
  float w1 = length(q - W1) / .32, wa = atan(q.y - W1.y, q.x - W1.x);
  if (w1 < .80 && w1 > .30) k = mix(hex(122., 124., 142.), hex(244., 238., 222.), .5 + .5 * cos((wa - w1 * 3.4) * 3. - 1.)) * (.92 + .12 * sin(w1 * 70.));   /* snailing: curved rays */
  if (abs(w1 - .80) < .035) k = hex(84., 82., 98.);
  if (length(q - W0) < .115) k = steel * sunray(atan(q.y - W0.y, q.x - W0.x) + 1.) * .95;
  screw(k, q, W1, .100, .7); screw(k, q, W0, .070, 2.);
  if (bar(q, vec2(-.05, .52), vec2(.0, .40), .030, .016) < 0.) k = steel * 1.1;                                    /* the click that holds the spring */
  screw(k, q, vec2(-.045, .525), .040, 1.4); screw(k, q, vec2(-.72, .13), .056, 1.); screw(k, q, vec2(-.22, .80), .050, 2.4);
  return k;
}
/* ── outside ── */
/* a freighter crossing, bows to the right: engines, a long hull with lit decks, a bridge tower */
void ship(inout vec3 c, vec2 q){
  if (q.x < -.30 || q.x > .14 || abs(q.y) > .06) return;
  float tr = exp(-pow(q.y / (.0050 + .012 * (1. - smoothstep(-.30, -.10, q.x))), 2.)) * smoothstep(-.30, -.10, q.x) * step(q.x, -.095);
  c += hex(110., 176., 236.) * .70 * tr;
  float hy = q.y + .004;
  float up = q.x > .02 ? mix(.017, .003, (q.x - .02) / .105) : q.x > -.075 ? .017 : .022, dn = q.x > .0 ? mix(.017, .002, q.x / .125) : q.x > -.06 ? .017 : .024;
  bool hull = q.x > -.10 && q.x < .125 && hy < up && hy > -dn;
  bool tower = q.x > -.064 && q.x < -.022 - (hy - .017) * .7 && hy >= .015 && hy < .040;
  bool fin = q.x > -.092 && q.x < -.040 && hy <= -.015 && hy > -.044 && q.x < -.040 + (hy + .015) * .8 - .0;
  if (hull || tower || fin){
    float v = tower ? .8 : fin ? .15 : smoothstep(-dn, up, hy);
    c = mix(hex(76., 82., 114.), hex(182., 190., 208.), smoothstep(.35, .75, v));
    if (hull && abs(q.x - .018) < .008) c = mix(hex(110., 56., 62.), hex(206., 112., 98.), v);                  /* one painted band */
    if (hull && abs(hy + .002) < .0030 && fract(q.x * 78.) < .55 && q.x > -.08 && q.x < .09) c = hex(226., 190., 136.);
    if (tower && abs(hy - .031) < .0030) c = hex(255., 220., 150.);
    if (q.x < -.088) c = hex(58., 60., 88.);
  }
  if (q.x < -.096 && q.x > -.108){ if (min(abs(hy - .009), abs(hy + .012)) < .0062) c = hex(206., 238., 255.); }
}
void dart(inout vec3 c, vec2 q, float z){                 /* its escort, small and quick */
  q /= z;
  c += hex(255., 176., 110.) * .75 * exp(-pow(q.y / .10, 2.)) * smoothstep(-3.6, -.5, q.x) * step(q.x, -.5);
  if (q.x > -.55 && q.x < 1. && abs(q.y) < .34 * (1. - q.x) * .65) c = q.y > 0. ? hex(206., 210., 222.) : hex(84., 88., 118.);
}
vec3 skyc(vec2 p){
  vec3 c = mix(hex(54., 72., 118.), hex(18., 22., 52.), smoothstep(.69, .97, p.y));
  /* a nebula, two colours of it */
  float n = fbm3(p * vec2(5., 7.) + vec2(p.y * 4., 2.)), n2 = fbm3(p * vec2(6., 8.) + 14.);
  c = mix(c, hex(132., 82., 128.), .75 * smoothstep(.42, .66, n) * smoothstep(.72, .84, p.y));
  c = mix(c, hex(70., 130., 156.), .55 * smoothstep(.46, .68, n2) * smoothstep(.70, .80, p.y));
  vec2 sg = p * 19., id = floor(sg); float h = hash(id + 11.);
  if (h < .34){
    float r = length(fract(sg) - .5 - (vec2(hash(id + 1.), hash(id + 2.)) - .5) * .5);
    c += mix(hex(255., 214., 170.), hex(214., 226., 255.), step(.2, h)) * exp(-r * r * mix(300., 90., pow(fract(h * 53.), 3.))) * (.35 + .75 * fract(h * 29.));
  }
  /* a ringed world on the right */
  vec2 w = (p - vec2(.262, .950)) / .036; w = vec2(.95 * w.x + .31 * w.y, -.31 * w.x + .95 * w.y);
  float wr = length(w), rg = length(w / vec2(2.35, .52));
  bool ring = rg < 1. && rg > .66;
  if (ring && w.y > 0.) c = mix(hex(150., 122., 122.), hex(232., 200., 160.), smoothstep(.66, .95, rg)) * (abs(rg - .82) < .03 ? .5 : .95);
  if (wr < 1.) c = mix(hex(48., 42., 76.), mix(hex(210., 150., 120.), hex(244., 214., 170.), .5 + .5 * sin(w.y * 9.)), smoothstep(-.35, .45, dot(w, vec2(-.75, .30))));
  if (ring && w.y <= 0.) c = mix(hex(150., 122., 122.), hex(240., 210., 168.), smoothstep(.66, .95, rg)) * (abs(rg - .82) < .03 ? .5 : 1.);
  ship(c, (p - vec2(-.026, .900)) / 1.10);
  dart(c, p - vec2(.090, .958), .018); dart(c, p - vec2(-.055, .805), .021);
  /* the city under it */
  float bx = floor(p.x * 34.), sk = .706 + .052 * hash(vec2(bx, 3.)) * hash(vec2(bx, 8.)) + .030 * step(.72, hash(vec2(floor(p.x * 15.), 5.)));
  if (p.y < sk){
    c = mix(hex(20., 24., 46.), hex(40., 48., 78.), hash(vec2(bx, 6.)));
    vec2 lw = p * vec2(102., 90.), li = floor(lw); lw = fract(lw);
    if (hash(li) > .74 && lw.x > .2 && lw.y > .3) c = hash(li + 4.) > .3 ? hex(206., 154., 98.) : hex(112., 142., 172.);
  }
  return c;
}
/* ── the things on the desk ── */
/* a full-face racing helmet, turned a little to the left: a pale shell, so it stands off the night, and a dark visor */
bool helmet(inout vec3 c, vec2 p){
  vec2 n = (p - HC) / vec2(.126, .126);
  vec2 cq = (n - vec2(-.42, -.50)) / vec2(.74, .46);
  float sh = length(n / vec2(1., n.y < 0. ? 1.12 : 1.)) - 1.;                                 /* the skull of it */
  float ch = pow(pow(abs(cq.x), 2.6) + pow(abs(cq.y), 2.6), 1. / 2.6) - 1.;                   /* the chin bar, pushed forward */
  float d = min(sh, ch);
  if (d > 0. || n.y < -.93) return false;
  float z = sqrt(max(1. - min(dot(n, n), 1.), 0.));
  vec3 nn = normalize(mix(vec3(n, z), vec3(cq * vec2(.8, .7), .55), (1. - smoothstep(-.25, .10, ch)) * (1. - smoothstep(-.35, -.10, n.y))));
  float df = clamp(dot(nn, vec3(-.62, .46, .60)), 0., 1.), rim = smoothstep(.74, 1., length(n)) * smoothstep(-.1, .8, n.x + n.y * .4);
  vec3 k = hex(214., 202., 180.);                        /* cream, a broad red flash over the crown with a navy line under it */
  float bd = n.y - .66 + .40 * (n.x + .15) * (n.x + .15);
  if (bd > -.10) k = hex(158., 66., 62.);
  if (bd > .16) k = hex(214., 202., 180.);
  if (abs(bd + .13) < .040) k = hex(44., 54., 96.);
  float lo = n.y + .60 + .26 * (n.x + .2);               /* and the same red low on the chin */
  if (lo < 0.) k = hex(150., 64., 62.);
  if (abs(lo - .05) < .035) k = hex(44., 54., 96.);
  c = lt(k * (.46 + .74 * df), .12 + .80 * df);
  c += hex(255., 226., 180.) * .26 * pow(max(dot(nn, normalize(vec3(-.45, .55, .85))), 0.), 24.);
  /* the opening, and the visor in it: a dark band that wraps round to the hinge */
  float vy = n.y - .05 + .10 * n.x * n.x - .04 * n.x;
  float vx = n.x < .26 ? 0. : (n.x - .26) / .24;
  float vis = length(vec2(vx, vy / .270));
  if (vis < 1.16) c = hex(24., 22., 34.);
  if (vis < 1.){
    c = mix(hex(12., 14., 28.), hex(44., 52., 86.), smoothstep(-.20, .26, vy));
    float lv = abs(vy - .07 - .10 * (n.x + .5));
    c = mix(c, hex(255., 196., 112.), .95 * (1. - smoothstep(.050, .085, lv)) * smoothstep(-.90, -.76, n.x) * (1. - smoothstep(-.34, -.20, n.x)));       /* the lamp in it */
    c = mix(c, hex(108., 146., 206.), .75 * (1. - smoothstep(.04, .08, abs(n.x - .12 + vy * .35))) * smoothstep(-.18, -.05, vy));                        /* the window */
  }
  float pv = length(n - vec2(.50, .05));                  /* the hinge */
  if (pv < .135) c = pv < .085 ? hex(176., 160., 140.) : hex(40., 38., 54.);
  for (int i = 0; i < 2; i++){                            /* air holes in the chin */
    if (bar(n, vec2(-.90 + .27 * float(i), -.47), vec2(-.76 + .27 * float(i), -.45), .050, .050) < 0.) c = hex(22., 20., 32.);
  }
  if (n.y < -.84) c = hex(30., 27., 38.);                 /* the padding it stands on */
  c = mix(c, hex(118., 152., 212.), .55 * rim);
  return true;
}
/* a glass dish with the small parts in it: a wheel, two stones, a screw */
void dish(inout vec3 c, vec2 p){
  vec2 q = (p - vec2(.345, .190)) / vec2(.047, .036);
  float r = length(q);
  if (length(q - vec2(.12, -.18)) < 1.06) c *= .50;
  if (r > 1.) return;
  c = mix(c * 1.5, hex(96., 104., 126.), .30);
  vec2 g = q - vec2(-.24, .12); float gr = length(g), ga = atan(g.y, g.x);
  if (gr < .46 + .07 * step(0., cos(ga * 9.)) && (gr > .27 || abs(sin(ga * 1.5)) * gr < .07)) c = hex(232., 178., 88.) * (g.y - g.x > 0. ? 1.08 : .72);
  screw(c, q, vec2(.42, .22), .22, .6);
  if (length(q - vec2(.22, -.42)) < .17) c = q.y > -.42 ? hex(226., 72., 84.) : hex(140., 24., 46.);
  if (r > .84) c = mix(hex(86., 92., 116.), hex(244., 226., 190.), smoothstep(-.2, .9, dot(q, vec2(-.62, .78))));
  if (r > .84 && dot(q, vec2(.62, -.78)) > .6) c = hex(150., 172., 210.);
}
/* the watch that is worn, taken off for the evening and left where the light falls: dark strap, cream dial */
void worn(inout vec3 c, vec2 p){
  const float CR = .0445;
  vec2 o = vec2(-.316, .500), ax = normalize(vec2(.60, .80)), q = p - o;
  float u = dot(q, ax), v = dot(q, vec2(-ax.y, ax.x)), sw = .0235 - .030 * max(abs(u) - .04, 0.);
  float su = dot(q - vec2(.007, -.009), ax), sv = dot(q - vec2(.007, -.009), vec2(-ax.y, ax.x));
  if ((abs(su) < .112 && abs(sv) < sw + .002) || length(q - vec2(.008, -.010)) < CR + .002) c *= .42;
  if (abs(u) < .110 && abs(v) < sw){                      /* the strap, a pale line woven down the middle */
    float e = v / sw;
    c = lt(hex(66., 82., 112.) * (.72 + .45 * smoothstep(-.8, .7, e)), .70);
    if (abs(e) < .22) c = lt(hex(176., 150., 122.), .70);
    if (u < -.092) c = lt(hex(196., 160., 104.), .75) * (e > 0. ? 1.05 : .72);                 /* its buckle */
  }
  if (length(q - (CR + .002) * vec2(ax.y, -ax.x)) < .0075) c = hex(222., 180., 108.);          /* the crown */
  vec2 d = q / CR; float r = length(d);
  if (r > 1.) return;
  float a = atan(d.x, d.y), li = smoothstep(-.7, .8, dot(d, vec2(-.62, .78)));
  c = mix(hex(58., 54., 68.), hex(238., 206., 146.), li);
  if (r > .78) return;
  c = hex(236., 220., 186.) * (.82 + .18 * li);
  if (r > .56 && r < .74 && abs(fract(a * 4. / 6.2832 + .5) - .5) < .060) c = hex(120., 92., 80.);
  if (min(seg(q, vec2(0.), .0170 * vec2(-.80, .60)), seg(q, vec2(0.), .0265 * vec2(.62, .78))) < .0046) c = hex(30., 30., 52.);
}
/* one book of the stack, its spine to us */
void book(inout vec3 c, vec2 p, float x0, float x1, float y0, float h, vec3 col, float id){
  float f = (p.y - y0) / h;
  if (f < 0. || f > 1. || p.x < x0 || p.x > x1) return;
  float rd = 1. - pow(abs(f - .5) * 2., 4.);              /* a rounded back */
  vec3 k = col * (.62 + .50 * smoothstep(0., .75, f)) * (.70 + .30 * rd) * (.92 + .14 * noise(p * vec2(30., 90.)));
  float e = x1 - p.x;
  if (abs(e - .022) < .0034 || abs(e - .034) < .0022 || abs(e - .165) < .0034) k = hex(238., 194., 112.) * (.6 + .5 * f);          /* gilt bands */
  if (e > .058 && e < .138 && abs(f - .52) < (id < 1.5 ? .24 : .17)) k = id < 1.5 ? hex(232., 214., 176.) * (.8 + .25 * f) : hex(238., 200., 128.) * (.7 + .4 * f);   /* a label: what is on it cannot be read from here */
  if (id < 1.5 && e > .070 && e < .126 && abs(f - .52) < .07) k = hex(96., 70., 66.);
  if (f < .09) k *= .35;
  c = lt(k, .58 + .32 * smoothstep(-.40, -.20, p.x));
}
/* an open lamp shade on a sprung arm, and its light in the air */
void lamp(inout vec3 c, vec2 p){
  if (p.x < -.05){
    float am = min(seg(p, vec2(-.372, .60), vec2(-.385, .80)), seg(p, vec2(-.385, .80), vec2(-.318, .955)));
    if (am < .0068) c = lt(hex(150., 146., 150.), .35) * (.7 + .6 * step(am, .003));
    if (length(p - vec2(-.385, .80)) < .015) c = lt(hex(190., 160., 110.), .55);
  }
  vec2 ax = normalize(vec2(.42, -1.)), o = vec2(-.318, .962), q = p - o;
  float t = dot(q, ax), s = dot(q, vec2(-ax.y, ax.x));
  float w = mix(.030, .096, smoothstep(0., .105, t));
  if (t > -.012 && t < .112 && abs(s) < w){               /* the shade, green enamel */
    float v = s / w;
    c = mix(hex(18., 52., 50.), hex(70., 138., 118.), (1. - smoothstep(-.45, .75, abs(v + .25))));
    if (abs(v + .42) < .09) c = hex(184., 226., 200.);
    if (t < .012) c = lt(hex(190., 160., 110.), .5);
    if (t > .101) c = hex(196., 214., 184.);
  }
  float m = length(vec2((t - .112) / .026, s / .096));
  if (m < 1.){ c = mix(hex(255., 250., 222.), hex(255., 206., 122.), smoothstep(.1, .9, length(vec2((t - .114) / .020, s / .050)))); }
}
void flask(inout vec3 c, vec2 p){
  vec2 f = p - vec2(-.055, .640);
  float fw = f.y < .070 ? mix(.054, .0135, clamp(f.y / .070, 0., 1.)) : (f.y > .112 ? .0195 : .0135);
  bool bt = length(f / vec2(.054, .017)) < 1.;
  if (!((f.y > 0. && f.y < .120 && abs(f.x) < fw) || (f.y <= 0. && bt))) return;
  c = mix(c, hex(150., 176., 196.), .16);
  float v = f.x / max(fw, .001);
  if (f.y < .028){                                        /* something green left in it */
    c = mix(hex(148., 214., 146.), hex(44., 116., 92.), smoothstep(-.7, .8, v));
    if (abs(f.y - .024) < .005) c = hex(206., 244., 190.);
    if (length((f - vec2(.018, .004)) / vec2(.016, .008)) < 1.) c = hex(190., 246., 170.);
  }
  if (f.y > 0. && abs(f.x) > fw - .0052) c = f.x < 0. ? hex(250., 226., 184.) : hex(128., 160., 206.);
  if (f.y <= 0. && length(f / vec2(.054, .017)) > .82) c = hex(150., 190., 180.);
  if (abs(v + .50) < .10 && f.y > .034 && f.y < .106) c = hex(255., 240., 210.);
  if (f.y > .112) c = f.x < .004 ? hex(240., 222., 190.) : hex(136., 158., 190.);
}
vec3 bench(vec2 p){
  /* boards running away from us */
  float w = 1. / (1.5 - p.y), s = p.x * w * 7. + .5, row = floor(s), fr = fract(s);
  float gr = noise(vec2(s * 7. + row * 3.1 + .8 * noise(vec2(w * 9., row)), w * 9. + row * 7.3));
  vec2 lp = (p - vec2(-.16, .56)) / vec2(.44, .42);
  float l = exp(-dot(lp, lp));
  vec3 c = hex(134., 90., 66.) * (.62 + .55 * gr) * (.86 + .24 * hash(vec2(row, 5.)));
  c *= 1. - .6 * (1. - smoothstep(.02, .07, fr));
  c = lt(c, .02 + 1.0 * l) * (.55 + .60 * l);
  return c;
}
float under(vec2 p, vec2 c, vec2 r, float k){ return 1. - k * (1. - smoothstep(.55, 1.08, length((p - c) / r))); }
vec3 lensview(vec2 p, vec2 le, float e){
  vec3 k = movement((p - LC) / (LR * .985));
  k = k * vec3(1.06, 1., .90);
  /* the lamp is upper left: the light thins out toward the lower right */
  k *= .80 + .30 * (1. - smoothstep(-.9, 1.1, dot(le, vec2(.6, -.7))));
  /* glass over it: a soft window high on the left, a bright line where the edge turns */
  float gl = dot(le / max(e, .001), vec2(-.62, .78));
  k = mix(k, hex(250., 240., 220.), .30 * smoothstep(.72, .80, e) * (1. - smoothstep(.90, .955, e)) * smoothstep(.80, .92, gl));
  k *= 1. - .50 * smoothstep(.93, 1., e);
  return k;
}
vec3 motif(vec2 p){
  vec2 le = (p - LC) / LR; float e = length(le);
  if (e < 1.) return clamp(lensview(p, le, e), 0., 1.);
  vec3 c;
  const float DE = .640;                                  /* the far edge of the desk */
  if (p.y > DE){
    /* the window: a frame, a sill, one upright */
    c = skyc(p);
    float nearL = exp(-pow(length((p - vec2(-.27, .82)) / vec2(.20, .24)), 2.));
    vec3 wood = lt(hex(120., 104., 104.), .10 + .75 * nearL);
    if (p.x < -.200) c = lt(hex(96., 84., 92.) * (.86 + .3 * fbm3(p * vec2(9., 5.))), .03 + .62 * nearL);       /* the wall behind the lamp */
    if (abs(p.x + .200) < .014) c = wood * (p.x < -.200 ? 1.2 : .7);
    if (abs(p.x - .118) < .0085) c = wood * (p.x < .118 ? 1.0 : .6);
    if (p.y < .690){ c = wood * (p.y > .683 ? 1.45 : .80); if (p.y < .650) c *= .45; }
    c += hex(255., 186., 104.) * .30 * exp(-length((p - vec2(-.265, .845)) * vec2(1., .9)) * 8.);
  } else {
    c = bench(p);
    if (p.y > DE - .006) c *= .5;
    c *= under(p, vec2(.02, .285), vec2(.33, .305), .62);         /* the shadow the big lens throws */
    c *= under(p, vec2(-.20, .610), vec2(.20, .030), .60);
    c *= under(p, vec2(.285, .622), vec2(.155, .035), .70);
    c *= under(p, vec2(-.02, .628), vec2(.085, .018), .5);
  }
  /* the books */
  if (p.x < -.10 && p.y > .59 && p.y < .79){
    book(c, p, -.41, -.138, .606, .040, hex(74., 104., 92.), 1.);
    book(c, p, -.41, -.160, .646, .032, hex(196., 160., 96.), 2.);
    book(c, p, -.41, -.128, .678, .038, hex(128., 68., 64.), 1.);
    book(c, p, -.41, -.172, .716, .028, hex(70., 88., 134.), 2.);
    if (p.x > -.36 && p.x < -.150 && p.y > .744 && p.y < .744 + .030 * (1. - pow(abs(p.x + .255) / .108, 2.) * .55)){         /* one left open, face down, to keep the place */
      float u = (p.x + .255) / .105;
      c = lt(mix(hex(206., 176., 120.), hex(120., 92., 72.), smoothstep(-.1, .2, u)), .75);
      if (p.y < .7490) c = hex(236., 222., 190.);
      if (abs(u) < .05) c = lt(hex(96., 66., 58.), .6);
    }
    if (abs(p.x + .182 - .004 * sin(p.y * 90.)) < .0040 && p.y > .690 && p.y < .748) c = hex(196., 96., 86.);                  /* a ribbon */
  }
  /* the lamp's light in the air, down over the books */
  vec2 lq = p - vec2(-.318, .962); float lt0 = dot(lq, vec2(.387, -.922)), ls = dot(lq, vec2(.922, .387));
  c += hex(255., 196., 116.) * .20 * smoothstep(.10, .13, lt0) * exp(-(lt0 - .11) * 4.2) * (1. - smoothstep(.75, 1.05, abs(ls) / (.090 + (lt0 - .11) * .42)));
  lamp(c, p);
  flask(c, p);
  helmet(c, p);
  /* the magnifier's arm, from its clamp at the right edge */
  vec2 j0 = vec2(.392, .560), j1 = vec2(.352, .400), j2 = vec2(.285, .345);
  float am = min(seg(p, j0, j1), seg(p, j1, j2));
  if (am < .0115) c = lt(hex(104., 104., 124.), .5) * (am < .004 ? 1.7 : .72);
  float jd = length(p - j1);
  if (jd < .023) c = lt(hex(196., 160., 104.), .75) * (jd > .017 ? .55 : p.y - j1.y > p.x - j1.x ? 1.15 : .8);
  if (jd < .008) c = hex(44., 40., 54.);
  /* tweezers down the left side: joined at the top, bowed, meeting again only at the points */
  vec2 ta = vec2(-.300, .035), tb = vec2(-.365, .335), td = normalize(tb - ta);
  for (int i = 0; i < 2; i++){
    vec2 pt = p - ta - (i == 0 ? vec2(.011, -.009) : vec2(0.));
    float tt = dot(pt, td) / length(tb - ta), tp = dot(pt, vec2(-td.y, td.x));
    float ts = .0030 + .0165 * smoothstep(0., .34, tt) * (1. - smoothstep(.36, .92, tt)), tw = .0030 + .0050 * smoothstep(.05, .45, tt);
    if (tt > 0. && tt < 1. && abs(abs(tp) - ts) < tw) c = i == 0 ? c * .42 : lt((tp > 0. ? hex(214., 214., 218.) : hex(132., 138., 162.)) * (tt > .52 && tt < .74 && fract(tt * 46.) < .4 ? .62 : 1.), .66);
  }
  vec2 da = vec2(.215, .052), db = vec2(.392, .108), dd = normalize(db - da);
  float dt = dot(p - da, dd) / length(db - da), dp = dot(p - da, vec2(-dd.y, dd.x));
  float dw = dt < .06 ? .0065 : dt < .42 ? .0045 : dt < .50 ? .0105 : .0135;
  if (dt > 0. && dt < 1.){
    if (abs(dp + .013) < dw) c *= .45;
    if (abs(dp) < dw){
      vec3 k = dt < .42 ? hex(206., 210., 222.) : dt < .50 ? hex(236., 188., 104.) : mix(hex(104., 50., 50.), hex(150., 78., 70.), step(.5, fract(dt * 16.)));
      c = lt(k * (dp > .001 ? 1.15 : .60), .62);
    }
  }
  dish(c, p);
  screw(c, p, vec2(.300, .125), .0115, .6);
  worn(c, p);
  /* the rim of the lens: black steel outside, a brass lip inside */
  float e2 = length((p - LC) / (LR + .021)), hl = dot(normalize(le), vec2(-.62, .78));
  if (length((p - LC - vec2(.006, -.012)) / (LR + .021)) < 1.) c *= .30;
  if (e2 < 1.){
    float t = (length(p - LC) - length((p - LC) / e)) / .021;                                  /* 0 at the glass, 1 outside */
    vec3 k = mix(hex(38., 38., 54.), hex(134., 138., 160.), smoothstep(.2, .95, hl) * (1. - abs(t - .65) * 1.6));
    k = mix(k, hex(74., 96., 146.), .8 * smoothstep(.35, .95, -hl) * smoothstep(.70, .95, t));
    if (t < .34) k = mix(hex(120., 82., 48.), hex(255., 220., 142.), smoothstep(-.6, .9, hl));
    c = k;
  }
  if (length(p - j2) < .019) c = lt(hex(120., 120., 142.), .5) * (p.y - j2.y > p.x - j2.x ? 1.3 : .7);
  return clamp(c, 0., 1.);
}
float dir(vec2 p){
  vec2 le = (p - LC) / LR; float e = length(le);
  if (e < 1.09){
    vec2 q = le / .985;
    if (length(q) > .90) return atan(q.y, q.x) + 1.5708;
    vec2 d = q - W1;
    if (length(d) < .36) return atan(d.y, d.x) + 1.5708;
    d = q - BC; if (length(d) < .45) return atan(d.y, d.x) + 1.5708;
    d = q - W2; if (length(d) < .31) return atan(d.y, d.x) + 1.5708;
    d = q - W3; if (length(d) < .24) return atan(d.y, d.x) + 1.5708;
    d = q - W4; if (length(d) < .25) return atan(d.y, d.x) + 1.5708;
    return -.93;
  }
  if (p.y < .60) return atan(1.5 - p.y, -p.x) + (noise(p * 5.) - .5) * .2;
  vec2 h = (p - HC) / .126;
  if (dot(h, h) < 1.1) return atan(h.y, h.x) + 1.5708;
  if (p.x < -.13 && p.y < .75) return 0.;
  if (p.x < -.20 && p.y > .84) return -1.17;
  if (abs(p.x + .055) < .05 && p.y < .76) return 1.5708;
  if (p.x > -.2 && p.y > .69) return .5 + (noise(p * 4.) - .5) * .8;
  return 1.5708 + (noise(p * 3.) - .5) * .7;
}
`;
