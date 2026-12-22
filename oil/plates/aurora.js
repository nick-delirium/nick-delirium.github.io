/* Aurora: light through glass. A table at dusk against a wall that is itself a slow evening gradient (teal, violet,
   rose, apricot). Low window light comes from the right and brings the shadow of a tree with it; a prism throws a fan of
   colour across the table and up the wall behind a carafe of water, which shows it flipped, and cut into slices by the
   flutes round its foot: every facet of glass bends the room its own way. In the carafe a branch of honesty, whose seed
   cases are as thin as paper and take the colour of whatever is behind them. A cut tumbler with a little tea in it and
   the carafe's stopper, a glass ball with the room upside down inside, keep it company; so do three small cards painted
   with evening gradients. The wood is polished, and gives everything back.
   Table edge at .34. Eye lands where the bright fan meets the carafe's dark left shoulder. */
(window.PLATES = window.PLATES || {}).aurora = `
const float TL = .34;
const vec2 FO = vec2(.20, -.02);
const vec2 SD = vec2(-.965, .26);                        /* the way shadows fall on the table */
float el(vec2 p, vec2 c, vec2 r){ return 1. - smoothstep(.65, 1., length((p - c) / r)); }
float eg(vec2 p, vec2 a, vec2 b){ vec2 e = b - a; return ((p.x - a.x) * e.y - (p.y - a.y) * e.x) / length(e); }
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)); }
float crR(float y){
  float k = 1. - smoothstep(.17, .25, y);
  float r = .13 * (1. - .22 * k * k);
  r = mix(r, .034, smoothstep(.45, .61, y));
  return r + .012 * smoothstep(.755, .77, y) + .005 * exp(-pow((y - .628) / .008, 2.));     /* a collar where the neck begins */
}
vec3 wallc(vec2 p){
  float g = clamp(.5 + .42 * p.x - .55 * (p.y - .62) + .24 * (fbm3(p * 1.6 + 2.) - .44), 0., 1.);
  vec3 c = mix(hex(38., 58., 72.), hex(98., 88., 138.), smoothstep(0., .38, g));
  c = mix(c, hex(178., 118., 132.), smoothstep(.36, .68, g));
  c = mix(c, hex(232., 178., 134.), smoothstep(.68, 1., g));
  return c * (.93 + .14 * noise(p * vec2(16., 13.)) + .05 * (noise(p * 52.) - .5));           /* old plaster */
}
/* the tree outside, as a shadow: 0 = light, 1 = leaf */
float leaves(vec2 p){
  float m = 1. - smoothstep(.004, .010, abs(p.y - .845 - .24 * (p.x - .60) + .05 * sin(p.x * 9.)) );
  m = max(m, 1. - smoothstep(.003, .008, seg(p, vec2(.44, .80), vec2(.27, .655))));
  for (int n = 0; n < 2; n++){
    vec2 g = p * (n == 0 ? 8. : 9.5) + (n == 0 ? vec2(0.) : vec2(.4, .7)), id = floor(g);
    float h = hash(id + 7. + float(n) * 9.);
    vec2 ce = (id + .5 - (n == 0 ? vec2(0.) : vec2(.4, .7))) / (n == 0 ? 8. : 9.5);           /* judged leaf by leaf, so none is cut off */
    float near = 1. - smoothstep(.02, .17, abs(ce.y - .79 - .22 * (ce.x - .55)) - .06 * step(ce.x, .42));
    float dn = n == 0 ? .66 : .42;
    if (h < dn * near){
      float a = 5.1 + 1.7 * (h / dn - .5) * 2.;
      vec2 o = fract(g) - .5 - (vec2(hash(id + 1.), hash(id + 2.)) - .5) * .16;
      o = vec2(cos(a) * o.x + sin(a) * o.y, -sin(a) * o.x + cos(a) * o.y);
      float w = .17 * (1. - pow(abs(o.x) / .40, 2.)) * (1. - .45 * o.x);
      m = max(m, 1. - smoothstep(-.02, .06, abs(o.y) - w));
    }
  }
  return m;
}
/* the table: broad polished boards, running side to side */
vec3 tablec(vec2 p){
  float dp = TL + .10 - p.y, z = 1. / dp;
  float row = floor(z * 1.15 + .35), fr = fract(z * 1.15 + .35);
  vec2 g = vec2(p.x * z * .55 + row * 3.7, z * 14.);
  float knot = length((vec2(p.x * z * .6, z) - vec2(-.55, 3.95)) * vec2(1.6, 3.));
  float grain = noise(vec2(g.x * 1.7, g.y * .42 + 2.6 * noise(vec2(g.x * .6, row)) + 2.5 * exp(-knot * 1.6)));
  float fine = noise(vec2(g.x * 5., g.y * 1.7));
  vec3 c = mix(hex(62., 52., 78.), hex(158., 114., 94.), smoothstep(-.7, .6, p.x));
  c *= .52 + .62 * smoothstep(.2, .8, grain) + .30 * fine;
  c *= .82 + .30 * hash(vec2(row, 4.));
  c *= 1. - .62 * (1. - smoothstep(.02, .09, fr));
  c = mix(c, c * 1.3, (1. - smoothstep(.10, .16, fr)) * step(.09, fr));
  vec3 w = wallc(vec2(p.x + (grain - .5) * .02, 2. * TL - p.y));
  c = mix(c, w, .10 + .26 * smoothstep(.18, TL, p.y) + .06 * grain);                          /* the wall in the polish, stronger the lower one looks */
  return c * (.72 + .28 * smoothstep(0., .3, p.y));
}
/* the fan of colour from the prism: rgb = colour, a = strength */
vec4 fan(vec2 p){
  vec2 w = p; if (p.y < TL) w.y = TL - (TL - p.y) * 2.;
  vec2 d = w - FO; float dist = length(d);
  if (d.x > .02 || d.y < .0) return vec4(0.);
  float u = (atan(d.y, -d.x) - 1.0) / .145 + (noise(w * 12.) - .5) * .10;
  float m = (1. - smoothstep(.82, 1.08, abs(u))) * smoothstep(.03, .09, dist);
  /* a much fainter second fan beside the first, its colours the other way round */
  float u2 = -(atan(d.y, -d.x) - .735) / .075;
  float m2 = (1. - smoothstep(.6, 1.1, abs(u2))) * smoothstep(.45, .75, dist) * .11;
  if (m <= 0. && m2 <= 0.) return vec4(0.);
  float k = ((m > m2 ? u : u2) * .5 + .5) * 5.;
  vec3 c = hex(128., 108., 196.);
  c = mix(c, hex(108., 146., 204.), smoothstep(.25, .75, k));
  c = mix(c, hex(134., 200., 164.), smoothstep(.95, 1.40, k));
  c = mix(c, hex(248., 232., 170.), smoothstep(1.90, 2.35, k));
  c = mix(c, hex(248., 186., 130.), smoothstep(2.85, 3.30, k));
  c = mix(c, hex(222., 132., 142.), smoothstep(3.80, 4.30, k));
  c *= .90 + .24 * noise(vec2(u * 9., dist * 1.4)) ;                                          /* rays inside it */
  c = mix(hex(252., 242., 218.), c, smoothstep(.05, .24, dist));
  return vec4(c, max(m * (.90 - .30 * smoothstep(.3, 1.2, dist)) * (p.y < TL ? 1.05 : 1.), m2));
}
/* what a round glass standing at b does to the light on the table: a = shadow, rgb = the light it gathers. Two bright
   curves close on a cusp, a beam runs on from it, a loose net of ripples lies between; the edges come apart in colour */
vec4 rsh(vec2 p, vec2 b, float len, float w){
  vec2 d = p - b;
  float t = dot(d, SD) / len, n = dot(d, vec2(SD.y, -SD.x));
  if (t < -.06 || t > 1.06) return vec4(0.);
  float a = abs(n) / w;
  float m = (1. - smoothstep(.8, 1.1, a)) * smoothstep(-.04, .04, t) * (1. - smoothstep(.92, 1.04, t));
  if (m <= 0.) return vec4(0.);
  float cu = w * .86 * pow(max(1. - t / .60, 0.), 1.35), on = smoothstep(.04, .16, t) * (1. - smoothstep(.56, .66, t));
  vec3 e = (vec3(abs(n) - cu) + vec3(-.0034, 0., .0034)) / .0062;
  vec3 k = exp(-e * e) * on;
  vec3 e2 = (vec3(abs(n)) + vec3(-.003, 0., .003)) / (w * .14 + .05 * w * t);
  k += .85 * exp(-e2 * e2) * smoothstep(.40, .60, t) * (1. - smoothstep(.70, .98, t));
  vec2 q = vec2(t * len * 24., n * 46.); q += 1.3 * vec2(noise(q * .7), noise(q * .7 + 8.));
  k += .50 * pow(1. - abs(2. * noise(q) - 1.), 7.) * step(cu * .4, w) * smoothstep(.05, .3, t) * (1. - smoothstep(.5, .9, t));
  return vec4(k * m, m * (.46 + .22 * smoothstep(.45, .95, a)));
}
/* a small card painted with an evening gradient */
void card(inout vec3 c, vec2 p, vec2 o, float a, float id){
  vec2 q = p - o; q.y /= .46;
  vec2 s = q - vec2(-.014, -.004);
  q = vec2(cos(a) * q.x + sin(a) * q.y, -sin(a) * q.x + cos(a) * q.y);
  s = vec2(cos(a) * s.x + sin(a) * s.y, -sin(a) * s.x + cos(a) * s.y);
  vec2 hs = vec2(.056, .080), e = abs(q) - hs, es = abs(s) - hs;
  c *= 1. - .50 * (1. - smoothstep(-.004, .008, max(es.x, es.y)));
  if (max(e.x, e.y) > 0.) return;
  float g = q.y / hs.y * .5 + .5 + .13 * sin(q.x * 26. + id * 2.) + .06 * (noise(q * 60.) - .5);
  vec3 k = id < 1.5 ? mix(hex(44., 92., 104.), hex(176., 120., 164.), g) : id < 2.5 ? mix(hex(236., 160., 112.), hex(92., 84., 148.), g) : mix(hex(196., 104., 116.), hex(244., 206., 150.), g);
  k = mix(k, id < 1.5 ? hex(142., 208., 176.) : id < 2.5 ? hex(250., 214., 160.) : hex(150., 128., 186.), .75 * exp(-pow((g - .52) / .13, 2.)));
  if (max(e.x, e.y) > -.0075) k = hex(226., 214., 200.);
  c = k * mix(.66, 1.04, smoothstep(-.42, -.02, o.x)) * (.94 + .1 * noise(p * 60.));
}
/* everything but the glass: wall, window light, table, shadows, cards, the fan */
vec3 scene0(vec2 p){
  vec3 c;
  if (p.y >= TL + (noise(vec2(p.x * 20., 1.)) - .5) * .003){
    c = wallc(p);
    float nb = (noise(p * 30.) - .5) * .008;
    float yb = .56 - .30 * (.60 - p.x);
    float inP = smoothstep(.055, .085, p.x + nb) * (1. - smoothstep(.605, .635, p.x + nb)) * smoothstep(yb, yb + .025, p.y + nb);
    float bars = max(1. - smoothstep(.012, .021, abs(p.x - .34 + nb)), 1. - smoothstep(.012, .021, abs(p.y - yb - .25 + nb)));
    float lv = inP > 0. ? leaves(p) : 0.;
    c = mix(c, hex(255., 222., 170.), .50 * inP * (1. - bars) * (1. - .80 * lv));

    c *= 1. - .24 * (1. - smoothstep(TL, TL + .05, p.y));
  } else {
    c = tablec(p);
    float nb = (noise(p * 14.) - .5) * .03, ex = p.x + (TL - p.y) * .6 + nb;
    c = mix(c, hex(248., 204., 154.) * (.70 + .5 * lum(c)), .60 * smoothstep(.05, .13, ex) * smoothstep(.012, .03, abs(ex - .36)));
    card(c, p, vec2(-.285, .066), .55, 1.);
    card(c, p, vec2(-.205, .046), .12, 2.);
    card(c, p, vec2(-.120, .066), -.42, 3.);
    vec4 s = vec4(0.);
    vec3 cc = hex(255., 234., 196.);
    if (p.x < .0){
      float t = dot(p - vec2(-.08, .195), SD) / .40;
      s = rsh(p, vec2(-.08, .195), .40, crR(.17 + t * .61) * .52);
      vec4 s2 = rsh(p, vec2(-.47, .118), .22, .042);
      if (s2.a > s.a){ s = s2; cc = hex(255., 186., 98.); }                                 /* the tea stains its light */
    } else {
      float q = -max(max(eg(p, vec2(.23, .10), vec2(.35, .155)), eg(p, vec2(.35, .155), vec2(.22, .20))),
                     max(eg(p, vec2(.22, .20), vec2(.09, .14)), eg(p, vec2(.09, .14), vec2(.23, .10))));
      s.a = .66 * smoothstep(-.004, .008, q);
      s.rgb = vec3(el(p, vec2(.198, .160), vec2(.052, .013)));
      s.rgb *= mix(hex(255., 170., 170.), hex(180., 220., 255.), smoothstep(.16, .24, p.x)) * 1.2;
    }
    vec2 e = (p - vec2(.03, .05)) / vec2(.075, .021);
    s.a = max(s.a, .55 * (1. - smoothstep(.7, 1.1, dot(e, e))));
    e = (p - vec2(.016, .050)) / vec2(.030, .0095);
    float br = length(e);
    s.rgb = max(s.rgb, vec3(exp(-pow((br - .85) / .22, 2.)), exp(-pow((br - .76) / .24, 2.)), exp(-pow((br - .66) / .26, 2.))) + (1. - smoothstep(.2, .7, br)));
    c = mix(c, c * vec3(.40, .41, .60), s.a);
    c += (cc - c * .55) * clamp(s.rgb, 0., 1.) * .92;
  }
  vec4 f = fan(p);
  return mix(c, f.rgb, f.a);
}
/* the stem of the branch inside the carafe, straight until the water breaks it */
float stemX(float y){ return -.080 + .016 * sin((y - .20) * 5.) + (y < .43 ? .016 : 0.); }
/* four panes of the window, bent round the glass. u across, v up, both 0..1 */
float panes(vec2 u){
  if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) return 0.;
  return step(.09, abs(u.x - .5)) * step(.055, abs(u.y - .52));
}
vec3 carafeC(vec2 p, float s, float r, float yb){
  float a = abs(s), se = sqrt(max(1. - s * s, 0.));
  float yf = .43 - .02 * se, ys = .43 + .02 * se;
  float NF = 9., fi = asin(clamp(s, -1., 1.)) * NF / 3.1416 + .5, lf = fract(fi) - .5;
  float ft = .318 + .020 * cos(lf * 3.1416) - .010 * se;                                      /* the flutes end in little arches */
  bool fl = p.y < ft && p.y > yb + .030;
  vec3 c;
  if (p.y < yf){
    vec2 q = vec2(-.08 - s * r * 1.15, p.y + .015 * se);
    if (fl) q += vec2(lf * .20, lf * .05 + .02 * (hash(vec2(floor(fi), 2.)) - .5));          /* each flute is a lens of its own */
    c = scene0(q) * vec3(.88, .95, .98) + vec3(.025, .038, .055);
    c = mix(c, hex(240., 228., 214.), .55 * (1. - smoothstep(0., .012, yf - p.y)));           /* light under the surface */
    if (fl){
      c = mix(c, hex(38., 42., 66.), .62 * smoothstep(.36, .47, lf));
      c = mix(c, hex(250., 236., 212.), .60 * (1. - smoothstep(.03, .09, abs(lf + .37))) * (.35 + .65 * smoothstep(-.3, .7, s)));
    } else if (p.y > yb + .030) c = mix(c, hex(250., 238., 216.), .45 * (1. - smoothstep(.002, .006, p.y - ft)));
    if (p.y < yb + .034){                                /* the thick foot: it holds light the way a lens does */
      c = mix(c, mix(hex(226., 200., 190.), hex(150., 200., 190.), (1. - smoothstep(-.8, -.4, -abs(s) * step(s, 0.)))), .40);
      c = mix(c, hex(255., 240., 208.), .75 * (1. - smoothstep(.10, .26, abs(s - .22))) * smoothstep(.006, .014, p.y - yb) * (1. - smoothstep(.018, .028, p.y - yb)));
      c = mix(c, hex(40., 40., 64.), .72 * (1. - smoothstep(.003, .008, abs(p.y - yb - .032))));
    }
  } else if (p.y < ys){
    c = mix(scene0(vec2(p.x, p.y + .03)), hex(212., 210., 222.), .45);
    c = mix(c, hex(255., 240., 214.), .55 * (1. - smoothstep(.0, .5, abs(s - .35))));
    c = mix(c, hex(44., 48., 72.), .70 * (1. - smoothstep(0., .008, p.y - yf)));
    c = mix(c, hex(250., 238., 216.), .60 * (1. - smoothstep(0., .005, ys - p.y)));
  } else {
    c = scene0(vec2(p.x - s * a * r * .45, p.y + .02 * s)) * .93 + .022;
  }
  /* the stems, and bubbles that have stayed on them */
  float sx = abs(p.x - stemX(p.y) + (fl ? lf * .05 : 0.));
  if (p.y > .235) c = mix(c, p.x > stemX(p.y) ? hex(150., 150., 108.) : hex(62., 72., 72.), .85 * (1. - smoothstep(.0032, .0058, min(sx, abs(p.x - stemX(p.y) - .020 + (p.y - .3) * .045)))));
  vec2 bg = p * 62., bi = floor(bg);
  if (p.y < .425 && p.y > .335 && hash(bi + 5.) < .16 && a < .75){
    float bd = length(fract(bg) - .5);
    c = mix(c, bd < .16 ? hex(255., 244., 224.) : hex(70., 80., 110.), .6 * (1. - smoothstep(.30, .36, bd)));
  }
  /* the wall of the glass: dark where one looks along it, a thread of the room's light just inside */
  float e = smoothstep(mix(.40, .74, smoothstep(.04, .12, r)), .98, a);
  c = mix(c, hex(32., 35., 58.), e * (s < 0. ? .92 : .66));
  float wl = 1. - smoothstep(.010, .030, abs(a - .885));
  c = mix(c, s < 0. ? hex(126., 150., 190.) : hex(252., 206., 158.), .55 * wl * smoothstep(.05, .10, r));
  c = mix(c, hex(250., 200., 150.), .55 * smoothstep(.955, .985, s));
  /* the window, twice: on the shoulder and, smaller, down the neck */
  float w1 = panes(vec2((s - .28 - (p.y - .44) * .5) / .32, (p.y - .452) / .095));
  float w2 = panes(vec2((s - .24) / .34, (p.y - .648) / .085));
  float w3 = (1. - smoothstep(.05, .10, abs(s - .55))) * smoothstep(.335, .345, p.y) * (1. - smoothstep(.395, .405, p.y));
  c = mix(c, hex(255., 244., 220.), .90 * max(w1, max(w2, w3)));
  c = mix(c, hex(156., 168., 206.), .60 * (1. - smoothstep(.02, .06, abs(s + .66))) * step(.335, p.y) * step(p.y, .53));
  /* the collar, and the lip: a ring of thick glass */
  c = mix(c, hex(252., 236., 210.), .65 * exp(-pow((p.y - .631) / .004, 2.)) * smoothstep(-.5, .6, s));
  c = mix(c, hex(44., 46., 70.), .60 * exp(-pow((p.y - .621) / .004, 2.)));
  if (p.y > .752){
    float ly = p.y - .772 + .006 * se;
    c = mix(c, hex(196., 194., 210.), .55);
    c = mix(c, hex(255., 244., 222.), .85 * (1. - smoothstep(.0025, .006, abs(ly))) * smoothstep(-.7, .3, s));
    c = mix(c, hex(52., 52., 76.), .70 * (1. - smoothstep(.002, .005, abs(ly - .009))));
    c = mix(c, hex(52., 52., 76.), .60 * (1. - smoothstep(.002, .005, abs(p.y - .755))));
  }
  return c;
}
vec3 tumblerC(vec2 p, float s, float r, float yb){
  float a = abs(s), se = sqrt(max(1. - s * s, 0.));
  float yf = .205 - .012 * se, ys = .205 + .012 * se;
  vec3 tea = vec3(1.22, .80, .42), c;
  /* cut in lozenges: two families of grooves crossing round the glass, and every lozenge looks somewhere else */
  float an = asin(clamp(s, -1., 1.)) * 2.55, ty = (p.y - .128) / .034 + .10 * se;
  vec2 u = vec2(an + ty, an - ty) * .5 + .25, id = floor(u), f = fract(u) - .5;
  bool cut = p.y > yb + .028 && p.y < .262 - .008 * se;
  vec2 q = p.y < yf ? vec2(-.47 - s * r * 1.1, p.y + .01 * se) : vec2(p.x - s * a * r * .3, p.y);
  if (cut) q += (vec2(hash(id + 3.), hash(id + 8.)) - .5) * vec2(.36, .16) + f * vec2(.05, .03);
  c = scene0(q) * vec3(.86, .92, .96) + vec3(.022, .032, .045);
  if (p.y < yf){
    c = mix(c * tea, hex(206., 118., 56.) * (.55 + .65 * lum(c)), .55);
    c = mix(c, hex(255., 206., 130.), .5 * (1. - smoothstep(0., .010, yf - p.y)));
  } else if (p.y < ys){
    c = mix(c, hex(232., 160., 92.), .62);
    c = mix(c, hex(80., 46., 50.), .6 * (1. - smoothstep(0., .006, p.y - yf)));
    c = mix(c, hex(255., 226., 170.), .7 * (1. - smoothstep(0., .004, ys - p.y)));
  }
  if (cut){
    float gv = max(abs(f.x), abs(f.y));
    float lt = f.x + f.y;                               /* a lozenge is a low pyramid: the side toward the window is bright */
    c *= .80 + .40 * smoothstep(-.4, .5, lt);
    c = mix(c, hex(34., 34., 56.), .55 * smoothstep(.40, .47, gv) * step(lt, 0.));
    c = mix(c, hex(255., 240., 214.), .75 * smoothstep(.40, .47, gv) * step(0., lt) * (.3 + .7 * smoothstep(-.3, .6, s)));
    c = mix(c, hex(255., 246., 226.), .85 * step(hash(id + 21.), .16 + .16 * step(.2, s)) * (1. - smoothstep(.10, .22, length(f - .12))));
  }
  if (p.y < yb + .030){
    c = mix(c, hex(222., 168., 126.), .45);
    c = mix(c, hex(255., 224., 168.), .7 * (1. - smoothstep(.15, .35, abs(s - .2))) * smoothstep(.006, .012, p.y - yb));
    c = mix(c, hex(44., 38., 58.), .65 * (1. - smoothstep(.003, .007, abs(p.y - yb - .028))));
  }
  c = mix(c, hex(34., 38., 60.), smoothstep(.70, .98, a) * (s < 0. ? .88 : .62));
  c = mix(c, s < 0. ? hex(120., 142., 182.) : hex(244., 200., 160.), .5 * (1. - smoothstep(.015, .04, abs(a - .87))) * step(.262, p.y));
  c = mix(c, hex(255., 244., 220.), .9 * panes(vec2((s - .36) / .30, (p.y - .276) / .058)));
  /* the rim, an ellipse of thick glass: bright toward the window */
  float ry = .016 * se, rb = p.y - .36;
  float rim = 1. - smoothstep(.0028, .0062, abs(abs(rb) - ry));
  if (abs(rb) < ry) c = mix(c, scene0(vec2(p.x, p.y + .015)) * .90 + .04, .7);
  c = mix(c, mix(hex(140., 146., 182.), hex(255., 242., 216.), smoothstep(-.4, .4, s)), rim * .95);
  c = mix(c, hex(44., 46., 70.), .5 * (1. - smoothstep(.002, .004, abs(rb + ry + .0075))));
  return c;
}
/* the branch of honesty: three stems, and seed cases like thin silver coins. They let through what is behind them */
void honesty(inout vec3 c, vec2 p){
  if (p.y < .765 || p.x < -.42 || p.x > .28) return;
  vec2 m = vec2(-.078, .772);
  for (int j = 0; j < 3; j++){
    vec2 e = j == 0 ? vec2(-.330, .905) : j == 1 ? vec2(-.105, 1.03) : vec2(.185, .930);
    vec2 bn = vec2(-(e - m).y, (e - m).x) * (j == 0 ? -.22 : j == 1 ? -.07 : .20);
    float t = clamp(dot(p - m, e - m) / dot(e - m, e - m), 0., 1.);
    vec2 on = mix(m, e, t) + bn * 4. * t * (1. - t);
    float d = length(p - on);
    c = mix(c, (p.x + p.y > on.x + on.y) ? hex(190., 158., 118.) : hex(66., 58., 70.), .95 * (1. - smoothstep(.0030, .0054, d)));
    for (int i = 0; i < 5; i++){
      float fi = float(i), h1 = hash(vec2(fi, float(j) + 2.)), h2 = hash(vec2(float(j) + 5., fi));
      float ti = .30 + .165 * fi + .04 * h1, sd = mod(fi, 2.) < .5 ? 1. : -1.;
      vec2 at = mix(m, e, ti) + bn * 4. * ti * (1. - ti), dr = normalize(e - m), nr = vec2(-dr.y, dr.x) * sd;
      vec2 o = at + nr * (.036 + .008 * h2) + dr * .014;
      c = mix(c, hex(96., 82., 84.), .85 * (1. - smoothstep(.0014, .0036, seg(p, at, o - nr * .016))));
      vec2 q = p - o; float an = (h2 - .5) * 1.6 + float(j);
      q = vec2(cos(an) * q.x + sin(an) * q.y, -sin(an) * q.x + cos(an) * q.y) / (vec2(.0235, .0315) * (.82 + .34 * h1));
      float l = length(q);
      if (l < 1.){
        vec3 k = mix(c * 1.10 + .03, hex(240., 214., 186.), .22 + .34 * smoothstep(-.7, 1.1, q.x + q.y));
        k = mix(k, k * .70, .75 * (1. - smoothstep(.10, .20, abs(length(q - vec2(-.10, -.12)) - .34)) ) * step(q.x + q.y, .1));       /* the seeds have left their print */
        k = mix(k, hex(255., 244., 216.), .75 * (1. - smoothstep(.06, .16, abs(l - .74))) * smoothstep(.1, .9, q.x + q.y));
        k = mix(k, hex(84., 68., 84.), .85 * smoothstep(.84, .93, l));
        c = k;
      }
    }
  }
}
vec3 ball(vec2 d){
  /* the stopper, a glass ball: the room upside down in it */
  float l = length(d), z = sqrt(max(1. - l * l, 0.));
  vec2 q = d * (1. + .55 * (1. - z));
  vec3 c = scene0(vec2(.10 - q.x * .52, .43 - q.y * .34)) * .94 + .02;
  c = mix(c, hex(32., 34., 56.), .82 * smoothstep(.74, 1., l) * (.55 + .45 * (1. - smoothstep(-.6, .5, d.x))));
  c = mix(c, hex(252., 208., 160.), .60 * (1. - smoothstep(.02, .07, abs(l - .90))) * smoothstep(.0, .8, d.x));
  c = mix(c, hex(132., 156., 200.), .55 * (1. - smoothstep(.02, .07, abs(l - .88))) * smoothstep(.2, .9, -d.x));
  c = mix(c, hex(255., 246., 224.), .95 * panes(vec2((d.x - .20 + d.y * .20) / .40, (d.y - .26 + .25 * d.x * d.x) / .38)));
  c = mix(c, hex(255., 226., 178.), .85 * (1. - smoothstep(.08, .30, length((d - vec2(-.40, -.58)) * vec2(.9, 1.9)))));
  return c;
}
/* the prism: its near end, a triangle, shows its own three walls again inside; the long slope beside it shines */
bool prism(vec2 p, out vec3 c){
  c = vec3(0.);
  if (p.x < .22 || p.x > .60 || p.y < .09 || p.y > .375) return false;
  vec2 A = vec2(.23, .10), B = vec2(.47, .10), C = vec2(.35, .31), V = vec2(.12, .055);
  float sd = -max(max(eg(p, B, B + V), eg(p, B + V, C + V)), max(eg(p, C + V, C), eg(p, C, B)));
  if (sd > 0.){
    float a = eg(p, B, B + V) / eg(C, B, B + V), b = dot(p - mix(B, C, a), V) / dot(V, V);
    c = mix(mix(hex(196., 174., 178.), hex(255., 240., 212.), a), scene0(p + vec2(-.10, .05)), .30);
    c *= .92 + .14 * noise(vec2(b * 3., a * 26.));
    c = mix(c, hex(110., 102., 150.), .60 * step(.33, a) * step(a, .50));                       /* a dark band, the far edge seen through the slope */
    c = mix(c, hex(255., 246., 222.), .55 * (1. - smoothstep(.0, .03, abs(a - .54))));
    c = mix(c, scene0(vec2(p.x - .22, p.y + .40)), .35 * step(.56, a) * step(a, .90) * step(.30, b) * step(b, .62));     /* and the window lying across it */
    if (a < .22){
      float k = a / .22 * 4.;
      vec3 sp = mix(hex(134., 112., 200.), hex(120., 190., 190.), smoothstep(.6, 1.2, k));
      sp = mix(sp, hex(214., 220., 150.), smoothstep(1.6, 2.2, k)); sp = mix(sp, hex(240., 166., 120.), smoothstep(2.6, 3.3, k));
      c = mix(c, sp, .78);
    }
    c = mix(c, hex(255., 250., 232.), step(.945, a));
    c = mix(c, hex(70., 66., 100.), .75 * step(.955, b));
    c = mix(c, hex(60., 58., 90.), .70 * step(a, .025));
    return true;
  }
  float fr = -max(max(eg(p, A, B), eg(p, B, C)), eg(p, C, A));
  if (fr > 0.){
    float wc = (p.y - .10) / .21, wa = eg(p, B, C) / eg(A, B, C), wb = 1. - wa - wc;
    c = scene0(vec2(p.x - .10 + .1 * wc, p.y + .04)) * vec3(.80, .84, .94) + .04;
    /* each wall throws the room back at its own angle */
    if (wa < wb && wa < wc) c = mix(scene0(vec2(.62 - p.x * .5, p.y + .30)), c, .25) * vec3(.98, .92, .94);
    else if (wc < wb) c = mix(scene0(vec2(p.x - .05, .40 - p.y)), c, .30) * vec3(.62, .64, .82);
    float seam = min(min(abs(wa - wb), abs(wb - wc)), abs(wa - wc)), low = min(wa, min(wb, wc));
    float inn = smoothstep(.150, .165, low);
    c = mix(c, hex(30., 32., 56.), .65 * (1. - smoothstep(.008, .03, seam)) * (1. - inn) * step(low, max(wa, max(wb, wc)) - .02));
    /* the light on its way through, already coming apart */
    float bm = (p.y - .150 - (p.x - .35) * -.22) / (.016 + .10 * max(.42 - p.x, 0.));
    vec3 sp = mix(hex(232., 130., 136.), hex(250., 220., 150.), smoothstep(-.8, -.1, bm)); sp = mix(sp, hex(134., 160., 210.), smoothstep(.1, .8, bm));
    c = mix(c, mix(sp, hex(255., 246., 224.), smoothstep(.34, .42, p.x)), .82 * (1. - smoothstep(.75, 1.05, abs(bm))));
    c = mix(c, hex(244., 228., 206.), .70 * inn * (1. - smoothstep(.165, .185, low)));
    c = mix(c, hex(206., 206., 232.), .85 * (1. - smoothstep(.004, .008, -eg(p, C, A))));
    c = mix(c, hex(32., 34., 56.), .80 * (1. - smoothstep(.004, .009, -eg(p, A, B))));
    c = mix(c, hex(255., 248., 230.), 1. - smoothstep(.004, .008, -eg(p, B, C)));
    return true;
  }
  return false;
}
bool glass(vec2 p, out vec3 c){
  c = vec3(0.);
  if (abs(p.x + .08) < .15 && p.y > .16 && p.y < .785){
    float r = crR(p.y), s = (p.x + .08) / r, yb = .192 - .022 * sqrt(max(1. - s * s, 0.));
    if (abs(s) < 1. && p.y > yb){ c = carafeC(p, s, r, yb); return true; }
  }
  if (abs(p.x + .47) < .10 && p.y > .09 && p.y < .38){
    float r = .064 + .020 * (p.y - .10) / .26, s = (p.x + .47) / r;
    float se = sqrt(max(1. - s * s, 0.)), yb = .112 - .012 * se;
    if (abs(s) < 1. && p.y > yb && p.y < .36 + .016 * se){ c = tumblerC(p, s, r, yb); return true; }
  }
  return prism(p, c);
}
vec3 motif(vec2 p){
  vec3 c;
  vec2 d = (p - vec2(.10, .09)) / .055;
  if (dot(d, d) < 1.) return ball(d);
  if (!glass(p, c)){
    c = scene0(p);
    /* the glass again, upside down in the polish, broken by the grain */
    if (p.y < .20){
      float gr = noise(vec2(p.x * 9., p.y * 160.));
      vec3 k = vec3(0.); float st = 0.;
      vec2 m = vec2(p.x + (gr - .5) * .008, 0.);
      if (abs(p.x + .08) < .14){ m.y = .350 - p.y; st = 1. - smoothstep(.0, .13, .180 - p.y); }
      else if (abs(p.x + .47) < .09){ m.y = .210 - p.y; st = 1. - smoothstep(.0, .09, .105 - p.y); }
      else if (p.x > .22 && p.x < .48){ m.y = .200 - p.y; st = 1. - smoothstep(.0, .08, .100 - p.y); }
      if (st > 0. && m.y > 0. && glass(m, k)) c = mix(c, k * vec3(.86, .80, .84), .46 * st * (.55 + .45 * gr));
      d = (vec2(m.x, .064 - p.y) - vec2(.10, .09)) / .055;
      if (dot(d, d) < 1. && p.y < .036) c = mix(c, ball(d) * .85, .36 * (.5 + .5 * gr));
    }
  }
  honesty(c, p);
  c *= 1. - .30 * smoothstep(.45, 1.05, length((p - vec2(.02, .46)) * vec2(1.05, 1.35)));      /* the evening closing in from the corners */
  return clamp(c, 0., 1.);
}
float dir(vec2 p){
  if (abs(p.x + .08) < crR(p.y) && p.y > .17 && p.y < .78){
    if (abs(p.y - .43) < .02) return 0.;
    return 1.5708 + (p.x + .08) / crR(p.y) * .55 * smoothstep(.44, .5, p.y) * (1. - smoothstep(.56, .63, p.y));
  }
  if (abs(p.x + .47) < .082 && p.y > .10 && p.y < .37) return p.y > .345 ? 0. : 1.5708 + (p.x + .47) * 1.2;
  vec2 d = p - vec2(.10, .09);
  if (length(d) < .055) return atan(d.y, d.x) + 1.5708;
  if (p.x > .22 && p.x < .60 && p.y > .09 && p.y < .375){
    vec2 A = vec2(.23, .10), B = vec2(.47, .10), C = vec2(.35, .31), V = vec2(.12, .055);
    if (max(max(eg(p, B, B + V), eg(p, B + V, C + V)), max(eg(p, C + V, C), eg(p, C, B))) < 0.) return .43;
    if (max(max(eg(p, A, B), eg(p, B, C)), eg(p, C, A)) < 0.) return 1.05;
  }
  float f = fan(p).a;
  if (p.y < TL) return mix((noise(p * 4.) - .5) * .16, -.63, f * .8);
  return mix(1.15 + (noise(p * 2.5) - .5) * .9, 2.14, f);
}
`;
