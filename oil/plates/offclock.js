/* Off the clock: a watchmaker's bench at night, seen by someone sitting at it and looking down at about forty degrees.
   Plan: one viewpoint, real sizes (a paperback is the yardstick). The watch is small, lying on its strap; a bench
   magnifier on a jointed stand hangs over it, and through the big tilted lens the movement is seen enlarged, a little
   brighter and warmer than the bench: the eye lands on the balance wheel and hairspring there. Boards run away to the
   wall. One lamp, upper left; every shadow falls down and to the right. Night blue, lamp brass, a little rose. */
(window.PLATES = window.PLATES || {}).offclock = `
const vec2 LC = vec2(-.01, .315);
const vec2 LR = vec2(.21, .175);
vec3 lt(vec3 a, float l){ return a * mix(vec3(.36, .42, .56), vec3(1.22, 1.04, .80), clamp(l, 0., 1.)); }
float pool(vec2 p){ vec2 d = (p - vec2(-.06, .30)) / vec2(.40, .30); return exp(-dot(d, d)); }
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)); }
float sunray(float a){ float c = cos(a - 2.2); c *= c; return .72 + .42 * c * c; }
/* a toothed wheel: x = is there metal here, y = how bright */
vec2 gear(vec2 d, float r, float n, float ph, float sp){
  float rr = length(d) / r;
  if (rr > 1.13) return vec2(0.);
  float a = atan(d.y, d.x);
  float t = smoothstep(-.2, .2, cos(a * n + ph));
  if (rr > .88 + .26 * t) return vec2(0.);
  float b = sunray(a + ph);
  if (rr > .58) return vec2(1., b * (rr > .88 ? 1.06 : (rr < .64 ? .62 : 1.)));
  if (rr < .30) return vec2(1., b * (rr > .24 ? .7 : 1.08));
  if (sp < .5) return vec2(1., b * .86);
  if (abs(sin(a * sp * .5 + ph)) * rr < .065 * sp) return vec2(1., b * .92);
  return vec2(0.);
}
void jewel(inout vec3 k, vec2 q, vec2 c){
  float d = length(q - c);
  if (d < .07) k = hex(236., 198., 124.) * (d > .058 ? .7 : 1.);
  if (d < .046) k = hex(190., 96., 112.);
  if (length(q - c - vec2(-.014, .015)) < .017) k = hex(244., 196., 196.);
}
void screw(inout vec3 k, vec2 q, vec2 c, float r){
  vec2 d = q - c;
  if (length(d) < r){
    k = hex(112., 126., 158.) * (1. + .9 * (d.y - d.x) / r * .3);
    if (abs(dot(d, vec2(.6, .8))) < r * .2) k = hex(44., 48., 66.);
    if (length(d) > r * .86) k *= .7;
  }
}
vec3 movement(vec2 q){
  float rr = length(q), a = atan(q.y, q.x);
  if (rr > .9){
    vec3 k = hex(218., 212., 198.) * sunray(a);
    if (rr > .965) k *= .66; else if (rr < .915) k *= .58;
    return k;
  }
  vec2 W1 = vec2(-.42, .34), W2 = vec2(.12, .36), W4 = vec2(.50, .12), WE = vec2(.44, -.26), BC = vec2(-.14, -.40);
  vec2 g = fract(q * 5.5) - .5;
  vec3 k = hex(190., 188., 184.) * (.86 + .16 * (1. - smoothstep(.1, .45, length(g))));     /* the pearled plate */
  if (length(q - W2) < .275 || length(q - W4) < .29 || length(q - WE) < .18) k = hex(54., 48., 58.);
  if (length(q - W1) < .375) k = hex(74., 62., 60.);
  vec2 db = q - BC; float r1 = length(db) / .40, ab = atan(db.y, db.x);
  if (r1 < 1.16) k = hex(42., 40., 54.);
  vec2 w;
  w = gear(q - W1, .32, 22., 0., 0.); if (w.x > .5) k = hex(196., 156., 100.) * w.y;
  float dr = length(q - W1);
  if (dr < .205) k = hex(208., 204., 196.) * sunray(atan(q.y - W1.y, q.x - W1.x) + .8) * (dr > .178 ? .66 : 1.);
  w = gear(q - W2, .21, 10., 1., 4.); if (w.x > .5) k = hex(228., 186., 112.) * w.y;
  w = gear(q - W4, .22, 11., .7, 4.); if (w.x > .5) k = hex(228., 186., 112.) * w.y;
  w = gear(q - WE, .13, 8., .3, 3.); if (w.x > .5) k = hex(214., 208., 196.) * w.y;
  if (seg(q, vec2(.33, -.30), vec2(.12, -.36)) < .028) k = hex(190., 188., 190.);
  if (seg(q, vec2(-.74, -.10), vec2(-.56, .0)) < .045) k = hex(204., 200., 194.) * (q.y > -.05 + .55 * (q.x + .65) ? 1.05 : .8);   /* a steel spring plate */          /* pallet fork */
  /* the balance */
  if (r1 < 1.09){
    if (r1 < .85 && abs(dot(db, vec2(-.48, .88))) < .036) k = hex(170., 132., 84.);
    if (r1 < .64 && r1 > .1){
      float s = fract(r1 * 4.2 - ab / 6.2832);
      if (s < .46) k = hex(216., 224., 234.);
    }
    if (r1 < .13) k = hex(226., 190., 120.);
    float ro = 1. + .075 * step(.5, cos(ab * 10. + .4));
    if (r1 > .80 && r1 < ro){
      k = hex(250., 224., 160.) * (.86 + .2 * cos(ab - 2.2) * cos(ab - 2.2));
      if (r1 < .835) k *= .6;
      if (r1 > 1.) k *= .84;
      else if (r1 > .86 && cos(ab - 2.2) > .93) k = hex(255., 246., 222.);
    }
  }
  /* bridges, with the shadow they throw on what is under them */
  vec2 A = vec2(.02, .68), B = vec2(.80, .24), C2 = vec2(.68, -.44), CF = vec2(.235, -.73), o = vec2(-.03, .035);
  float d1 = min(min(seg(q, A, W2), seg(q, W4, B)), seg(q, WE, C2) + .012);
  d1 = min(d1, min(seg(q, BC, CF) + .008, length(q - CF) - .04));
  vec2 q2 = q + o;
  float d2 = min(min(seg(q2, A, W2), seg(q2, W4, B)), seg(q2, WE, C2) + .012);
  d2 = min(d2, min(seg(q2, BC, CF) + .008, length(q2 - CF) - .04));
  if (d2 < .058) k *= .5;
  if (d1 < .058){
    k = hex(228., 220., 202.) * (.90 + .12 * step(0., sin((q.x + q.y) * 30.)));
    if (d1 > .042) k *= d2 > .058 ? 1.1 : .7;
  }
  jewel(k, q, W2); jewel(k, q, W4); jewel(k, q, WE); jewel(k, q, BC);
  screw(k, q, A, .05); screw(k, q, B, .05); screw(k, q, CF, .06); screw(k, q, W1, .075);
  screw(k, q, vec2(-.74, -.10), .04); screw(k, q, vec2(-.60, -.62), .04); screw(k, q, C2, .04);
  return k;
}
vec3 wallc(vec2 p){
  vec2 wq = (p - vec2(-.3, .76)) / vec2(.2, .2);
  float wl = .42 * exp(-dot(wq, wq));
  vec3 c = lt(hex(100., 112., 122.) * (.88 + .26 * fbm3(p * vec2(5., 3.))), .14 + wl);
  /* the window fills the wall above the sill */
  if (p.x > -.215 && p.y > .69){
    c = lt(hex(134., 140., 146.), .3 + .5 * wl);
    if (p.x > -.185){
      c = mix(hex(66., 88., 114.), hex(30., 38., 68.), smoothstep(.70, .98, p.y));
      c += hex(18., 22., 32.) * smoothstep(.4, .7, fbm3(p * vec2(7., 4.) + vec2(p.y * 6., 0.)));
      vec2 sg = p * 26., id = floor(sg);
      float h = hash(id + 11.);
      if (h < .16){
        float sr = length(fract(sg) - .5 - (vec2(hash(id + 1.), hash(id + 2.)) - .5) * .5);
        if (sr < .16 + .6 * h) c = mix(hex(241., 205., 150.), hex(226., 222., 214.), step(.03, h));
      }
      float sky = .712 + .022 * step(.5, noise(vec2(p.x * 22., 3.))) + .016 * step(.6, noise(vec2(p.x * 51., 9.)));
      if (p.y < sky){
        c = hex(28., 34., 52.);
        vec2 lw = fract(p * vec2(60., 70.));
        if (hash(floor(p * vec2(60., 70.))) > .86 && lw.x > .3 && lw.y > .3) c = hex(214., 168., 110.);
      }
      if (abs(p.x - .05) < .009 || abs(p.y - .915) < .007) c = lt(hex(134., 140., 146.), .16);
    }
  }
  if (p.y > .655 && p.y <= .69 && p.x > -.235){
    c = lt(hex(170., 160., 146.), .3 + .4 * wl);
    if (p.y < .667) c *= .5;
  }
  /* the helmet on the sill: big, and kept in the shadow */
  vec2 hc = vec2(.29, .788), n = (p - hc) / vec2(.108, .098);
  if (p.y > .672 && p.y < .69 && p.x > hc.x - .02 && p.x < hc.x + .2) c *= .55;
  float n2 = dot(n, n);
  if (n2 < 1. && n.y > -.9){
    float df = clamp(dot(vec3(n, sqrt(1. - n2)), vec3(-.62, .62, .48)), 0., 1.);
    vec3 hk = hex(150., 106., 108.);
    float band = n.y + .3 * n.x * n.x;
    if (band > .52 && band < .68) hk = hex(214., 206., 190.);
    if (n.y < -.66) hk = hex(104., 72., 80.);
    if (n.x < .2 && n.y > -.3 && n.y < .3 && length(n - vec2(.1, .0)) < .98){
      hk = mix(hex(40., 50., 76.), hex(70., 86., 116.), smoothstep(-.3, .3, n.y));
      if (abs(n.y - .08 - .5 * (n.x + .5)) < .05 && n.x > -.8 && n.x < -.3) hk = hex(170., 186., 206.);
      df = .5;
    }
    c = lt(hk * (.5 + .7 * df), .04 + .42 * df);
  }
  /* the lamp */
  c += hex(250., 200., 130.) * .22 * exp(-length((p - vec2(-.27, .90)) * vec2(1., 1.6)) * 8.);
  float ly = (p.y - .915) / .085, lx = p.x + .27;
  if (ly > 0. && abs(lx) < mix(.125, .05, ly)){
    c = lt(hex(96., 128., 118.) * (1.2 - .6 * smoothstep(-.1, .1, lx)), .5);
    if (abs(lx + .05 - .03 * ly) < .01) c = hex(160., 188., 170.);
  }
  float le = length(vec2(lx, p.y - .915) / vec2(.125, .02)) + (noise(p * 70.) - .5) * .15;
  if (le < 1.) c = mix(hex(228., 192., 132.), hex(128., 118., 92.), smoothstep(.25, 1., le));
  return c;
}
/* the bench top: boards running away from us to a point far above the picture */
vec3 benchc(vec2 p, float l){
  float w = 1. / (1.6 - p.y), s = p.x * w * 9. + .5, row = floor(s);
  float gr = noise(vec2(s * 22. + row * 3.1, w * 16. + row * 7.3));
  vec3 c = hex(146., 114., 90.) * (.78 + .34 * gr) * (.88 + .2 * hash(vec2(row, 5.)));
  c = mix(c, hex(164., 142., 118.), .4 * smoothstep(.5, .72, fbm3(vec2(s * 2.5, w * 14.) + 8.)));
  if (fract(s) < .05) c *= .66;
  c = lt(c, .05 + 1.3 * l);
  c = mix(c, hex(50., 58., 82.), .45 * (1. - smoothstep(0., .6, l)));
  if (p.y > .585) c *= .6;
  return c;
}
float shadowE(vec2 p, vec2 c, vec2 r){ return 1. - .55 * (1. - smoothstep(.7, 1.05, length((p - c) / r))); }
/* what the lens shows */
vec3 lensview(vec2 p, float e, vec2 le){
  vec2 q = (p - LC) / .26; q.y /= .84; q += vec2(.08, -.09);
  vec3 k;
  float qq = length(q);
  if (qq < 1.) k = lt(movement(q), 1.) * (1.1 - .12 * e * e);
  else if (qq < 1.08) k = lt(hex(120., 114., 112.), .5);
  else k = lt(hex(170., 132., 100.) * (.8 + .3 * noise(p * vec2(40., 9.))), .7);
  float gl = dot(le, vec2(-.6, .8));
  k = mix(k, hex(240., 232., 214.), .5 * smoothstep(.62, .78, e) * (1. - smoothstep(.84, .97, e)) * smoothstep(.35, .7, gl));
  k *= 1. - .3 * smoothstep(.8, 1., e) * smoothstep(-.2, .8, dot(le, vec2(.6, -.8)));
  k *= 1. - .45 * smoothstep(.94, 1., e);
  return min(k, vec3(.97, .93, .85));
}
vec3 motif(vec2 p){
  vec2 le = (p - LC) / LR; float e = length(le);
  if (e < 1.) return lensview(p, e, le);
  float l = pool(p);
  vec3 c;
  if (p.y > .6) c = wallc(p);
  else {
    c = benchc(p, l);
    float es = length((p - vec2(.12, .16)) / vec2(.20, .115));
    c *= 1. - .3 * (1. - smoothstep(.0, .12, abs(es - 1.)));          /* the shadow of the lens is only its rim */
    c *= shadowE(p, vec2(-.10, .50), vec2(.085, .04));                  /* books */
    c *= shadowE(p, vec2(.045, .505), vec2(.07, .022));                 /* flask */
    c *= shadowE(p, vec2(.345, .445), vec2(.065, .034));                /* stand */
    c *= shadowE(p, vec2(.325, .235), vec2(.04, .022));                 /* loupe */
    c *= shadowE(p, vec2(-.25, .078), vec2(.078, .046));                /* dish */
  }
  /* paperbacks, stacked, seen a little from above */
  float bxr = -.155;
  for (int i = 0; i < 4; i++){
    float fi = float(i);
    float y0 = .500 + fi * .024, xr = bxr - .03 * hash(vec2(fi, 2.3)) * step(fi, 2.5);
    if (p.y > y0 && p.y <= y0 + .0245 && p.x < xr){
      vec3 k = i == 0 ? hex(141., 156., 130.) : i == 1 ? hex(226., 212., 184.) : i == 2 ? hex(132., 148., 173.) : hex(176., 138., 90.);
      float fy = (p.y - y0) / .024;
      if (i == 1){ k *= .86 + .18 * step(.5, fract(fy * 4.)); if (fy < .16 || fy > .84) k = hex(185., 120., 118.); }
      else if (abs(p.x - xr + .05) < .008 || abs(p.x - xr + .075) < .004) k = hex(232., 222., 200.);
      if (fy < .14) k *= .5;
      c = lt(k, .26 + .4 * l);
    }
  }
  float ty = (p.y - .596) / .062;
  if (ty > 0. && ty < 1. && p.x < bxr + (p.y - .596) * .16){
    vec3 k = hex(204., 166., 110.);
    float bx = bxr + (p.y - .596) * .16 - p.x;
    if (bx > .03 && bx < .19 && ty > .58 && ty < .8) k = hex(232., 220., 196.);
    if (bx > .03 && bx < .12 && ty > .2 && ty < .32) k = hex(150., 104., 84.);
    c = lt(k * (.9 + .15 * noise(p * 30.)), .5 + .3 * l);
  }
  /* the model spacecraft on its stand, on the books */
  if (length((p - vec2(-.285, .626)) / vec2(.032, .013)) < 1.) c = lt(hex(70., 74., 92.), .4);
  if (abs(p.x + .285 - (p.y - .626) * .1) < .0045 && p.y > .626 && p.y < .70) c = lt(hex(64., 66., 84.), .35);
  vec2 sv = p - vec2(-.265, .712) + (vec2(noise(p * 80.), noise(p * 80. + 7.)) - .5) * .004;
  sv = vec2(.966 * sv.x + .259 * sv.y, -.259 * sv.x + .966 * sv.y);
  if (sv.x > -.11 && sv.x < .11 && abs(sv.y) < .06){
    if (sv.x > -.075 && sv.x < .02 && sv.y < 0. && sv.y > -.05 * (.02 - sv.x) / .095)
      c = lt(mix(hex(132., 138., 160.), hex(78., 84., 110.), smoothstep(0., .04, -sv.y)), .34);
    if (sv.x > -.092 && sv.x < -.03 && sv.y > 0. && sv.y < .048 * (-.03 - sv.x) / .062) c = lt(hex(190., 122., 118.), .55);
    if (sv.x > -.108 && sv.x <= -.086 && abs(sv.y) < .011 + (-.086 - sv.x) * .35) c = lt(hex(58., 60., 78.), .35);
    float prof = sv.x > .02 ? 1. - pow((sv.x - .02) / .085, 2.) : mix(.74, 1., smoothstep(-.09, -.02, sv.x));
    float hy = sv.y / (.02 * prof);
    if (sv.x > -.09 && sv.x < .105 && abs(hy) < 1.){
      float up = smoothstep(-.6, .7, hy);
      vec3 k = mix(hex(98., 104., 130.), hex(212., 206., 192.), up);
      if (sv.x > -.03 && sv.x < -.012) k = mix(hex(110., 76., 86.), hex(190., 122., 118.), up);
      if (length((sv - vec2(.05, .006)) / vec2(.02, .008)) < 1.) k = hex(46., 56., 82.);
      c = lt(k, .4 + .5 * up);
    }
  }
  /* the flask */
  vec2 f = p - vec2(-.03, .532);
  float fw = f.y < .075 ? mix(.055, .014, clamp(f.y / .075, 0., 1.)) : (f.y > .118 ? .019 : .014);
  bool fbot = length(f / vec2(.055, .033)) < 1.;
  if ((f.y > 0. && f.y < .127 && abs(f.x) < fw) || (f.y <= 0. && fbot)){
    c = mix(c, hex(150., 180., 190.), .22);
    if (f.y < .028){
      c = lt(hex(150., 198., 160.) * (1.1 - .45 * smoothstep(-.055, .055, f.x)), .45 + l);
      if (length((f - vec2(0., .028)) / vec2(.04, .016)) < 1.) c = lt(hex(204., 230., 198.), .55 + l);
    }
    if (f.y > 0. && abs(f.x) > fw - .006) c = lt(hex(196., 212., 216.), f.x < 0. ? .62 : .26);
    if (f.y <= 0. && length(f / vec2(.055, .033)) > .86) c = lt(hex(190., 208., 210.), .4);
    if (abs(f.x + fw * .5) < .004 && f.y > .035 && f.y < .11) c = hex(226., 226., 214.);
    if (f.y > .118) c = lt(hex(200., 214., 216.), .5);
  }
  /* the magnifier's stand: a weighted foot, a post, a joint */
  vec2 sb = vec2(.31, .468), jt = vec2(.318, .622), rp = vec2(.165, .435);
  if (length((p - sb + vec2(0., .012)) / vec2(.056, .035)) < 1.) c = lt(hex(50., 52., 68.), .2 + .5 * l);
  if (length((p - sb) / vec2(.056, .035)) < 1.) c = lt(hex(104., 106., 124.) * (1.2 - .5 * smoothstep(-.05, .05, p.x - sb.x)), .3 + l);
  if (seg(p, sb, jt) < .007) c = lt(hex(92., 94., 112.) * (p.x < sb.x + (p.y - sb.y) * .05 ? 1.3 : .7), .4);
  /* tweezers, lying to the left */
  vec2 ta = vec2(-.265, .19), tb = vec2(-.375, .41), td = normalize(tb - ta);
  for (int i = 0; i < 2; i++){
    vec2 pt = p - ta - (i == 0 ? vec2(.009, -.008) : vec2(0.));
    float tt = dot(pt, td) / length(tb - ta), tp = dot(pt, vec2(-td.y, td.x));
    float ts = .014 * (1. - smoothstep(.0, .85, tt)), tw = .004 + .003 * tt;
    if (tt > 0. && tt < 1. && abs(abs(tp) - ts) < tw){
      if (i == 0) c *= .55; else c = lt(tp < 0. ? hex(226., 226., 230.) : hex(158., 162., 180.), .36 + l);
    }
  }
  /* the loupe */
  vec2 lp = p - vec2(.295, .245);
  float lty = clamp(lp.y / .036, 0., 1.), lw = mix(.034, .026, lty);
  bool lbot = length(lp / vec2(.034, .021)) < 1., ltop = length((lp - vec2(0., .036)) / vec2(.026, .016)) < 1.;
  if (lbot || ltop || (lp.y > 0. && lp.y < .036 && abs(lp.x) < lw)){
    c = lt(hex(92., 94., 112.) * (1.3 - .75 * smoothstep(-lw, lw, lp.x + .01)), .34 + l);
    if (ltop){
      float te = length((lp - vec2(0., .036)) / vec2(.026, .016));
      c = lt(hex(176., 176., 186.), .35 + l);
      if (te < .78) c = mix(hex(40., 54., 90.), hex(210., 204., 184.), 1. - smoothstep(.3, 1.3, length((lp - vec2(-.008, .039)) / vec2(.012, .006))));
    }
  }
  /* a glass dish of parts */
  vec2 dc = vec2(-.275, .09);
  float de = length((p - dc) / vec2(.072, .045));
  if (de < 1.){
    c = mix(c, hex(190., 204., 206.), .2);
    for (int i = 0; i < 6; i++){
      float fi = float(i);
      vec2 pp = dc + (vec2(hash(vec2(fi, 8.)), hash(vec2(fi, 9.))) - .5) * vec2(.075, .04);
      float pd = length((p - pp) / vec2(1., .64));
      if (pd < .008 + .004 * hash(vec2(fi, 4.)) && pd > .003 * step(3.5, fi))
        c = lt(i < 2 ? hex(230., 188., 114.) : i < 4 ? hex(200., 200., 206.) : hex(214., 150., 150.), .45 + l);
    }
    if (de > .84) c = lt(hex(200., 216., 218.), p.x - dc.x < p.y - dc.y ? .7 : .28);
  }
  /* screwdriver */
  vec2 da = vec2(.15, .034), db2 = vec2(.36, .016), dd = normalize(db2 - da);
  float dt = dot(p - da, dd) / length(db2 - da), dp = dot(p - da, vec2(-dd.y, dd.x));
  float dw = dt < .36 ? .004 : dt < .43 ? .007 : dt > .9 ? .010 : .0085;
  if (dt > 0. && dt < 1.){
    if (abs(dp + .009) < dw) c *= .55;
    if (abs(dp) < dw){
      vec3 k = dt < .36 ? hex(206., 208., 216.) : dt < .43 ? hex(230., 188., 114.) : dt > .9 ? hex(196., 112., 110.) : hex(196., 192., 184.) * (.8 + .25 * step(.5, fract(dt * 30.)));
      c = lt(k * (dp > 0. ? 1.08 : .7), .3 + l);
    }
  }
  /* the watch itself: small, on its strap, under the lens */
  vec2 wc = vec2(.03, .08), ws = p - wc;
  float sa = ws.x + ws.y * .12, sp2 = ws.y - ws.x * .10;
  if (sa > -.14 && sa < .15 && abs(sp2 + .008) < .016) c *= .6;
  if (sa > -.14 && sa < .15 && abs(sp2) < .016){
    c = lt(hex(156., 104., 80.) * (sp2 > .008 ? 1.25 : 1.) * (.85 + .3 * noise(p * vec2(60., 20.))), .3 + l);
    if (fract(sa * 28.) < .3 && abs(abs(sa) - .1) < .035 && abs(sp2) < .004) c *= .55;
  }
  if (length((ws + vec2(0., .009)) / vec2(.047, .030)) < 1.) c = lt(hex(120., 118., 124.), .3 + l);
  if (ws.x > .043 && ws.x < .058 && abs(ws.y + .002) < .007) c = lt(hex(210., 204., 190.), .4 + l);
  float we = length(ws / vec2(.047, .030));
  if (we < 1.){
    c = lt(hex(230., 226., 214.) * (ws.y - ws.x * .5 > 0. ? 1.08 : .8), .6 + l);
    if (we < .74){
      c = lt(hex(150., 122., 90.), .4 + l);
      if (length((ws - vec2(-.009, -.006)) / vec2(.016, .010)) < 1.) c = hex(46., 44., 58.);
      if (length((ws - vec2(-.009, -.006)) / vec2(.008, .005)) < 1.) c = lt(hex(236., 200., 130.), .9);
      if (length((ws - vec2(.014, .007)) / vec2(.009, .006)) < 1.) c = lt(hex(226., 186., 120.), .9);
    }
  }
  /* the arm, the joint, and the rim of the lens */
  if (seg(p, jt, rp) < .007) c = lt(hex(96., 98., 116.) * (dot(p - jt, vec2(.8, .6)) > dot(rp - jt, vec2(.8, .6)) * clamp(dot(p - jt, rp - jt) / dot(rp - jt, rp - jt), 0., 1.) ? .7 : 1.3), .45);
  if (length(p - jt) < .017) c = lt(hex(120., 122., 140.) * (p.y - p.x > jt.y - jt.x ? 1.25 : .7), .5);
  if (length(p - rp) < .016) c = lt(hex(120., 122., 140.), .5);
  if (length((p - LC + vec2(0., .008)) / LR) < 1.1) c = lt(hex(46., 48., 62.), .3);
  if (e < 1.1){
    float hl = dot(le / e, vec2(-.6, .8));
    c = mix(lt(hex(100., 102., 122.), .5), hex(250., 226., 172.), smoothstep(.55, .9, hl));
    c = mix(c, hex(120., 134., 160.), .6 * smoothstep(.55, .95, -hl));
  }
  return c;
}
float dir(vec2 p){
  vec2 q = (p - LC) / LR;
  if (dot(q, q) < 1.2) return atan(q.y, q.x) + 1.5708;
  if (p.y < .6) return atan(1.6 - p.y, -p.x) + (noise(p * 5.) - .5) * .25;
  vec2 h = (p - vec2(.29, .788)) / vec2(.108, .098);
  if (dot(h, h) < 1.) return atan(h.y, h.x) + 1.5708;
  if (p.x > -.185 && p.y > .69) return .7 + (noise(p * 4.) - .5) * .8;
  return 1.5708 + (noise(p * 3.) - .5) * .7;
}
`;
